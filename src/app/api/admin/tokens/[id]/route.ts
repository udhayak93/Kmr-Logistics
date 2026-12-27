import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { ensureDatabaseReady } from "@/db/bootstrap";
import { tokens, trips } from "@/db/schema";
import { requireAdminApiSession } from "@/lib/session";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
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
    const { id } = await context.params;
    const body = await req.json();

    const [existing] = await db.select().from(tokens).where(eq(tokens.id, id)).limit(1);
    if (!existing) {
      return NextResponse.json({ error: "Token not found" }, { status: 404 });
    }

    const paymentType =
      body.paymentType === "CASH" || body.paymentType === "CREDIT"
        ? body.paymentType
        : existing.paymentType;
    const vehicleNumberFormatted = String(
      body.vehicleNumberFormatted ?? existing.vehicleNumberFormatted
    )
      .trim()
      .toUpperCase();

    if (!vehicleNumberFormatted) {
      return NextResponse.json({ error: "Vehicle number is required" }, { status: 400 });
    }

    const [updated] = await db
      .update(tokens)
      .set({
        paymentType,
        vehicleNumberFormatted,
      })
      .where(eq(tokens.id, id))
      .returning();

    return NextResponse.json({ token: updated });
  } catch (error) {
    console.error("Admin token PATCH error:", error);
    return NextResponse.json({ error: "Failed to update token" }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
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
    const { id } = await context.params;

    const deleted = await db.transaction(async (tx) => {
      const [existing] = await tx.select().from(tokens).where(eq(tokens.id, id)).limit(1);
      if (!existing) return null;

      await tx.delete(tokens).where(eq(tokens.id, id));

      // Recalculate parent trip status from remaining tokens
      const remaining = await tx
        .select({ tokenType: tokens.tokenType })
        .from(tokens)
        .where(eq(tokens.tripId, existing.tripId));

      const hasOut = remaining.some((r) => r.tokenType === "OUT");
      const hasLoad = remaining.some((r) => r.tokenType === "LOAD");
      const nextStatus = hasOut ? "EXITED" : hasLoad ? "LOADED" : "ENTERED";

      await tx
        .update(trips)
        .set({ status: nextStatus, updatedAt: new Date() })
        .where(eq(trips.id, existing.tripId));

      return existing;
    });

    if (!deleted) {
      return NextResponse.json({ error: "Token not found" }, { status: 404 });
    }

    return NextResponse.json({ ok: true, deletedId: id });
  } catch (error) {
    console.error("Admin token DELETE error:", error);
    return NextResponse.json({ error: "Failed to delete token" }, { status: 500 });
  }
}
