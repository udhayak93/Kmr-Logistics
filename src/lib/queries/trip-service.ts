import { eq, sql, and } from "drizzle-orm";
import { getDb } from "@/db";
import { ensureDatabaseReady } from "@/db/bootstrap";
import { customers, drivers, vehicles, trips, tokens, payments } from "@/db/schema";
import { buildVehicleParts, getISTDateStringSafe } from "@/lib/trip-helpers";

export class VehicleNotRegisteredError extends Error {
  constructor(message = "Vehicle not registered. Please register this vehicle first.") {
    super(message);
    this.name = "VehicleNotRegisteredError";
  }
}

export interface CreateTripInput {
  vehicleId?: string;
  stateCode?: string;
  rtoCode?: string;
  seriesCode?: string;
  lastFour?: string;
  driverId?: string | null;
  tripDate?: string;
  startingLocation?: string;
  destination?: string;
  cargoDetails?: string;
  remarks?: string;
  paymentType: "CASH" | "CREDIT";
  amount?: number | string;
  issueToken?: "NONE" | "LOAD" | "OUT" | "BOTH";
  idempotencyKey?: string;
  userId?: string | null;
}

export async function createTripTransaction(input: CreateTripInput) {
  await ensureDatabaseReady();
  const db = getDb();

  if (input.paymentType !== "CASH" && input.paymentType !== "CREDIT") {
    throw new Error("Payment Type must be CASH or CREDIT.");
  }

  const tripDate = getISTDateStringSafe(input.tripDate);
  const startingLocation = (input.startingLocation || "").trim();
  const destination = (input.destination || "").trim();
  const cargoDetails = (input.cargoDetails || "").trim() || null;
  const remarks = (input.remarks || "").trim() || null;

  if (!startingLocation) {
    throw new Error("Starting Location is required.");
  }
  if (!destination) {
    throw new Error("Destination is required.");
  }

  const numericAmount = Math.max(0, Number(input.amount || 0));
  const amountStr = Number.isFinite(numericAmount) ? numericAmount.toFixed(2) : "0.00";
  const now = new Date();

  return db.transaction(async (tx) => {
    // 1. Idempotency check to prevent accidental duplicate form submissions
    if (input.idempotencyKey) {
      const existingByKey = await tx
        .select()
        .from(trips)
        .where(eq(trips.idempotencyKey, input.idempotencyKey))
        .limit(1);

      if (existingByKey.length > 0) {
        const existingTrip = existingByKey[0];
        const existingTokens = await tx
          .select()
          .from(tokens)
          .where(eq(tokens.tripId, existingTrip.id));
        return {
          trip: existingTrip,
          tokens: existingTokens,
          deduplicated: true,
        };
      }
    }

    // 2. Locate registered Vehicle strictly (never auto-create Vehicle or Owner)
    let vehicleRow: typeof vehicles.$inferSelect | undefined;

    if (input.vehicleId) {
      const res = await tx.execute(
        sql`SELECT * FROM vehicles WHERE id = ${input.vehicleId} FOR UPDATE`
      );
      if (res.rows.length > 0) {
        const r = res.rows[0];
        vehicleRow = {
          id: String(r.id),
          stateCode: String(r.state_code),
          rtoCode: String(r.rto_code),
          seriesCode: String(r.series_code || ""),
          lastFour: String(r.last_four),
          vehicleNumberFormatted: String(r.vehicle_number_formatted),
          vehicleNumberNormalized: String(r.vehicle_number_normalized),
          vehicleType: String(r.vehicle_type || "Lorry"),
          capacityTons: r.capacity_tons ? String(r.capacity_tons) : null,
          notes: r.notes ? String(r.notes) : null,
          currentDriverId: r.current_driver_id ? String(r.current_driver_id) : null,
          driverName: String(r.driver_name),
          contactDetails: String(r.contact_details),
          belongsTo: String(r.belongs_to),
          customerId: r.customer_id ? String(r.customer_id) : null,
          isActive: r.is_active !== false,
          totalTrips: Number(r.total_trips ?? 0),
          lastVisitAt: r.last_visit_at ? new Date(String(r.last_visit_at)) : null,
          createdAt: new Date(String(r.created_at)),
          updatedAt: new Date(String(r.updated_at)),
        };
      }
    } else if (input.stateCode && input.rtoCode && input.lastFour) {
      const parts = buildVehicleParts({
        stateCode: input.stateCode,
        rtoCode: input.rtoCode,
        seriesCode: input.seriesCode,
        lastFour: input.lastFour,
      });
      const res = await tx.execute(
        sql`SELECT * FROM vehicles WHERE vehicle_number_normalized = ${parts.normalized} FOR UPDATE`
      );
      if (res.rows.length > 0) {
        const r = res.rows[0];
        vehicleRow = {
          id: String(r.id),
          stateCode: String(r.state_code),
          rtoCode: String(r.rto_code),
          seriesCode: String(r.series_code || ""),
          lastFour: String(r.last_four),
          vehicleNumberFormatted: String(r.vehicle_number_formatted),
          vehicleNumberNormalized: String(r.vehicle_number_normalized),
          vehicleType: String(r.vehicle_type || "Lorry"),
          capacityTons: r.capacity_tons ? String(r.capacity_tons) : null,
          notes: r.notes ? String(r.notes) : null,
          currentDriverId: r.current_driver_id ? String(r.current_driver_id) : null,
          driverName: String(r.driver_name),
          contactDetails: String(r.contact_details),
          belongsTo: String(r.belongs_to),
          customerId: r.customer_id ? String(r.customer_id) : null,
          isActive: r.is_active !== false,
          totalTrips: Number(r.total_trips ?? 0),
          lastVisitAt: r.last_visit_at ? new Date(String(r.last_visit_at)) : null,
          createdAt: new Date(String(r.created_at)),
          updatedAt: new Date(String(r.updated_at)),
        };
      }
    }

    if (!vehicleRow) {
      throw new VehicleNotRegisteredError(
        "Vehicle not registered. Please register this vehicle first."
      );
    }

    if (!vehicleRow.isActive) {
      throw new Error(`Vehicle ${vehicleRow.vehicleNumberFormatted} is currently inactive.`);
    }

    // 3. Fetch linked Owner Master snapshot from DB
    let ownerRow: typeof customers.$inferSelect | null = null;
    if (vehicleRow.customerId) {
      const foundOwner = await tx
        .select()
        .from(customers)
        .where(eq(customers.id, vehicleRow.customerId))
        .limit(1);
      ownerRow = foundOwner[0] || null;
    }

    const ownerCompanyName = ownerRow?.name || vehicleRow.belongsTo;
    const ownerName = ownerRow?.ownerName || ownerRow?.name || vehicleRow.belongsTo;
    const ownerMobile = ownerRow?.contactPhone || null;
    const ownerCodeSnapshot = ownerRow?.ownerCode || null;

    // 4. Fetch assigned Driver (or selected driverId) snapshot from DB — preserves historical records
    const resolvedDriverId = input.driverId || vehicleRow.currentDriverId;
    let driverRow: typeof drivers.$inferSelect | null = null;
    if (resolvedDriverId) {
      const foundDriver = await tx
        .select()
        .from(drivers)
        .where(eq(drivers.id, resolvedDriverId))
        .limit(1);
      driverRow = foundDriver[0] || null;
    }

    const driverNameSnapshot = driverRow?.name || vehicleRow.driverName;
    const driverMobileSnapshot = driverRow?.mobile || vehicleRow.contactDetails;
    const driverCodeSnapshot = driverRow?.driverCode || null;

    if (!driverNameSnapshot || driverNameSnapshot === "Unassigned") {
      throw new Error(
        `No driver is assigned to ${vehicleRow.vehicleNumberFormatted}. Please assign a driver first.`
      );
    }

    // 5. Compute accurate sequential Trip Count for this vehicle
    const maxTripRes = await tx.execute(
      sql`SELECT COALESCE(MAX(trip_number), 0)::int AS max_trip FROM trips WHERE vehicle_id = ${vehicleRow.id}`
    );
    const nextTripNumber = Number(maxTripRes.rows[0]?.max_trip ?? 0) + 1;

    // 6. Monotonic Entry Serial Number (never reused even if deleted)
    const seqRes = await tx.execute(sql`SELECT nextval('trip_serial_seq')::int AS seq`);
    const serialNumber = Number(seqRes.rows[0].seq);
    const serialDisplay = String(serialNumber).padStart(4, "0");

    const initialStatus =
      input.issueToken === "BOTH" || input.issueToken === "OUT"
        ? "EXITED"
        : input.issueToken === "LOAD"
          ? "LOADED"
          : "ENTERED";

    // Entry timestamp respects selected tripDate (using current IST time of day if today, or noon IST for backdated entries)
    const todayIST = getISTDateStringSafe();
    const entryAt =
      tripDate === todayIST
        ? now
        : new Date(`${tripDate}T12:00:00.000+05:30`);

    const [createdTrip] = await tx
      .insert(trips)
      .values({
        serialNumber,
        serialDisplay,
        vehicleId: vehicleRow.id,
        customerId: vehicleRow.customerId,
        driverId: driverRow?.id || vehicleRow.currentDriverId || null,
        tripNumber: nextTripNumber,
        tripDate,
        vehicleNumberFormatted: vehicleRow.vehicleNumberFormatted,
        vehicleType: vehicleRow.vehicleType,
        driverCodeSnapshot,
        driverName: driverNameSnapshot,
        contactDetails: driverMobileSnapshot,
        ownerCodeSnapshot,
        belongsTo: ownerCompanyName,
        ownerName,
        ownerMobile,
        startingLocation,
        destination,
        cargoDetails,
        remarks,
        paymentType: input.paymentType,
        amount: amountStr,
        status: initialStatus,
        idempotencyKey: input.idempotencyKey || null,
        createdByUserId: input.userId || null,
        entryAt,
      })
      .returning();

    // Update Vehicle Master summary counters (never overwriting owner/driver master unnecessarily)
    await tx
      .update(vehicles)
      .set({
        totalTrips: nextTripNumber,
        lastVisitAt: entryAt,
        updatedAt: now,
      })
      .where(eq(vehicles.id, vehicleRow.id));

    // 7. Create exactly one Payment record per Trip
    const isCash = input.paymentType === "CASH";
    await tx.insert(payments).values({
      tripId: createdTrip.id,
      vehicleId: vehicleRow.id,
      customerId: vehicleRow.customerId,
      paymentType: input.paymentType,
      amount: amountStr,
      paidAmount: isCash ? amountStr : "0.00",
      status: isCash ? "PAID" : "PENDING",
      paidAt: isCash ? entryAt : null,
      recordedByUserId: input.userId || null,
    });

    // 8. Optionally issue immediate Load, OUT, or BOTH Tokens sharing this exact Trip ID
    const createdTokens = [];
    const typesToIssue: Array<"LOAD" | "OUT"> =
      input.issueToken === "BOTH"
        ? ["LOAD", "OUT"]
        : input.issueToken === "LOAD" || input.issueToken === "OUT"
          ? [input.issueToken]
          : [];

    for (const tokenType of typesToIssue) {
      const seqName =
        tokenType === "LOAD" ? "load_token_serial_seq" : "out_token_serial_seq";
      const prefix = tokenType === "LOAD" ? "LT" : "OT";
      const tokenSeqRes = await tx.execute(
        sql.raw(`SELECT nextval('${seqName}')::int AS seq`)
      );
      const tokenSeq = Number(tokenSeqRes.rows[0].seq);
      const tokenNumber = `${prefix}-${String(tokenSeq).padStart(4, "0")}`;

      const [createdToken] = await tx
        .insert(tokens)
        .values({
          tripId: createdTrip.id,
          vehicleId: vehicleRow.id,
          tokenType,
          serialNumber: tokenSeq,
          tokenNumber,
          vehicleNumberFormatted: vehicleRow.vehicleNumberFormatted,
          paymentType: input.paymentType,
          printCount: 1,
          lastPrintedAt: now,
          issuedByUserId: input.userId || null,
          createdAt: now,
        })
        .returning();

      createdTokens.push(createdToken);
    }

    return {
      trip: { ...createdTrip, amount: Number(createdTrip.amount) },
      tokens: createdTokens,
      loadToken: createdTokens.find((t) => t.tokenType === "LOAD") ?? null,
      outToken: createdTokens.find((t) => t.tokenType === "OUT") ?? null,
      deduplicated: false,
    };
  });
}

