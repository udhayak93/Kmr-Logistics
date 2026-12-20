import { eq, sql, and } from "drizzle-orm";
import { getDb } from "@/db";
import { ensureDatabaseReady } from "@/db/bootstrap";
import { customers, vehicles, trips, tokens, payments } from "@/db/schema";
import { buildVehicleParts, normalizeName, validateVehicleParts } from "@/lib/vehicle";

export interface CreateTripInput {
  stateCode: string;
  rtoCode: string;
  seriesCode?: string;
  lastFour: string;
  driverName: string;
  contactDetails: string;
  belongsTo: string;
  paymentType: "CASH" | "CREDIT";
  amount?: number | string;
  updateVehicleMaster?: boolean;
  issueToken?: "NONE" | "LOAD" | "OUT";
  idempotencyKey?: string;
  userId?: string | null;
}

export async function createTripTransaction(input: CreateTripInput) {
  await ensureDatabaseReady();
  const db = getDb();

  const parts = buildVehicleParts({
    stateCode: input.stateCode,
    rtoCode: input.rtoCode,
    seriesCode: input.seriesCode,
    lastFour: input.lastFour,
  });

  const vehicleErr = validateVehicleParts(parts);
  if (vehicleErr) {
    throw new Error(vehicleErr);
  }

  const driverName = input.driverName.trim();
  const contactDetails = input.contactDetails.trim();
  const belongsTo = input.belongsTo.trim();

  if (!driverName) throw new Error("Driver Name is required.");
  if (!contactDetails) throw new Error("Contact Details are required.");
  if (!belongsTo) throw new Error("Belongs To (Company / Owner Name) is required.");
  if (input.paymentType !== "CASH" && input.paymentType !== "CREDIT") {
    throw new Error("Payment Type must be CASH or CREDIT.");
  }

  const numericAmount = Math.max(0, Number(input.amount || 0));
  const amountStr = Number.isFinite(numericAmount) ? numericAmount.toFixed(2) : "0.00";
  const now = new Date();

  return db.transaction(async (tx) => {
    // 1. Idempotency check to prevent duplicate submissions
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

    // 2. Find or create Customer Master
    const normalizedCustomer = normalizeName(belongsTo);
    let customerId: string;
    const existingCustomers = await tx
      .select()
      .from(customers)
      .where(eq(customers.normalizedName, normalizedCustomer))
      .limit(1);

    if (existingCustomers.length > 0) {
      customerId = existingCustomers[0].id;
      if (!existingCustomers[0].contactPhone && contactDetails) {
        await tx
          .update(customers)
          .set({ contactPhone: contactDetails, updatedAt: now })
          .where(eq(customers.id, customerId));
      }
    } else {
      const [newCustomer] = await tx
        .insert(customers)
        .values({
          name: belongsTo,
          normalizedName: normalizedCustomer,
          contactPhone: contactDetails,
          companyType: belongsTo.toLowerCase().includes("infra") ||
            belongsTo.toLowerCase().includes("const") ||
            belongsTo.toLowerCase().includes("logistics") ||
            belongsTo.toLowerCase().includes("traders") ||
            belongsTo.toLowerCase().includes("pvt") ||
            belongsTo.toLowerCase().includes("ltd")
            ? "COMPANY"
            : "OWNER",
        })
        .returning();
      customerId = newCustomer.id;
    }

    // 3. Find or create Vehicle Master (with row lock when existing to serialize trip numbering)
    let vehicleId: string;
    const existingVehicleRes = await tx.execute(
      sql`SELECT id FROM vehicles WHERE vehicle_number_normalized = ${parts.normalized} FOR UPDATE`
    );

    if (existingVehicleRes.rows.length > 0) {
      vehicleId = String(existingVehicleRes.rows[0].id);
      if (input.updateVehicleMaster !== false) {
        await tx
          .update(vehicles)
          .set({
            stateCode: parts.stateCode,
            rtoCode: parts.rtoCode,
            seriesCode: parts.seriesCode,
            lastFour: parts.lastFour,
            vehicleNumberFormatted: parts.formatted,
            driverName,
            contactDetails,
            belongsTo,
            customerId,
            updatedAt: now,
          })
          .where(eq(vehicles.id, vehicleId));
      }
    } else {
      const [createdVehicle] = await tx
        .insert(vehicles)
        .values({
          stateCode: parts.stateCode,
          rtoCode: parts.rtoCode,
          seriesCode: parts.seriesCode,
          lastFour: parts.lastFour,
          vehicleNumberFormatted: parts.formatted,
          vehicleNumberNormalized: parts.normalized,
          driverName,
          contactDetails,
          belongsTo,
          customerId,
          totalTrips: 0,
        })
        .returning();
      vehicleId = createdVehicle.id;
    }

    // 4. Compute accurate sequential Trip Count for this vehicle
    const maxTripRes = await tx.execute(
      sql`SELECT COALESCE(MAX(trip_number), 0)::int AS max_trip FROM trips WHERE vehicle_id = ${vehicleId}`
    );
    const nextTripNumber = Number(maxTripRes.rows[0]?.max_trip ?? 0) + 1;

    // 5. Monotonic Entry Serial Number (never reused even if deleted)
    const seqRes = await tx.execute(sql`SELECT nextval('trip_serial_seq')::int AS seq`);
    const serialNumber = Number(seqRes.rows[0].seq);
    const serialDisplay = String(serialNumber).padStart(4, "0");

    const initialStatus =
      input.issueToken === "LOAD"
        ? "LOADED"
        : input.issueToken === "OUT"
          ? "EXITED"
          : "ENTERED";

    const [createdTrip] = await tx
      .insert(trips)
      .values({
        serialNumber,
        serialDisplay,
        vehicleId,
        customerId,
        tripNumber: nextTripNumber,
        vehicleNumberFormatted: parts.formatted,
        driverName,
        contactDetails,
        belongsTo,
        paymentType: input.paymentType,
        amount: amountStr,
        status: initialStatus,
        idempotencyKey: input.idempotencyKey || null,
        createdByUserId: input.userId || null,
        entryAt: now,
      })
      .returning();

    // Update Vehicle Master summary
    await tx
      .update(vehicles)
      .set({
        totalTrips: nextTripNumber,
        lastVisitAt: now,
        updatedAt: now,
      })
      .where(eq(vehicles.id, vehicleId));

    // 6. Create exactly one Payment record per Trip
    const isCash = input.paymentType === "CASH";
    await tx.insert(payments).values({
      tripId: createdTrip.id,
      vehicleId,
      customerId,
      paymentType: input.paymentType,
      amount: amountStr,
      paidAmount: isCash ? amountStr : "0.00",
      status: isCash ? "PAID" : "PENDING",
      paidAt: isCash ? now : null,
      recordedByUserId: input.userId || null,
    });

    // 7. Optionally issue immediate Load or OUT Token sharing this exact Trip ID
    const createdTokens = [];
    if (input.issueToken === "LOAD" || input.issueToken === "OUT") {
      const seqName =
        input.issueToken === "LOAD" ? "load_token_serial_seq" : "out_token_serial_seq";
      const prefix = input.issueToken === "LOAD" ? "LT" : "OT";
      const tokenSeqRes = await tx.execute(
        sql.raw(`SELECT nextval('${seqName}')::int AS seq`)
      );
      const tokenSeq = Number(tokenSeqRes.rows[0].seq);
      const tokenNumber = `${prefix}-${String(tokenSeq).padStart(4, "0")}`;

      const [createdToken] = await tx
        .insert(tokens)
        .values({
          tripId: createdTrip.id,
          vehicleId,
          tokenType: input.issueToken,
          serialNumber: tokenSeq,
          tokenNumber,
          vehicleNumberFormatted: parts.formatted,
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
      trip: createdTrip,
      tokens: createdTokens,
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
    // Lock the trip row to prevent concurrent duplicate token generation
    const tripRes = await tx.execute(
      sql`SELECT id, vehicle_id, vehicle_number_formatted, payment_type, status FROM trips WHERE id = ${params.tripId} FOR UPDATE`
    );

    if (tripRes.rows.length === 0) {
      throw new Error("Trip not found.");
    }

    const tripRow = tripRes.rows[0];

    // Check if this token type already exists for this Trip ID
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

    // Update trip status (OUT supersedes LOAD, LOAD advances ENTERED)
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
