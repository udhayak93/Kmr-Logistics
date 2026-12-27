import { NextRequest, NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { ensureDatabaseReady } from "@/db/bootstrap";
import { requireApiSession } from "@/lib/session";
import {
  issueTokenForTrip,
  issueCombinedTokensForTrip,
} from "@/lib/queries/trip-service";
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
    const tokenType = (params.get("tokenType") || "ALL").toUpperCase();
    const paymentType = (params.get("paymentType") || "ALL").toUpperCase();
    const dateFilter = params.get("date") || "";
    const q = (params.get("q") || "").trim();
    const page = Math.max(1, parseInt(params.get("page") || "1", 10));
    const pageSize = Math.min(100, Math.max(5, parseInt(params.get("pageSize") || "20", 10)));
    const offset = (page - 1) * pageSize;

    const conditions = [];
    if (tokenType === "LOAD" || tokenType === "OUT") {
      conditions.push(sql`tk.token_type = ${tokenType}`);
    }
    if (paymentType === "CASH" || paymentType === "CREDIT") {
      conditions.push(sql`tk.payment_type = ${paymentType}`);
    }
    if (dateFilter === "today") {
      const { start, end } = getISTDayBounds();
      conditions.push(sql`tk.created_at >= ${start} AND tk.created_at < ${end}`);
    } else if (/^\d{4}-\d{2}-\d{2}$/.test(dateFilter)) {
      const { start, end } = getISTDayBounds(dateFilter);
      conditions.push(sql`tk.created_at >= ${start} AND tk.created_at < ${end}`);
    }
    if (q) {
      const pattern = `%${q}%`;
      const clean = q.toUpperCase().replace(/[^A-Z0-9]/g, "");
      const cleanPattern = `%${clean || q.toUpperCase()}%`;
      conditions.push(
        sql`(
          tk.token_number ILIKE ${pattern}
          OR tk.vehicle_number_formatted ILIKE ${pattern}
          OR REPLACE(tk.vehicle_number_formatted, ' ', '') LIKE ${cleanPattern}
          OR tr.serial_display ILIKE ${pattern}
          OR tr.driver_name ILIKE ${pattern}
          OR tr.belongs_to ILIKE ${pattern}
        )`
      );
    }

    const whereSql = conditions.length > 0 ? sql.join(conditions, sql` AND `) : sql`TRUE`;

    const [countRes, rowsRes] = await Promise.all([
      db.execute(sql`
        SELECT COUNT(*)::int AS total
        FROM tokens tk
        INNER JOIN trips tr ON tr.id = tk.trip_id
        WHERE ${whereSql}
      `),
      db.execute(sql`
        SELECT
          tk.id,
          tk.trip_id,
          tk.vehicle_id,
          tk.token_type,
          tk.serial_number,
          tk.token_number,
          tk.vehicle_number_formatted,
          tk.payment_type,
          tk.print_count,
          tk.last_printed_at,
          tk.created_at,
          tr.serial_display AS trip_serial_display,
          tr.trip_number,
          tr.driver_name,
          tr.belongs_to,
          tr.amount::float8 AS amount
        FROM tokens tk
        INNER JOIN trips tr ON tr.id = tk.trip_id
        WHERE ${whereSql}
        ORDER BY tk.created_at DESC, tk.serial_number DESC
        LIMIT ${pageSize} OFFSET ${offset}
      `),
    ]);

    const total = Number(countRes.rows[0]?.total ?? 0);

    const items = rowsRes.rows.map((r) => ({
      id: String(r.id),
      tripId: String(r.trip_id),
      vehicleId: String(r.vehicle_id),
      tokenType: String(r.token_type) as "LOAD" | "OUT",
      serialNumber: Number(r.serial_number),
      tokenNumber: String(r.token_number),
      vehicleNumberFormatted: String(r.vehicle_number_formatted),
      paymentType: String(r.payment_type) as "CASH" | "CREDIT",
      printCount: Number(r.print_count ?? 1),
      lastPrintedAt: r.last_printed_at ? new Date(String(r.last_printed_at)).toISOString() : null,
      createdAt: new Date(String(r.created_at)).toISOString(),
      tripSerialDisplay: String(r.trip_serial_display),
      tripNumber: Number(r.trip_number),
      driverName: String(r.driver_name),
      belongsTo: String(r.belongs_to),
      amount: Number(r.amount ?? 0),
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
    console.error("Tokens GET error:", error);
    return NextResponse.json({ error: "Failed to load tokens" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const session = await requireApiSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const tripId = String(body.tripId || "").trim();
    const tokenType =
      body.tokenType === "BOTH"
        ? "BOTH"
        : body.tokenType === "OUT"
          ? "OUT"
          : body.tokenType === "LOAD"
            ? "LOAD"
            : null;

    if (!tripId || !tokenType) {
      return NextResponse.json(
        { error: "Valid tripId and tokenType (LOAD, OUT, or BOTH) are required." },
        { status: 400 }
      );
    }

    if (tokenType === "BOTH") {
      const result = await issueCombinedTokensForTrip({
        tripId,
        userId: session.user.id,
      });
      return NextResponse.json(result, { status: result.alreadyExisted ? 200 : 201 });
    }

    const result = await issueTokenForTrip({
      tripId,
      tokenType,
      userId: session.user.id,
    });

    return NextResponse.json(result, { status: result.alreadyExisted ? 200 : 201 });
  } catch (error) {
    console.error("Tokens POST error:", error);
    const message = error instanceof Error ? error.message : "Failed to issue token";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