export async function issueTokenForTrip(params: {
  tripId: string;
  tokenType: "LOAD" | "OUT";
  userId?: string | null;
}) {
  await ensureDatabaseReady();
  const db = getDb();
  const now = new Date();

  return db.transaction(async (tx) => {
    const tripRes = await tx.execute(
      sql`SELECT id, vehicle_id, vehicle_number_formatted, payment_type, status FROM trips WHERE id = ${params.tripId} FOR UPDATE`
    );

    if (tripRes.rows.length === 0) {
      throw new Error("Trip not found.");
    }

    const tripRow = tripRes.rows[0];

    const existing = await tx
      .select()
      .from(tokens)
      .where(and(eq(tokens.tripId, params.tripId), eq(tokens.tokenType, params.tokenType)))
      .limit(1);

    if (existing.length > 0) {
      return {
        token: existing[0],
        alreadyExisted: true,
      };
    }

    const seqName =
      params.tokenType === "LOAD" ? "load_token_serial_seq" : "out_token_serial_seq";
    const prefix = params.tokenType === "LOAD" ? "LT" : "OT";
    const tokenSeqRes = await tx.execute(
      sql.raw(`SELECT nextval('${seqName}')::int AS seq`)
    );
    const tokenSeq = Number(tokenSeqRes.rows[0].seq);
    const tokenNumber = `${prefix}-${String(tokenSeq).padStart(4, "0")}`;

    const [createdToken] = await tx
      .insert(tokens)
      .values({
        tripId: params.tripId,
        vehicleId: String(tripRow.vehicle_id),
        tokenType: params.tokenType,
        serialNumber: tokenSeq,
        tokenNumber,
        vehicleNumberFormatted: String(tripRow.vehicle_number_formatted),
        paymentType: String(tripRow.payment_type),
        printCount: 1,
        lastPrintedAt: now,
        issuedByUserId: params.userId || null,
        createdAt: now,
      })
      .returning();

    const nextStatus =
      params.tokenType === "OUT"
        ? "EXITED"
        : tripRow.status === "EXITED"
          ? "EXITED"
          : "LOADED";

    await tx
      .update(trips)
      .set({ status: nextStatus, updatedAt: now })
      .where(eq(trips.id, params.tripId));

    return {
      token: createdToken,
      alreadyExisted: false,
    };
  });
}

