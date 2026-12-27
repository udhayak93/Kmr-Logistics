import { NextRequest, NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { ensureDatabaseReady } from "@/db/bootstrap";
import { requireApiSession, requireFleetWriteApiSession } from "@/lib/session";
import {
  createTripTransaction,
  VehicleNotRegisteredError,
} from "@/lib/queries/trip-service";
import { getISTDateString } from "@/lib/ist";

export async function GET(req: NextRequest) {
  const session = await requireApiSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    await ensureDatabaseReady();
    const db = getDb();
    const params = req.nextUrl.searchParams;
    const q = (params.get("q") || "").trim();
    const paymentType = (params.get("paymentType") || "").toUpperCase();
    const status = (params.get("status") || "").toUpperCase();
    const missingToken = (params.get("missingToken") || "").toUpperCase();
    const dateFilter = params.get("date") || "";
    const monthFilter = params.get("month") || "";
    const vehicleId = (params.get("vehicleId") || "").trim();
    const customerId = (params.get("customerId") || "").trim();
    const driverId = (params.get("driverId") || "").trim();
    const page = Math.max(1, parseInt(params.get("page") || "1", 10));
    const pageSize = Math.min(100, Math.max(5, parseInt(params.get("pageSize") || "20", 10)));
    const offset = (page - 1) * pageSize;

    const conditions = [];
    if (q) {
      const pattern = `%${q}%`;
      const clean = q.toUpperCase().replace(/[^A-Z0-9]/g, "");
      const cleanPattern = `%${clean || q.toUpperCase()}%`;
      conditions.push(
        sql`(
          t.serial_display ILIKE ${pattern}
          OR t.vehicle_number_formatted ILIKE ${pattern}
          OR REPLACE(t.vehicle_number_formatted, ' ', '') LIKE ${cleanPattern}
          OR t.driver_name ILIKE ${pattern}
          OR t.belongs_to ILIKE ${pattern}
          OR COALESCE(t.owner_name, '') ILIKE ${pattern}
          OR COALESCE(t.starting_location, '') ILIKE ${pattern}
          OR COALESCE(t.destination, '') ILIKE ${pattern}
          OR t.contact_details ILIKE ${pattern}
        )`
      );
    }

    if (paymentType === "CASH" || paymentType === "CREDIT") {
      conditions.push(sql`t.payment_type = ${paymentType}`);
    }

    if (status && status !== "ALL") {
      conditions.push(sql`t.status = ${status}`);
    }

    if (vehicleId) {
      conditions.push(sql`t.vehicle_id = ${vehicleId}`);
    }
    if (customerId) {
      conditions.push(sql`t.customer_id = ${customerId}`);
    }
    if (driverId) {
      conditions.push(sql`t.driver_id = ${driverId}`);
    }

    if (dateFilter === "today") {
      const todayIST = getISTDateString();
      conditions.push(
        sql`COALESCE(t.trip_date, TO_CHAR(t.entry_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD')) = ${todayIST}`
      );
    } else if (/^\d{4}-\d{2}-\d{2}$/.test(dateFilter)) {
      conditions.push(
        sql`COALESCE(t.trip_date, TO_CHAR(t.entry_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD')) = ${dateFilter}`
      );
    } else if (/^\d{4}-\d{2}$/.test(monthFilter)) {
      conditions.push(
        sql`COALESCE(t.trip_date, TO_CHAR(t.entry_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD')) LIKE ${`${monthFilter}-%`}`
      );
    }

    if (missingToken === "LOAD") {
      conditions.push(
        sql`NOT EXISTS (SELECT 1 FROM tokens tk WHERE tk.trip_id = t.id AND tk.token_type = 'LOAD')`
      );
    } else if (missingToken === "OUT") {
      conditions.push(
        sql`NOT EXISTS (SELECT 1 FROM tokens tk WHERE tk.trip_id = t.id AND tk.token_type = 'OUT')`
      );
    }

    const whereSql = conditions.length > 0 ? sql.join(conditions, sql` AND `) : sql`TRUE`;

    const [countRes, rowsRes] = await Promise.all([
      db.execute(sql`SELECT COUNT(*)::int AS total FROM trips t WHERE ${whereSql}`),
      db.execute(sql`
        SELECT
          t.id,
          t.serial_number,
          t.serial_display,
          t.vehicle_id,
          t.customer_id,
          t.driver_id,
          t.trip_number,
          COALESCE(t.trip_date, TO_CHAR(t.entry_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD')) AS trip_date,
          t.vehicle_number_formatted,
          t.vehicle_type,
          t.driver_code_snapshot,
          t.driver_name,
          t.contact_details,
          t.owner_code_snapshot,
          t.belongs_to,
          t.owner_name,
          t.owner_mobile,
          t.starting_location,
          t.destination,
          t.cargo_details,
          t.remarks,
          t.payment_type,
          t.amount::float8 AS amount,
          t.status,
          t.entry_at,
          lt.id AS load_token_id,
          lt.token_number AS load_token_number,
          lt.created_at AS load_token_at,
          ot.id AS out_token_id,
          ot.token_number AS out_token_number,
          ot.created_at AS out_token_at
        FROM trips t
        LEFT JOIN tokens lt ON lt.trip_id = t.id AND lt.token_type = 'LOAD'
        LEFT JOIN tokens ot ON ot.trip_id = t.id AND ot.token_type = 'OUT'
        WHERE ${whereSql}
        ORDER BY COALESCE(t.trip_date, TO_CHAR(t.entry_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD')) DESC, t.entry_at DESC, t.serial_number DESC
        LIMIT ${pageSize} OFFSET ${offset}
      `),
    ]);

    const total = Number(countRes.rows[0]?.total ?? 0);

    const items = rowsRes.rows.map((r) => ({
      id: String(r.id),
      serialNumber: Number(r.serial_number),
      serialDisplay: String(r.serial_display),
      vehicleId: String(r.vehicle_id),
      customerId: r.customer_id ? String(r.customer_id) : null,
      driverId: r.driver_id ? String(r.driver_id) : null,
      tripNumber: Number(r.trip_number),
      tripDate: String(r.trip_date),
      vehicleNumberFormatted: String(r.vehicle_number_formatted),
      vehicleType: r.vehicle_type ? String(r.vehicle_type) : "Lorry",
      driverCodeSnapshot: r.driver_code_snapshot ? String(r.driver_code_snapshot) : "",
      driverName: String(r.driver_name),
      contactDetails: String(r.contact_details),
      ownerCodeSnapshot: r.owner_code_snapshot ? String(r.owner_code_snapshot) : "",
      belongsTo: String(r.belongs_to),
      ownerName: r.owner_name ? String(r.owner_name) : String(r.belongs_to),
      ownerMobile: r.owner_mobile ? String(r.owner_mobile) : "",
      startingLocation: r.starting_location ? String(r.starting_location) : "",
      destination: r.destination ? String(r.destination) : "",
      cargoDetails: r.cargo_details ? String(r.cargo_details) : "",
      remarks: r.remarks ? String(r.remarks) : "",
      paymentType: String(r.payment_type),
      amount: Number(r.amount ?? 0),
      status: String(r.status),
      entryAt: new Date(String(r.entry_at)).toISOString(),
      loadToken: r.load_token_id
        ? {
            id: String(r.load_token_id),
            tokenNumber: String(r.load_token_number),
            tokenType: "LOAD",
            createdAt: new Date(String(r.load_token_at)).toISOString(),
            vehicleNumberFormatted: String(r.vehicle_number_formatted),
            paymentType: String(r.payment_type),
          }
        : null,
      outToken: r.out_token_id
        ? {
            id: String(r.out_token_id),
            tokenNumber: String(r.out_token_number),
            tokenType: "OUT",
            createdAt: new Date(String(r.out_token_at)).toISOString(),
            vehicleNumberFormatted: String(r.vehicle_number_formatted),
            paymentType: String(r.payment_type),
          }
        : null,
    }));

    return NextResponse.json({
      items,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      },
    });
  } catch (error) {
    console.error("Trips GET error:", error);
    return NextResponse.json({ error: "Failed to load trips" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const guard = await requireFleetWriteApiSession();
  if (!guard.session) {
    return NextResponse.json(
      { error: guard.status === 401 ? "Unauthorized" : "Forbidden: Write permission required" },
      { status: guard.status }
    );
  }

  try {
    const body = await req.json();
    const result = await createTripTransaction({
      vehicleId: body.vehicleId ? String(body.vehicleId) : undefined,
      stateCode: body.stateCode ? String(body.stateCode) : undefined,
      rtoCode: body.rtoCode ? String(body.rtoCode) : undefined,
      seriesCode: body.seriesCode ? String(body.seriesCode) : undefined,
      lastFour: body.lastFour ? String(body.lastFour) : undefined,
      driverId: body.driverId ? String(body.driverId) : null,
      tripDate: body.tripDate ? String(body.tripDate) : undefined,
      startingLocation: body.startingLocation ? String(body.startingLocation) : "",
      destination: body.destination ? String(body.destination) : "",
      cargoDetails: body.cargoDetails ? String(body.cargoDetails) : undefined,
      remarks: body.remarks ? String(body.remarks) : undefined,
      paymentType: body.paymentType === "CREDIT" ? "CREDIT" : "CASH",
      amount: body.amount ?? 0,
      issueToken:
        body.issueToken === "BOTH" ||
        body.issueToken === "LOAD" ||
        body.issueToken === "OUT"
          ? body.issueToken
          : "NONE",
      idempotencyKey: body.idempotencyKey ? String(body.idempotencyKey) : undefined,
      userId: guard.session.user.id,
    });

    return NextResponse.json(result, { status: result.deduplicated ? 200 : 201 });
  } catch (error) {
    console.error("Trips POST error:", error);
    if (error instanceof VehicleNotRegisteredError) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    const message = error instanceof Error ? error.message : "Failed to save trip entry";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
