import { NextRequest, NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { ensureDatabaseReady } from "@/db/bootstrap";
import { requireApiSession } from "@/lib/session";

export async function GET(req: NextRequest) {
  const session = await requireApiSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    await ensureDatabaseReady();
    const db = getDb();
    const params = req.nextUrl.searchParams;
    const paymentType = (params.get("paymentType") || "ALL").toUpperCase();
    const status = (params.get("status") || "ALL").toUpperCase();
    const vehicleId = params.get("vehicleId") || "";
    const customerId = params.get("customerId") || "";
    const q = (params.get("q") || "").trim();
    const page = Math.max(1, parseInt(params.get("page") || "1", 10));
    const pageSize = Math.min(100, Math.max(5, parseInt(params.get("pageSize") || "20", 10)));
    const offset = (page - 1) * pageSize;

    const conditions = [];
    if (paymentType === "CASH" || paymentType === "CREDIT") {
      conditions.push(sql`p.payment_type = ${paymentType}`);
    }
    if (status === "PAID" || status === "PENDING" || status === "PARTIAL") {
      conditions.push(sql`p.status = ${status}`);
    }
    if (vehicleId) {
      conditions.push(sql`p.vehicle_id = ${vehicleId}`);
    }
    if (customerId) {
      conditions.push(sql`p.customer_id = ${customerId}`);
    }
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
          OR COALESCE(p.reference_no, '') ILIKE ${pattern}
        )`
      );
    }

    const whereSql = conditions.length > 0 ? sql.join(conditions, sql` AND `) : sql`TRUE`;

    const [summaryRes, countRes, rowsRes, customerBreakdownRes, vehicleBreakdownRes] =
      await Promise.all([
        db.execute(sql`
          SELECT
            COALESCE(SUM(CASE WHEN payment_type = 'CASH' THEN paid_amount ELSE 0 END), 0)::float8 AS total_cash_received,
            COALESCE(SUM(CASE WHEN payment_type = 'CREDIT' AND status = 'PAID' THEN paid_amount ELSE 0 END), 0)::float8 AS total_credit_collected,
            COALESCE(SUM(CASE WHEN payment_type = 'CREDIT' AND status != 'PAID' THEN (amount - paid_amount) ELSE 0 END), 0)::float8 AS total_credit_pending,
            COUNT(*) FILTER (WHERE payment_type = 'CASH')::int AS cash_count,
            COUNT(*) FILTER (WHERE payment_type = 'CREDIT')::int AS credit_count,
            COUNT(*) FILTER (WHERE payment_type = 'CREDIT' AND status != 'PAID')::int AS pending_credit_count
          FROM payments
        `),
        db.execute(sql`
          SELECT COUNT(*)::int AS total
          FROM payments p
          INNER JOIN trips t ON t.id = p.trip_id
          WHERE ${whereSql}
        `),
        db.execute(sql`
          SELECT
            p.id,
            p.trip_id,
            p.vehicle_id,
            p.customer_id,
            p.payment_type,
            p.amount::float8 AS amount,
            p.paid_amount::float8 AS paid_amount,
            p.status,
            p.paid_at,
            p.reference_no,
            p.notes,
            p.created_at,
            t.serial_display,
            t.trip_number,
            t.vehicle_number_formatted,
            t.driver_name,
            t.belongs_to,
            t.entry_at
          FROM payments p
          INNER JOIN trips t ON t.id = p.trip_id
          WHERE ${whereSql}
          ORDER BY p.created_at DESC
          LIMIT ${pageSize} OFFSET ${offset}
        `),
        db.execute(sql`
          SELECT
            c.id AS customer_id,
            c.name AS customer_name,
            COUNT(p.id)::int AS trip_count,
            COALESCE(SUM(CASE WHEN p.payment_type = 'CASH' THEN p.paid_amount ELSE 0 END), 0)::float8 AS cash_paid,
            COALESCE(SUM(CASE WHEN p.payment_type = 'CREDIT' AND p.status != 'PAID' THEN (p.amount - p.paid_amount) ELSE 0 END), 0)::float8 AS credit_pending
          FROM customers c
          INNER JOIN payments p ON p.customer_id = c.id
          GROUP BY c.id, c.name
          ORDER BY credit_pending DESC, cash_paid DESC
          LIMIT 12
        `),
        db.execute(sql`
          SELECT
            v.id AS vehicle_id,
            v.vehicle_number_formatted,
            v.belongs_to,
            COUNT(p.id)::int AS trip_count,
            COALESCE(SUM(CASE WHEN p.payment_type = 'CASH' THEN p.paid_amount ELSE 0 END), 0)::float8 AS cash_paid,
            COALESCE(SUM(CASE WHEN p.payment_type = 'CREDIT' AND p.status != 'PAID' THEN (p.amount - p.paid_amount) ELSE 0 END), 0)::float8 AS credit_pending
          FROM vehicles v
          INNER JOIN payments p ON p.vehicle_id = v.id
          GROUP BY v.id, v.vehicle_number_formatted, v.belongs_to
          ORDER BY credit_pending DESC, cash_paid DESC
          LIMIT 12
        `),
      ]);

    const total = Number(countRes.rows[0]?.total ?? 0);

    return NextResponse.json({
      summary: {
        totalCashReceived: Number(summaryRes.rows[0]?.total_cash_received ?? 0),
        totalCreditCollected: Number(summaryRes.rows[0]?.total_credit_collected ?? 0),
        totalCreditPending: Number(summaryRes.rows[0]?.total_credit_pending ?? 0),
        cashCount: Number(summaryRes.rows[0]?.cash_count ?? 0),
        creditCount: Number(summaryRes.rows[0]?.credit_count ?? 0),
        pendingCreditCount: Number(summaryRes.rows[0]?.pending_credit_count ?? 0),
      },
      items: rowsRes.rows.map((r) => ({
        id: String(r.id),
        tripId: String(r.trip_id),
        vehicleId: String(r.vehicle_id),
        customerId: r.customer_id ? String(r.customer_id) : null,
        paymentType: String(r.payment_type) as "CASH" | "CREDIT",
        amount: Number(r.amount ?? 0),
        paidAmount: Number(r.paid_amount ?? 0),
        pendingAmount: Math.max(0, Number(r.amount ?? 0) - Number(r.paid_amount ?? 0)),
        status: String(r.status) as "PAID" | "PENDING" | "PARTIAL",
        paidAt: r.paid_at ? new Date(String(r.paid_at)).toISOString() : null,
        referenceNo: r.reference_no ? String(r.reference_no) : "",
        notes: r.notes ? String(r.notes) : "",
        createdAt: new Date(String(r.created_at)).toISOString(),
        serialDisplay: String(r.serial_display),
        tripNumber: Number(r.trip_number),
        vehicleNumberFormatted: String(r.vehicle_number_formatted),
        driverName: String(r.driver_name),
        belongsTo: String(r.belongs_to),
        entryAt: new Date(String(r.entry_at)).toISOString(),
      })),
      customerBreakdown: customerBreakdownRes.rows.map((r) => ({
        customerId: String(r.customer_id),
        customerName: String(r.customer_name),
        tripCount: Number(r.trip_count ?? 0),
        cashPaid: Number(r.cash_paid ?? 0),
        creditPending: Number(r.credit_pending ?? 0),
      })),
      vehicleBreakdown: vehicleBreakdownRes.rows.map((r) => ({
        vehicleId: String(r.vehicle_id),
        vehicleNumberFormatted: String(r.vehicle_number_formatted),
        belongsTo: String(r.belongs_to),
        tripCount: Number(r.trip_count ?? 0),
        cashPaid: Number(r.cash_paid ?? 0),
        creditPending: Number(r.credit_pending ?? 0),
      })),
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      },
    });
  } catch (error) {
    console.error("Payments GET error:", error);
    return NextResponse.json({ error: "Failed to load payments" }, { status: 500 });
  }
}