/**
 * Ensures both LOAD and OUT bills/tokens exist for a given Trip ID without
 * duplicating existing tokens or incrementing trip count, and increments
 * printCount when reprinting existing bills.
 */
export async function issueCombinedTokensForTrip(params: {
  tripId: string;
  userId?: string | null;
}) {
  await ensureDatabaseReady();
  const db = getDb();
  const now = new Date();

  return db.transaction(async (tx) => {
    const tripRes = await tx.execute(
      sql`SELECT id, vehicle_id, vehicle_number_formatted, payment_type, status FROM trips WHERE id = ${params.tripId} FOR UPDATE`
    );

    if (tripRes.rows.length === 0) {
      throw new Error("Trip not found.");
    }

    const tripRow = tripRes.rows[0];
    const existingRows = await tx
      .select()
      .from(tokens)
      .where(eq(tokens.tripId, params.tripId));

    let loadToken = existingRows.find((t) => t.tokenType === "LOAD") ?? null;
    let outToken = existingRows.find((t) => t.tokenType === "OUT") ?? null;

    if (loadToken) {
      const [updated] = await tx
        .update(tokens)
        .set({
          printCount: sql`${tokens.printCount} + 1`,
          lastPrintedAt: now,
        })
        .where(eq(tokens.id, loadToken.id))
        .returning();
      loadToken = updated;
    } else {
      const seqRes = await tx.execute(
        sql`SELECT nextval('load_token_serial_seq')::int AS seq`
      );
      const tokenSeq = Number(seqRes.rows[0].seq);
      const [created] = await tx
        .insert(tokens)
        .values({
          tripId: params.tripId,
          vehicleId: String(tripRow.vehicle_id),
          tokenType: "LOAD",
          serialNumber: tokenSeq,
          tokenNumber: `LT-${String(tokenSeq).padStart(4, "0")}`,
          vehicleNumberFormatted: String(tripRow.vehicle_number_formatted),
          paymentType: String(tripRow.payment_type),
          printCount: 1,
          lastPrintedAt: now,
          issuedByUserId: params.userId || null,
          createdAt: now,
        })
        .returning();
      loadToken = created;
    }

    if (outToken) {
      const [updated] = await tx
        .update(tokens)
        .set({
          printCount: sql`${tokens.printCount} + 1`,
          lastPrintedAt: now,
        })
        .where(eq(tokens.id, outToken.id))
        .returning();
      outToken = updated;
    } else {
      const seqRes = await tx.execute(
        sql`SELECT nextval('out_token_serial_seq')::int AS seq`
      );
      const tokenSeq = Number(seqRes.rows[0].seq);
      const [created] = await tx
        .insert(tokens)
        .values({
          tripId: params.tripId,
          vehicleId: String(tripRow.vehicle_id),
          tokenType: "OUT",
          serialNumber: tokenSeq,
          tokenNumber: `OT-${String(tokenSeq).padStart(4, "0")}`,
          vehicleNumberFormatted: String(tripRow.vehicle_number_formatted),
          paymentType: String(tripRow.payment_type),
          printCount: 1,
          lastPrintedAt: now,
          issuedByUserId: params.userId || null,
          createdAt: now,
        })
        .returning();
      outToken = created;
    }

    if (tripRow.status !== "EXITED") {
      await tx
        .update(trips)
        .set({ status: "EXITED", updatedAt: now })
        .where(eq(trips.id, params.tripId));
    }

    return {
      loadToken,
      outToken,
      alreadyExisted: existingRows.length === 2,
    };
  });
}
