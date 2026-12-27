import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { ensureDatabaseReady } from "@/db/bootstrap";
import { payments, trips } from "@/db/schema";
import { requireAdminApiSession } from "@/lib/session";

export async function POST(req: NextRequest) {
  const guard = await requireAdminApiSession();
  if (!guard.session) {
    return NextResponse.json(
      { error: guard.status === 401 ? "Unauthorized" : "Forbidden: Admin access required" },
      { status: guard.status }
    );
  }

  try {
    await ensureDatabaseReady();
    const db = getDb();
    const body = await req.json();

    const tripId = String(body.tripId || "").trim();
    if (!tripId) {
      return NextResponse.json({ error: "tripId is required" }, { status: 400 });
    }

    const [trip] = await db.select().from(trips).where(eq(trips.id, tripId)).limit(1);
    if (!trip) {
      return NextResponse.json({ error: "Trip not found" }, { status: 404 });
    }

    const existing = await db
      .select({ id: payments.id })
      .from(payments)
      .where(eq(payments.tripId, tripId))
      .limit(1);

    if (existing.length > 0) {
      return NextResponse.json(
        { error: "A payment record already exists for this trip." },
        { status: 409 }
      );
    }

    const paymentType = body.paymentType === "CREDIT" ? "CREDIT" : "CASH";
    const amount = Math.max(0, Number(body.amount ?? trip.amount ?? 0));
    const paidAmount =
      body.paidAmount !== undefined
        ? Math.max(0, Math.min(amount, Number(body.paidAmount)))
        : paymentType === "CASH"
          ? amount
          : 0;
    const status =
      paidAmount >= amount && (amount > 0 || paymentType === "CASH")
        ? "PAID"
        : paidAmount > 0
          ? "PARTIAL"
          : "PENDING";

    const [created] = await db
      .insert(payments)
      .values({
        tripId: trip.id,
        vehicleId: trip.vehicleId,
        customerId: trip.customerId,
        paymentType,
        amount: amount.toFixed(2),
        paidAmount: paidAmount.toFixed(2),
        status,
        paidAt: status === "PAID" ? new Date() : null,
        referenceNo: body.referenceNo ? String(body.referenceNo).trim() : null,
        notes: body.notes ? String(body.notes).trim() : null,
        recordedByUserId: guard.session.user.id,
      })
      .returning();

    return NextResponse.json({ payment: created }, { status: 201 });
  } catch (error) {
    console.error("Admin payment POST error:", error);
    return NextResponse.json({ error: "Failed to create payment record" }, { status: 500 });
  }
}
