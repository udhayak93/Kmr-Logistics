import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { ensureDatabaseReady } from "@/db/bootstrap";
import { payments, trips, tokens } from "@/db/schema";
import { requireApiSession, requireOperatorApiSession } from "@/lib/session";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const access = await requireOperatorApiSession();
  if (!access.session) {
    return NextResponse.json(
      { error: access.status === 401 ? "Unauthorized" : "Forbidden" },
      { status: access.status }
    );
  }

  try {
    await ensureDatabaseReady();
    const db = getDb();
    const { id } = await context.params;
    const body = await req.json();

    const [existing] = await db
      .select()
      .from(payments)
      .where(eq(payments.id, id))
      .limit(1);

    if (!existing) {
      return NextResponse.json({ error: "Payment record not found" }, { status: 404 });
    }

    const nextAmount =
      body.amount !== undefined
        ? Math.max(0, Number(body.amount))
        : Number(existing.amount);
    const nextPaymentType =
      body.paymentType === "CASH" || body.paymentType === "CREDIT"
        ? body.paymentType
        : existing.paymentType;

    let nextPaidAmount =
      body.paidAmount !== undefined
        ? Math.max(0, Math.min(nextAmount, Number(body.paidAmount)))
        : Number(existing.paidAmount);

    if (body.markPaid === true) {
      nextPaidAmount = nextAmount;
    }

    let nextStatus: "PAID" | "PENDING" | "PARTIAL" = "PENDING";
    if (nextPaymentType === "CASH" && body.markPaid !== false && nextPaidAmount === 0 && nextAmount >= 0) {
      // Updating amount on a CASH trip keeps it PAID unless explicitly pending
      if (existing.status === "PAID" || body.markPaid === true) {
        nextPaidAmount = nextAmount;
      }
    }

    if (nextPaidAmount >= nextAmount && (nextAmount > 0 || nextPaymentType === "CASH" || body.markPaid === true)) {
      nextStatus = "PAID";
    } else if (nextPaidAmount > 0) {
      nextStatus = "PARTIAL";
    } else {
      nextStatus = "PENDING";
    }

    const now = new Date();
    const updated = await db.transaction(async (tx) => {
      const [row] = await tx
        .update(payments)
        .set({
          paymentType: nextPaymentType,
          amount: nextAmount.toFixed(2),
          paidAmount: nextPaidAmount.toFixed(2),
          status: nextStatus,
          paidAt: nextStatus === "PAID" ? existing.paidAt || now : existing.paidAt,
          referenceNo:
            body.referenceNo !== undefined
              ? String(body.referenceNo || "").trim() || null
              : existing.referenceNo,
          notes:
            body.notes !== undefined
              ? String(body.notes || "").trim() || null
              : existing.notes,
          updatedAt: now,
        })
        .where(eq(payments.id, id))
        .returning();

      await tx
        .update(trips)
        .set({
          amount: nextAmount.toFixed(2),
          paymentType: nextPaymentType,
          updatedAt: now,
        })
        .where(eq(trips.id, existing.tripId));

      await tx
        .update(tokens)
        .set({ paymentType: nextPaymentType })
        .where(eq(tokens.tripId, existing.tripId));

      return row;
    });

    return NextResponse.json({
      payment: {
        ...updated,
        amount: Number(updated.amount),
        paidAmount: Number(updated.paidAmount),
      },
    });
  } catch (error) {
    console.error("Payment PATCH error:", error);
    return NextResponse.json({ error: "Failed to update payment" }, { status: 500 });
  }
}
