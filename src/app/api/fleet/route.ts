import { NextRequest, NextResponse } from "next/server";
import { eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { ensureDatabaseReady } from "@/db/bootstrap";
import { payments, trips, vehicles } from "@/db/schema";
import { requireApiSession } from "@/lib/session";
import { getISTDateString, getISTDayBounds } from "@/lib/ist";

function dateRange(date: string, month: string) {
  if (/^\\d{4}-\\d{2}$/.test(month)) {
    const [year, mon] = month.split("-").map(Number);
    const nextYear = mon === 12 ? year + 1 : year;
    const nextMonth = mon === 12 ? 1 : mon + 1;
    return {
      start: new Date(`${month}-01T00:00:00.000+05:30`),
      end: new Date(`${nextYear}-${String(nextMonth).padStart(2, "0")}-01T00:00:00.000+05:30`),
      label: month,
    };
  }
  const bounds = getISTDayBounds(date);
  return { start: bounds.start, end: bounds.end, label: bounds.dateStr };
}

export async function GET(req: NextRequest) {
  const session = await requireApiSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    await ensureDatabaseReady();
    const params = req.nextUrl.searchParams;
    const date = params.get("date") || getISTDateString();
    const month = params.get("month") || "";
    const { start, end, label } = dateRange(date, month);
    const db = getDb();

    const [summary, ownerRows, vehicleRows, tripRows] = await Promise.all([
      db.execute(sql`
        SELECT COUNT(*)::int AS trips,
          COUNT(DISTINCT vehicle_id)::int AS vehicles,
          COALESCE(SUM(end_km - start_km), 0)::int AS total_km
        FROM trips WHERE entry_at >= ${start} AND entry_at < ${end}
      `),
      db.execute(sql`
        SELECT v.belongs_to AS owner,
          COUNT(DISTINCT v.id)::int AS total_vehicles,
          COUNT(DISTINCT t.vehicle_id)::int AS vehicles_run,
          COUNT(t.id)::int AS trips,
          COALESCE(SUM(t.end_km - t.start_km), 0)::int AS total_km
        FROM vehicles v
        LEFT JOIN trips t ON t.vehicle_id = v.id AND t.entry_at >= ${start} AND t.entry_at < ${end}
        GROUP BY v.belongs_to
        ORDER BY v.belongs_to
      `),
      db.execute(sql`
        SELECT v.id, v.vehicle_number_formatted AS vehicle_number,
          v.driver_name, v.belongs_to AS owner,
          COUNT(t.id)::int AS trips,
          COALESCE(SUM(t.end_km - t.start_km), 0)::int AS total_km,
          MAX(t.entry_at) AS last_trip_at
        FROM vehicles v
        LEFT JOIN trips t ON t.vehicle_id = v.id AND t.entry_at >= ${start} AND t.entry_at < ${end}
        GROUP BY v.id, v.vehicle_number_formatted, v.driver_name, v.belongs_to
        ORDER BY v.belongs_to, v.vehicle_number_formatted
      `),
      db.execute(sql`
        SELECT t.id, t.serial_display, t.trip_number,
          t.vehicle_number_formatted AS vehicle_number, t.driver_name,
          t.belongs_to AS owner, t.start_km, t.end_km,
          (t.end_km - t.start_km)::int AS total_km,
          t.from_location, t.to_location, t.entry_at
        FROM trips t
        WHERE t.entry_at >= ${start} AND t.entry_at < ${end}
        ORDER BY t.entry_at DESC, t.serial_number DESC
        LIMIT 300
      `),
    ]);

    return NextResponse.json({
      period: label,
      summary: {
        trips: Number(summary.rows[0]?.trips || 0),
        vehicles: Number(summary.rows[0]?.vehicles || 0),
        totalKm: Number(summary.rows[0]?.total_km || 0),
      },
      owners: ownerRows.rows,
      vehicles: vehicleRows.rows,
      trips: tripRows.rows,
    });
  } catch (error) {
    console.error("Fleet report error:", error);
    return NextResponse.json({ error: "Unable to load fleet report" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const session = await requireApiSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const role = (session.user as { role?: string }).role || "operator";
  if (role !== "admin" && role !== "operator") {
    return NextResponse.json({ error: "Only operators and admins can enter trips" }, { status: 403 });
  }

  try {
    await ensureDatabaseReady();
    const body = await req.json();
    const vehicleId = String(body.vehicleId || "");
    const date = String(body.date || getISTDateString());
    const startKm = Number(body.startKm);
    const endKm = Number(body.endKm);
    const fromLocation = String(body.fromLocation || "").trim();
    const toLocation = String(body.toLocation || "").trim();

    if (!/^[0-9a-f-]{36}$/i.test(vehicleId)) {
      return NextResponse.json({ error: "Select a valid vehicle" }, { status: 400 });
    }
    if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(date)) {
      return NextResponse.json({ error: "Enter a valid trip date" }, { status: 400 });
    }
    if (!Number.isSafeInteger(startKm) || !Number.isSafeInteger(endKm) || startKm < 0 || endKm < startKm) {
      return NextResponse.json({ error: "KM readings must be valid and ending KM cannot be less than starting KM" }, { status: 400 });
    }
    if (!fromLocation || !toLocation) {
      return NextResponse.json({ error: "From and destination are required" }, { status: 400 });
    }

    const db = getDb();
    const bounds = getISTDayBounds(date);
    const created = await db.transaction(async (tx) => {
      const [vehicle] = await tx.select().from(vehicles).where(eq(vehicles.id, vehicleId)).limit(1);
      if (!vehicle) throw new Error("Vehicle not found");

      await tx.execute(sql`SELECT id FROM vehicles WHERE id = ${vehicleId} FOR UPDATE`);
      const maxTrip = await tx.execute(sql`SELECT COALESCE(MAX(trip_number), 0)::int AS n FROM trips WHERE vehicle_id = ${vehicleId}`);
      const tripNumber = Number(maxTrip.rows[0]?.n || 0) + 1;
      const serialResult = await tx.execute(sql`SELECT nextval('trip_serial_seq')::int AS n`);
      const serialNumber = Number(serialResult.rows[0]?.n);
      const now = bounds.start;

      const [trip] = await tx.insert(trips).values({
        serialNumber,
        serialDisplay: String(serialNumber).padStart(4, "0"),
        vehicleId: vehicle.id,
        customerId: vehicle.customerId,
        tripNumber,
        vehicleNumberFormatted: vehicle.vehicleNumberFormatted,
        driverName: vehicle.driverName,
        contactDetails: vehicle.contactDetails,
        belongsTo: vehicle.belongsTo,
        paymentType: "CASH",
        amount: "0.00",
        status: "ENTERED",
        createdByUserId: session.user.id,
        entryAt: now,
        startKm,
        endKm,
        fromLocation,
        toLocation,
      }).returning();

      await tx.insert(payments).values({
        tripId: trip.id,
        vehicleId: vehicle.id,
        customerId: vehicle.customerId,
        paymentType: "CASH",
        amount: "0.00",
        paidAmount: "0.00",
        status: "PAID",
        paidAt: now,
        recordedByUserId: session.user.id,
      });
      await tx.update(vehicles).set({
        totalTrips: tripNumber,
        lastVisitAt: now,
        updatedAt: new Date(),
      }).where(eq(vehicles.id, vehicle.id));
      return trip;
    });

    return NextResponse.json({ trip: created }, { status: 201 });
  } catch (error) {
    console.error("Fleet trip entry error:", error);
    const message = error instanceof Error ? error.message : "Unable to save trip";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
