import { NextRequest, NextResponse } from "next/server";
import { eq, desc, sql, and, ne } from "drizzle-orm";
import { getDb } from "@/db";
import { ensureDatabaseReady } from "@/db/bootstrap";
import { vehicles, trips, tokens, payments, customers, drivers } from "@/db/schema";
import { requireApiSession, requireFleetWriteApiSession } from "@/lib/session";
import { buildVehicleParts, validateVehicleParts } from "@/lib/vehicle";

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

    const [ownerRow, driverRow, tripRows, paymentSummary] = await Promise.all([
      vehicle.customerId
        ? db.select().from(customers).where(eq(customers.id, vehicle.customerId)).limit(1)
        : Promise.resolve([]),
      vehicle.currentDriverId
        ? db.select().from(drivers).where(eq(drivers.id, vehicle.currentDriverId)).limit(1)
        : Promise.resolve([]),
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
    const tokensByTrip: Record<
      string,
      { load: typeof tokens.$inferSelect | null; out: typeof tokens.$inferSelect | null }
    > = {};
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

    const owner = ownerRow[0] || null;
    const driver = driverRow[0] || null;

    return NextResponse.json({
      vehicle: {
        ...vehicle,
        ownerCode: owner?.ownerCode || "",
        ownerCompanyName: owner?.name || vehicle.belongsTo,
        ownerName: owner?.ownerName || owner?.name || vehicle.belongsTo,
        ownerMobile: owner?.contactPhone || "",
        driverCode: driver?.driverCode || "",
        driverName: driver?.name || vehicle.driverName,
        driverMobile: driver?.mobile || vehicle.contactDetails,
        driverLicenseNumber: driver?.licenseNumber || "",
      },
      owner,
      driver,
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
  const guard = await requireFleetWriteApiSession();
  if (!guard.session) {
    return NextResponse.json(
      { error: guard.status === 401 ? "Unauthorized" : "Forbidden: Write permission required" },
      { status: guard.status }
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

    const result = await db.transaction(async (tx) => {
      let customerId = existing.customerId;
      let belongsTo = existing.belongsTo;

      if (body.customerId && body.customerId !== existing.customerId) {
        const [owner] = await tx
          .select()
          .from(customers)
          .where(eq(customers.id, String(body.customerId)))
          .limit(1);
        if (!owner) {
          return { errorStatus: 404 as const, error: "Selected Owner does not exist." };
        }
        customerId = owner.id;
        belongsTo = owner.name;
      }

      let currentDriverId = existing.currentDriverId;
      let driverName = String(body.driverName ?? existing.driverName).trim();
      let contactDetails = String(body.contactDetails ?? existing.contactDetails).trim();

      if (body.currentDriverId !== undefined) {
        const nextDriverId = body.currentDriverId ? String(body.currentDriverId) : null;
        if (nextDriverId !== existing.currentDriverId) {
          // Unlink previous driver if pointing to this vehicle
          if (existing.currentDriverId) {
            await tx
              .update(drivers)
              .set({ assignedVehicleId: null, updatedAt: new Date() })
              .where(
                and(
                  eq(drivers.id, existing.currentDriverId),
                  eq(drivers.assignedVehicleId, id)
                )
              );
          }

          if (nextDriverId) {
            const [drv] = await tx
              .select()
              .from(drivers)
              .where(eq(drivers.id, nextDriverId))
              .limit(1);
            if (!drv) {
              return { errorStatus: 404 as const, error: "Selected driver not found." };
            }
            if (drv.assignedVehicleId && drv.assignedVehicleId !== id) {
              await tx
                .update(vehicles)
                .set({ currentDriverId: null, updatedAt: new Date() })
                .where(eq(vehicles.id, drv.assignedVehicleId));
            }
            await tx
              .update(drivers)
              .set({ assignedVehicleId: id, updatedAt: new Date() })
              .where(eq(drivers.id, nextDriverId));

            currentDriverId = drv.id;
            driverName = drv.name;
            contactDetails = drv.mobile;
          } else {
            currentDriverId = null;
            driverName = "Unassigned";
            contactDetails = "—";
          }
        }
      }

      const vehicleType =
        body.vehicleType !== undefined
          ? String(body.vehicleType || "Lorry").trim() || "Lorry"
          : existing.vehicleType;
      const capacityTons =
        body.capacityTons !== undefined
          ? String(body.capacityTons || "").trim() || null
          : existing.capacityTons;
      const notes =
        body.notes !== undefined ? String(body.notes || "").trim() || null : existing.notes;
      const isActive =
        body.isActive !== undefined ? Boolean(body.isActive) : existing.isActive;

      // Clear any duplicate vehicle pointers pointing to the same driver
      if (currentDriverId) {
        await tx
          .update(vehicles)
          .set({ currentDriverId: null })
          .where(and(eq(vehicles.currentDriverId, currentDriverId), ne(vehicles.id, id)));
      }

      // Notice: historical trips retain their original snapshots and are NEVER overwritten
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
          vehicleType,
          capacityTons,
          notes,
          isActive,
          currentDriverId,
          driverName,
          contactDetails,
          belongsTo,
          customerId,
          updatedAt: new Date(),
        })
        .where(eq(vehicles.id, id))
        .returning();

      return { ok: true as const, vehicle: row };
    });

    if ("errorStatus" in result) {
      return NextResponse.json({ error: result.error }, { status: result.errorStatus });
    }

    return NextResponse.json({ vehicle: result.vehicle });
  } catch (error) {
    console.error("Vehicle PATCH error:", error);
    return NextResponse.json({ error: "Failed to update vehicle" }, { status: 500 });
  }
}
