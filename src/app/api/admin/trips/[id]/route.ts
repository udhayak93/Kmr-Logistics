import { NextRequest, NextResponse } from "next/server";
import { eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { ensureDatabaseReady } from "@/db/bootstrap";
import { trips, tokens, payments, vehicles, customers } from "@/db/schema";
import { requireAdminApiSession } from "@/lib/session";
import { normalizeName } from "@/lib/vehicle";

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

    const [existing] = await db.select().from(trips).where(eq(trips.id, id)).limit(1);
    if (!existing) {
      return NextResponse.json({ error: "Trip not found" }, { status: 404 });
    }

    const driverName = String(body.driverName ?? existing.driverName).trim();
    const contactDetails = String(body.contactDetails ?? existing.contactDetails).trim();
    const belongsTo = String(body.belongsTo ?? existing.belongsTo).trim();
    const paymentType =
      body.paymentType === "CASH" || body.paymentType === "CREDIT"
        ? body.paymentType
        : existing.paymentType;
    const status =
      body.status === "ENTERED" || body.status === "LOADED" || body.status === "EXITED"
        ? body.status
        : existing.status;
    const nextAmount =
      body.amount !== undefined
        ? Math.max(0, Number(body.amount))
        : Number(existing.amount);
    const tripDate =
      body.tripDate && /^\d{4}-\d{2}-\d{2}$/.test(String(body.tripDate))
        ? String(body.tripDate)
        : existing.tripDate;
    const startingLocation =
      body.startingLocation !== undefined
        ? String(body.startingLocation || "").trim() || null
        : existing.startingLocation;
    const destination =
      body.destination !== undefined
        ? String(body.destination || "").trim() || null
        : existing.destination;
    const cargoDetails =
      body.cargoDetails !== undefined
        ? String(body.cargoDetails || "").trim() || null
        : existing.cargoDetails;
    const remarks =
      body.remarks !== undefined ? String(body.remarks || "").trim() || null : existing.remarks;

    if (!driverName || !contactDetails || !belongsTo) {
      return NextResponse.json(
        { error: "Driver Name, Contact Details, and Belongs To cannot be empty." },
        { status: 400 }
      );
    }

    const now = new Date();
    const updated = await db.transaction(async (tx) => {
      let customerId = existing.customerId;
      if (belongsTo !== existing.belongsTo) {
        const norm = normalizeName(belongsTo);
        const found = await tx
          .select()
          .from(customers)
          .where(eq(customers.normalizedName, norm))
          .limit(1);
        if (found.length > 0) {
          customerId = found[0].id;
        } else {
          const [createdCust] = await tx
            .insert(customers)
            .values({
              name: belongsTo,
              normalizedName: norm,
              contactPhone: contactDetails,
              companyType: "COMPANY",
            })
            .returning();
          customerId = createdCust.id;
        }
      }

      const [tripRow] = await tx
        .update(trips)
        .set({
          driverName,
          contactDetails,
          belongsTo,
          customerId,
          tripDate,
          startingLocation,
          destination,
          cargoDetails,
          remarks,
          paymentType,
          amount: nextAmount.toFixed(2),
          status,
          updatedAt: now,
        })
        .where(eq(trips.id, id))
        .returning();

      // Keep linked tokens & payment aligned with updated trip payment/customer
      await tx
        .update(tokens)
        .set({ paymentType })
        .where(eq(tokens.tripId, id));

      const [payRow] = await tx
        .select()
        .from(payments)
        .where(eq(payments.tripId, id))
        .limit(1);

      if (payRow) {
        const isCash = paymentType === "CASH";
        await tx
          .update(payments)
          .set({
            customerId,
            paymentType,
            amount: nextAmount.toFixed(2),
            paidAmount: isCash ? nextAmount.toFixed(2) : payRow.paidAmount,
            status: isCash
              ? "PAID"
              : Number(payRow.paidAmount) >= nextAmount && nextAmount > 0
                ? "PAID"
                : Number(payRow.paidAmount) > 0
                  ? "PARTIAL"
                  : "PENDING",
            paidAt: isCash ? payRow.paidAt || now : payRow.paidAt,
            updatedAt: now,
          })
          .where(eq(payments.id, payRow.id));
      }

      return tripRow;
    });

    return NextResponse.json({
      trip: { ...updated, amount: Number(updated.amount) },
    });
  } catch (error) {
    console.error("Admin trip PATCH error:", error);
    return NextResponse.json({ error: "Failed to update trip" }, { status: 500 });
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
      const [existing] = await tx.select().from(trips).where(eq(trips.id, id)).limit(1);
      if (!existing) return null;

      // Cascade deletes linked tokens & payment via FK
      await tx.delete(trips).where(eq(trips.id, id));

      // Recompute vehicle's totalTrips and lastVisitAt from remaining trips
      const statsRes = await tx.execute(sql`
        SELECT
          COUNT(*)::int AS cnt,
          MAX(entry_at) AS last_at
        FROM trips
        WHERE vehicle_id = ${existing.vehicleId}
      `);
      const cnt = Number(statsRes.rows[0]?.cnt ?? 0);
      const lastAt = statsRes.rows[0]?.last_at
        ? new Date(String(statsRes.rows[0].last_at))
        : null;

      await tx
        .update(vehicles)
        .set({
          totalTrips: cnt,
          lastVisitAt: lastAt,
          updatedAt: new Date(),
        })
        .where(eq(vehicles.id, existing.vehicleId));

      return existing;
    });

    if (!deleted) {
      return NextResponse.json({ error: "Trip not found" }, { status: 404 });
    }

    return NextResponse.json({ ok: true, deletedId: id });
  } catch (error) {
    console.error("Admin trip DELETE error:", error);
    return NextResponse.json({ error: "Failed to delete trip" }, { status: 500 });
  }
}
