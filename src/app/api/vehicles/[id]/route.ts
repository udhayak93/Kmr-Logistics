import { NextRequest, NextResponse } from "next/server";
import { eq, desc, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { ensureDatabaseReady } from "@/db/bootstrap";
import { vehicles, trips, tokens, payments, customers } from "@/db/schema";
import { requireApiSession, requireOperatorApiSession } from "@/lib/session";
import { buildVehicleParts, normalizeName, validateVehicleParts } from "@/lib/vehicle";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await requireApiSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    await ensureDatabaseReady();
    const db = getDb();
    const { id } = await context.params;

    const [vehicle] = await db
      .select()
      .from(vehicles)
      .where(eq(vehicles.id, id))
      .limit(1);

    if (!vehicle) {
      return NextResponse.json({ error: "Vehicle not found" }, { status: 404 });
    }

    const [tripRows, paymentSummary] = await Promise.all([
      db
        .select()
        .from(trips)
        .where(eq(trips.vehicleId, id))
        .orderBy(desc(trips.tripNumber)),
      db.execute(sql`
        SELECT
          COALESCE(SUM(CASE WHEN payment_type = 'CASH' THEN paid_amount ELSE 0 END), 0)::float8 AS total_cash_paid,
          COALESCE(SUM(CASE WHEN payment_type = 'CREDIT' AND status != 'PAID' THEN (amount - paid_amount) ELSE 0 END), 0)::float8 AS total_credit_pending,
          COALESCE(SUM(amount), 0)::float8 AS total_billed
        FROM payments
        WHERE vehicle_id = ${id}
      `),
    ]);

    const tripIds = tripRows.map((t) => t.id);
    const tokensByTrip: Record<string, { load: typeof tokens.$inferSelect | null; out: typeof tokens.$inferSelect | null }> = {};
    const paymentsByTrip: Record<string, typeof payments.$inferSelect> = {};

    if (tripIds.length > 0) {
      const [tokenRows, paymentRows] = await Promise.all([
        db
          .select()
          .from(tokens)
          .where(sql`${tokens.tripId} IN (${sql.join(tripIds.map((tid) => sql`${tid}`), sql`, `)})`),
        db
          .select()
          .from(payments)
          .where(sql`${payments.tripId} IN (${sql.join(tripIds.map((tid) => sql`${tid}`), sql`, `)})`),
      ]);

      for (const tk of tokenRows) {
        if (!tokensByTrip[tk.tripId]) tokensByTrip[tk.tripId] = { load: null, out: null };
        if (tk.tokenType === "LOAD") tokensByTrip[tk.tripId].load = tk;
        if (tk.tokenType === "OUT") tokensByTrip[tk.tripId].out = tk;
      }

      for (const p of paymentRows) {
        paymentsByTrip[p.tripId] = p;
      }
    }

    return NextResponse.json({
      vehicle,
      summary: {
        totalTrips: vehicle.totalTrips,
        totalCashPaid: Number(paymentSummary.rows[0]?.total_cash_paid ?? 0),
        totalCreditPending: Number(paymentSummary.rows[0]?.total_credit_pending ?? 0),
        totalBilled: Number(paymentSummary.rows[0]?.total_billed ?? 0),
      },
      history: tripRows.map((t) => ({
        ...t,
        amount: Number(t.amount),
        loadToken: tokensByTrip[t.id]?.load ?? null,
        outToken: tokensByTrip[t.id]?.out ?? null,
        payment: paymentsByTrip[t.id]
          ? {
              ...paymentsByTrip[t.id],
              amount: Number(paymentsByTrip[t.id].amount),
              paidAmount: Number(paymentsByTrip[t.id].paidAmount),
            }
          : null,
      })),
    });
  } catch (error) {
    console.error("Vehicle detail GET error:", error);
    return NextResponse.json({ error: "Failed to load vehicle history" }, { status: 500 });
  }
}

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
      .from(vehicles)
      .where(eq(vehicles.id, id))
      .limit(1);

    if (!existing) {
      return NextResponse.json({ error: "Vehicle not found" }, { status: 404 });
    }

    const parts =
      body.stateCode && body.rtoCode && body.lastFour
        ? buildVehicleParts({
            stateCode: String(body.stateCode),
            rtoCode: String(body.rtoCode),
            seriesCode: String(body.seriesCode || ""),
            lastFour: String(body.lastFour),
          })
        : null;

    if (parts) {
      const err = validateVehicleParts(parts);
      if (err) return NextResponse.json({ error: err }, { status: 400 });
      if (parts.normalized !== existing.vehicleNumberNormalized) {
        const conflict = await db
          .select({ id: vehicles.id })
          .from(vehicles)
          .where(eq(vehicles.vehicleNumberNormalized, parts.normalized))
          .limit(1);
        if (conflict.length > 0) {
          return NextResponse.json(
            { error: `Vehicle ${parts.formatted} already exists.` },
            { status: 409 }
          );
        }
      }
    }

    const driverName = String(body.driverName ?? existing.driverName).trim();
    const contactDetails = String(body.contactDetails ?? existing.contactDetails).trim();
    const belongsTo = String(body.belongsTo ?? existing.belongsTo).trim();

    if (!driverName || !contactDetails || !belongsTo) {
      return NextResponse.json(
        { error: "Driver Name, Contact Details, and Belongs To cannot be empty." },
        { status: 400 }
      );
    }

    const updated = await db.transaction(async (tx) => {
      let customerId = existing.customerId;
      if (belongsTo !== existing.belongsTo) {
        const normCust = normalizeName(belongsTo);
        const custRows = await tx
          .select()
          .from(customers)
          .where(eq(customers.normalizedName, normCust))
          .limit(1);
        if (custRows.length > 0) {
          customerId = custRows[0].id;
        } else {
          const [newCust] = await tx
            .insert(customers)
            .values({
              name: belongsTo,
              normalizedName: normCust,
              contactPhone: contactDetails,
              companyType: "COMPANY",
            })
            .returning();
          customerId = newCust.id;
        }
      }

      const [row] = await tx
        .update(vehicles)
        .set({
          ...(parts
            ? {
                stateCode: parts.stateCode,
                rtoCode: parts.rtoCode,
                seriesCode: parts.seriesCode,
                lastFour: parts.lastFour,
                vehicleNumberFormatted: parts.formatted,
                vehicleNumberNormalized: parts.normalized,
              }
            : {}),
          driverName,
          contactDetails,
          belongsTo,
          customerId,
          updatedAt: new Date(),
        })
        .where(eq(vehicles.id, id))
        .returning();

      return row;
    });

    return NextResponse.json({ vehicle: updated });
  } catch (error) {
    console.error("Vehicle PATCH error:", error);
    return NextResponse.json({ error: "Failed to update vehicle" }, { status: 500 });
  }
}
