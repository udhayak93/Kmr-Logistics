import { NextRequest, NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { ensureDatabaseReady } from "@/db/bootstrap";
import { requireApiSession } from "@/lib/session";
import { getISTPeriodBounds } from "@/lib/ist";

export async function GET(req: NextRequest) {
  const session = await requireApiSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    await ensureDatabaseReady();
    const db = getDb();
    const params = req.nextUrl.searchParams;
    const periodParam = params.get("period") || "daily";
    const period =
      periodParam === "weekly" || periodParam === "monthly" || periodParam === "custom"
        ? periodParam
        : "daily";
    const from = params.get("from") || undefined;
    const to = params.get("to") || undefined;
    const reportType = params.get("reportType") || "trips";
    const paymentType = (params.get("paymentType") || "ALL").toUpperCase();
    const vehicleId = params.get("vehicleId") || "";
    const customerId = params.get("customerId") || "";
    const limit = params.get("export") === "all" ? 500 : 100;

    const { start, end, label } = getISTPeriodBounds(period, from, to);

    // Overall period KPIs
    const payFilter =
      paymentType === "CASH" || paymentType === "CREDIT"
        ? sql`AND t.payment_type = ${paymentType}`
        : sql``;
    const vehFilter = vehicleId ? sql`AND t.vehicle_id = ${vehicleId}` : sql``;
    const custFilter = customerId ? sql`AND t.customer_id = ${customerId}` : sql``;

    const [summaryRes, tokenSummaryRes] = await Promise.all([
      db.execute(sql`
        SELECT
          COUNT(*)::int AS total_trips,
          COUNT(DISTINCT t.vehicle_id)::int AS unique_vehicles,
          COUNT(*) FILTER (WHERE t.payment_type = 'CASH')::int AS cash_trips,
          COUNT(*) FILTER (WHERE t.payment_type = 'CREDIT')::int AS credit_trips,
          COALESCE(SUM(CASE WHEN p.payment_type = 'CASH' THEN p.paid_amount ELSE 0 END), 0)::float8 AS cash_received,
          COALESCE(SUM(CASE WHEN p.payment_type = 'CREDIT' AND p.status != 'PAID' THEN (p.amount - p.paid_amount) ELSE 0 END), 0)::float8 AS credit_pending,
          COALESCE(SUM(p.amount), 0)::float8 AS total_amount
        FROM trips t
        LEFT JOIN payments p ON p.trip_id = t.id
        WHERE t.entry_at >= ${start} AND t.entry_at < ${end}
        ${payFilter} ${vehFilter} ${custFilter}
      `),
      db.execute(sql`
        SELECT
          COUNT(*) FILTER (WHERE tk.token_type = 'LOAD')::int AS load_tokens,
          COUNT(*) FILTER (WHERE tk.token_type = 'OUT')::int AS out_tokens
        FROM tokens tk
        INNER JOIN trips t ON t.id = tk.trip_id
        WHERE tk.created_at >= ${start} AND tk.created_at < ${end}
        ${payFilter} ${vehFilter} ${custFilter}
      `),
    ]);

    let rows: Record<string, unknown>[] = [];

    if (reportType === "load_tokens" || reportType === "out_tokens") {
      const targetType = reportType === "load_tokens" ? "LOAD" : "OUT";
      const res = await db.execute(sql`
        SELECT
          tk.token_number,
          tk.token_type,
          tk.vehicle_number_formatted,
          tk.payment_type,
          tk.print_count,
          tk.created_at,
          t.serial_display AS trip_serial,
          t.trip_number,
          t.driver_name,
          t.belongs_to,
          t.amount::float8 AS amount
        FROM tokens tk
        INNER JOIN trips t ON t.id = tk.trip_id
        WHERE tk.token_type = ${targetType}
          AND tk.created_at >= ${start} AND tk.created_at < ${end}
          ${payFilter} ${vehFilter} ${custFilter}
        ORDER BY tk.created_at DESC
        LIMIT ${limit}
      `);
      rows = res.rows.map((r) => ({
        tokenNumber: String(r.token_number),
        tokenType: String(r.token_type),
        vehicleNumberFormatted: String(r.vehicle_number_formatted),
        paymentType: String(r.payment_type),
        printCount: Number(r.print_count ?? 1),
        createdAt: new Date(String(r.created_at)).toISOString(),
        tripSerial: String(r.trip_serial),
        tripNumber: Number(r.trip_number),
        driverName: String(r.driver_name),
        belongsTo: String(r.belongs_to),
        amount: Number(r.amount ?? 0),
      }));
    } else if (reportType === "vehicle_wise") {
      const res = await db.execute(sql`
        SELECT
          v.id AS vehicle_id,
          v.vehicle_number_formatted,
          v.driver_name,
          v.belongs_to,
          COUNT(t.id)::int AS period_trips,
          v.total_trips AS lifetime_trips,
          COALESCE(SUM(CASE WHEN p.payment_type = 'CASH' THEN p.paid_amount ELSE 0 END), 0)::float8 AS cash_received,
          COALESCE(SUM(CASE WHEN p.payment_type = 'CREDIT' AND p.status != 'PAID' THEN (p.amount - p.paid_amount) ELSE 0 END), 0)::float8 AS credit_pending,
          MAX(t.entry_at) AS last_entry_at
        FROM trips t
        INNER JOIN vehicles v ON v.id = t.vehicle_id
        LEFT JOIN payments p ON p.trip_id = t.id
        WHERE t.entry_at >= ${start} AND t.entry_at < ${end}
        ${payFilter} ${vehFilter} ${custFilter}
        GROUP BY v.id, v.vehicle_number_formatted, v.driver_name, v.belongs_to, v.total_trips
        ORDER BY period_trips DESC, v.vehicle_number_formatted ASC
        LIMIT ${limit}
      `);
      rows = res.rows.map((r) => ({
        vehicleId: String(r.vehicle_id),
        vehicleNumberFormatted: String(r.vehicle_number_formatted),
        driverName: String(r.driver_name),
        belongsTo: String(r.belongs_to),
        periodTrips: Number(r.period_trips ?? 0),
        lifetimeTrips: Number(r.lifetime_trips ?? 0),
        cashReceived: Number(r.cash_received ?? 0),
        creditPending: Number(r.credit_pending ?? 0),
        lastEntryAt: new Date(String(r.last_entry_at)).toISOString(),
      }));
    } else if (reportType === "customer_wise") {
      const res = await db.execute(sql`
        SELECT
          COALESCE(c.id::text, t.belongs_to) AS customer_key,
          COALESCE(c.name, t.belongs_to) AS customer_name,
          COUNT(DISTINCT t.vehicle_id)::int AS vehicles_count,
          COUNT(t.id)::int AS trip_count,
          COUNT(*) FILTER (WHERE t.payment_type = 'CASH')::int AS cash_trips,
          COUNT(*) FILTER (WHERE t.payment_type = 'CREDIT')::int AS credit_trips,
          COALESCE(SUM(CASE WHEN p.payment_type = 'CASH' THEN p.paid_amount ELSE 0 END), 0)::float8 AS cash_received,
          COALESCE(SUM(CASE WHEN p.payment_type = 'CREDIT' AND p.status != 'PAID' THEN (p.amount - p.paid_amount) ELSE 0 END), 0)::float8 AS credit_pending
        FROM trips t
        LEFT JOIN customers c ON c.id = t.customer_id
        LEFT JOIN payments p ON p.trip_id = t.id
        WHERE t.entry_at >= ${start} AND t.entry_at < ${end}
        ${payFilter} ${vehFilter} ${custFilter}
        GROUP BY COALESCE(c.id::text, t.belongs_to), COALESCE(c.name, t.belongs_to)
        ORDER BY trip_count DESC, customer_name ASC
        LIMIT ${limit}
      `);
      rows = res.rows.map((r) => ({
        customerKey: String(r.customer_key),
        customerName: String(r.customer_name),
        vehiclesCount: Number(r.vehicles_count ?? 0),
        tripCount: Number(r.trip_count ?? 0),
        cashTrips: Number(r.cash_trips ?? 0),
        creditTrips: Number(r.credit_trips ?? 0),
        cashReceived: Number(r.cash_received ?? 0),
        creditPending: Number(r.credit_pending ?? 0),
      }));
    } else {
      // trips or payments report
      const res = await db.execute(sql`
        SELECT
          t.serial_display,
          t.trip_number,
          t.vehicle_number_formatted,
          t.driver_name,
          t.contact_details,
          t.belongs_to,
          t.payment_type,
          t.status,
          t.entry_at,
          COALESCE(p.amount, t.amount)::float8 AS amount,
          COALESCE(p.paid_amount, 0)::float8 AS paid_amount,
          COALESCE(p.status, 'PENDING') AS payment_status,
          lt.token_number AS load_token_number,
          ot.token_number AS out_token_number
        FROM trips t
        LEFT JOIN payments p ON p.trip_id = t.id
        LEFT JOIN tokens lt ON lt.trip_id = t.id AND lt.token_type = 'LOAD'
        LEFT JOIN tokens ot ON ot.trip_id = t.id AND ot.token_type = 'OUT'
        WHERE t.entry_at >= ${start} AND t.entry_at < ${end}
        ${payFilter} ${vehFilter} ${custFilter}
        ORDER BY t.entry_at DESC
        LIMIT ${limit}
      `);
      rows = res.rows.map((r) => ({
        serialDisplay: String(r.serial_display),
        tripNumber: Number(r.trip_number),
        vehicleNumberFormatted: String(r.vehicle_number_formatted),
        driverName: String(r.driver_name),
        contactDetails: String(r.contact_details),
        belongsTo: String(r.belongs_to),
        paymentType: String(r.payment_type),
        status: String(r.status),
        entryAt: new Date(String(r.entry_at)).toISOString(),
        amount: Number(r.amount ?? 0),
        paidAmount: Number(r.paid_amount ?? 0),
        paymentStatus: String(r.payment_status),
        loadTokenNumber: r.load_token_number ? String(r.load_token_number) : null,
        outTokenNumber: r.out_token_number ? String(r.out_token_number) : null,
      }));
    }

    return NextResponse.json({
      periodLabel: label,
      start: start.toISOString(),
      end: end.toISOString(),
      reportType,
      summary: {
        totalTrips: Number(summaryRes.rows[0]?.total_trips ?? 0),
        uniqueVehicles: Number(summaryRes.rows[0]?.unique_vehicles ?? 0),
        cashTrips: Number(summaryRes.rows[0]?.cash_trips ?? 0),
        creditTrips: Number(summaryRes.rows[0]?.credit_trips ?? 0),
        cashReceived: Number(summaryRes.rows[0]?.cash_received ?? 0),
        creditPending: Number(summaryRes.rows[0]?.credit_pending ?? 0),
        totalAmount: Number(summaryRes.rows[0]?.total_amount ?? 0),
        loadTokens: Number(tokenSummaryRes.rows[0]?.load_tokens ?? 0),
        outTokens: Number(tokenSummaryRes.rows[0]?.out_tokens ?? 0),
      },
      rows,
    });
  } catch (error) {
    console.error("Reports GET error:", error);
    return NextResponse.json({ error: "Failed to generate report" }, { status: 500 });
  }
}
