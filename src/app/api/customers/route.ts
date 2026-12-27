import { NextRequest, NextResponse } from "next/server";
import { sql, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { ensureDatabaseReady } from "@/db/bootstrap";
import { customers } from "@/db/schema";
import { requireApiSession, requireOperatorApiSession } from "@/lib/session";
import { normalizeName } from "@/lib/vehicle";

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
    const page = Math.max(1, parseInt(params.get("page") || "1", 10));
    const pageSize = Math.min(100, Math.max(5, parseInt(params.get("pageSize") || "20", 10)));
    const offset = (page - 1) * pageSize;

    const whereSql = q
      ? sql`(c.name ILIKE ${`%${q}%`} OR COALESCE(c.contact_phone, '') ILIKE ${`%${q}%`})`
      : sql`TRUE`;

    const [countRes, rowsRes] = await Promise.all([
      db.execute(sql`SELECT COUNT(*)::int AS total FROM customers c WHERE ${whereSql}`),
      db.execute(sql`
        SELECT
          c.id,
          c.name,
          c.contact_phone,
          c.company_type,
          c.address,
          c.notes,
          c.created_at,
          COALESCE(v.vehicle_count, 0)::int AS vehicle_count,
          COALESCE(tr.trip_count, 0)::int AS trip_count,
          COALESCE(p.cash_paid, 0)::float8 AS total_cash_paid,
          COALESCE(p.credit_pending, 0)::float8 AS total_credit_pending
        FROM customers c
        LEFT JOIN (
          SELECT customer_id, COUNT(*)::int AS vehicle_count
          FROM vehicles
          GROUP BY customer_id
        ) v ON v.customer_id = c.id
        LEFT JOIN (
          SELECT customer_id, COUNT(*)::int AS trip_count
          FROM trips
          GROUP BY customer_id
        ) tr ON tr.customer_id = c.id
        LEFT JOIN (
          SELECT
            customer_id,
            SUM(CASE WHEN payment_type = 'CASH' THEN paid_amount ELSE 0 END) AS cash_paid,
            SUM(CASE WHEN payment_type = 'CREDIT' AND status != 'PAID' THEN (amount - paid_amount) ELSE 0 END) AS credit_pending
          FROM payments
          GROUP BY customer_id
        ) p ON p.customer_id = c.id
        WHERE ${whereSql}
        ORDER BY COALESCE(tr.trip_count, 0) DESC, c.name ASC
        LIMIT ${pageSize} OFFSET ${offset}
      `),
    ]);

    const total = Number(countRes.rows[0]?.total ?? 0);

    return NextResponse.json({
      items: rowsRes.rows.map((r) => ({
        id: String(r.id),
        name: String(r.name),
        contactPhone: r.contact_phone ? String(r.contact_phone) : "",
        companyType: String(r.company_type || "COMPANY"),
        address: r.address ? String(r.address) : "",
        notes: r.notes ? String(r.notes) : "",
        createdAt: new Date(String(r.created_at)).toISOString(),
        vehicleCount: Number(r.vehicle_count ?? 0),
        tripCount: Number(r.trip_count ?? 0),
        totalCashPaid: Number(r.total_cash_paid ?? 0),
        totalCreditPending: Number(r.total_credit_pending ?? 0),
      })),
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      },
    });
  } catch (error) {
    console.error("Customers GET error:", error);
    return NextResponse.json({ error: "Failed to load customers" }, { status: 500 });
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
    await ensureDatabaseReady();
    const db = getDb();
    const body = await req.json();

    const name = String(body.name || "").trim();
    if (!name) {
      return NextResponse.json({ error: "Customer / Owner name is required." }, { status: 400 });
    }

    const normalized = normalizeName(name);
    const existing = await db
      .select()
      .from(customers)
      .where(eq(customers.normalizedName, normalized))
      .limit(1);

    if (existing.length > 0) {
      return NextResponse.json(
        { error: `Customer "${name}" already exists.`, customer: existing[0] },
        { status: 409 }
      );
    }

    const [created] = await db
      .insert(customers)
      .values({
        name,
        normalizedName: normalized,
        contactPhone: body.contactPhone ? String(body.contactPhone).trim() : null,
        companyType: body.companyType === "OWNER" ? "OWNER" : "COMPANY",
        address: body.address ? String(body.address).trim() : null,
        notes: body.notes ? String(body.notes).trim() : null,
      })
      .returning();

    return NextResponse.json({ customer: created }, { status: 201 });
  } catch (error) {
    console.error("Customers POST error:", error);
    return NextResponse.json({ error: "Failed to create customer" }, { status: 500 });
  }
}
