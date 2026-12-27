import { NextRequest, NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { ensureDatabaseReady } from "@/db/bootstrap";
import { requireApiSession, requireOperatorApiSession } from "@/lib/session";
import { createTripTransaction } from "@/lib/queries/trip-service";
import { getISTDayBounds } from "@/lib/ist";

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

    if (dateFilter === "today") {
      const { start, end } = getISTDayBounds();
      conditions.push(sql`t.entry_at >= ${start} AND t.entry_at < ${end}`);
    } else if (/^\d{4}-\d{2}-\d{2}$/.test(dateFilter)) {
      const { start, end } = getISTDayBounds(dateFilter);
      conditions.push(sql`t.entry_at >= ${start} AND t.entry_at < ${end}`);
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
          t.trip_number,
          t.vehicle_number_formatted,
          t.driver_name,
          t.contact_details,
          t.belongs_to,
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
        ORDER BY t.entry_at DESC, t.serial_number DESC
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
      tripNumber: Number(r.trip_number),
      vehicleNumberFormatted: String(r.vehicle_number_formatted),
      driverName: String(r.driver_name),
      contactDetails: String(r.contact_details),
      belongsTo: String(r.belongs_to),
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
  const access = await requireOperatorApiSession();
  if (!access.session) {
    return NextResponse.json(
      { error: access.status === 401 ? "Unauthorized" : "Forbidden" },
      { status: access.status }
    );
  }

  try {
    const body = await req.json();
    const result = await createTripTransaction({
      stateCode: String(body.stateCode || "TN"),
      rtoCode: String(body.rtoCode || ""),
      seriesCode: String(body.seriesCode || ""),
      lastFour: String(body.lastFour || ""),
      driverName: String(body.driverName || ""),
      contactDetails: String(body.contactDetails || ""),
      belongsTo: String(body.belongsTo || ""),
      paymentType: body.paymentType === "CREDIT" ? "CREDIT" : "CASH",
      amount: body.amount ?? 0,
      updateVehicleMaster: body.updateVehicleMaster !== false,
      issueToken:
        body.issueToken === "LOAD" || body.issueToken === "OUT" ? body.issueToken : "NONE",
      idempotencyKey: body.idempotencyKey ? String(body.idempotencyKey) : undefined,
      userId: access.session.user.id,
    });

    return NextResponse.json(result, { status: result.deduplicated ? 200 : 201 });
  } catch (error) {
    console.error("Trips POST error:", error);
    const message = error instanceof Error ? error.message : "Failed to save vehicle entry";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
