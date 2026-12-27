import { NextRequest, NextResponse } from "next/server";
import { sql, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { ensureDatabaseReady } from "@/db/bootstrap";
import { customers } from "@/db/schema";
import { requireAdminApiSession, requireApiSession } from "@/lib/session";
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
    const status = (params.get("status") || "ALL").toUpperCase();
    const activeOnly = params.get("activeOnly") === "true";
    const page = Math.max(1, parseInt(params.get("page") || "1", 10));
    const pageSize = Math.min(200, Math.max(5, parseInt(params.get("pageSize") || "25", 10)));
    const offset = (page - 1) * pageSize;

    const conditions = [];
    if (q) {
      const pattern = `%${q}%`;
      conditions.push(
        sql`(
          c.name ILIKE ${pattern}
          OR COALESCE(c.owner_name, '') ILIKE ${pattern}
          OR COALESCE(c.owner_code, '') ILIKE ${pattern}
          OR COALESCE(c.contact_phone, '') ILIKE ${pattern}
          OR COALESCE(c.alternate_phone, '') ILIKE ${pattern}
          OR COALESCE(c.address, '') ILIKE ${pattern}
        )`
      );
    }

    if (activeOnly || status === "ACTIVE") {
      conditions.push(sql`c.is_active = TRUE`);
    } else if (status === "INACTIVE") {
      conditions.push(sql`c.is_active = FALSE`);
    }

    const whereSql = conditions.length > 0 ? sql.join(conditions, sql` AND `) : sql`TRUE`;

    const [countRes, rowsRes] = await Promise.all([
      db.execute(sql`SELECT COUNT(*)::int AS total FROM customers c WHERE ${whereSql}`),
      db.execute(sql`
        SELECT
          c.id,
          c.owner_code,
          c.name,
          c.owner_name,
          c.contact_phone,
          c.alternate_phone,
          c.company_type,
          c.gst_number,
          c.address,
          c.notes,
          c.is_active,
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
        ORDER BY c.is_active DESC, c.name ASC
        LIMIT ${pageSize} OFFSET ${offset}
      `),
    ]);

    const total = Number(countRes.rows[0]?.total ?? 0);

    return NextResponse.json({
      items: rowsRes.rows.map((r) => ({
        id: String(r.id),
        ownerCode: r.owner_code ? String(r.owner_code) : "",
        name: String(r.name),
        ownerName: r.owner_name ? String(r.owner_name) : String(r.name),
        contactPhone: r.contact_phone ? String(r.contact_phone) : "",
        alternatePhone: r.alternate_phone ? String(r.alternate_phone) : "",
        companyType: String(r.company_type || "COMPANY"),
        gstNumber: r.gst_number ? String(r.gst_number) : "",
        address: r.address ? String(r.address) : "",
        notes: r.notes ? String(r.notes) : "",
        isActive: r.is_active !== false,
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
    console.error("Owners/Customers GET error:", error);
    return NextResponse.json({ error: "Failed to load owners" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const guard = await requireAdminApiSession();
  if (!guard.session) {
    return NextResponse.json(
      {
        error:
          guard.status === 401
            ? "Unauthorized"
            : "Forbidden: Only Administrators can create Owner / Transport Company records.",
      },
      { status: guard.status }
    );
  }

  try {
    await ensureDatabaseReady();
    const db = getDb();
    const body = await req.json();

    const name = String(body.name || "").trim();
    const ownerName = String(body.ownerName || name).trim();
    const contactPhone = String(body.contactPhone || "").trim();

    if (!name) {
      return NextResponse.json(
        { error: "Owner Company Name is required." },
        { status: 400 }
      );
    }
    if (!contactPhone) {
      return NextResponse.json(
        { error: "Mobile Number is required." },
        { status: 400 }
      );
    }

    const normalized = normalizeName(name);
    const existing = await db
      .select()
      .from(customers)
      .where(eq(customers.normalizedName, normalized))
      .limit(1);

    if (existing.length > 0) {
      return NextResponse.json(
        {
          error: `Owner / Company "${name}" already exists (${existing[0].ownerCode || "Registered"}).`,
          customer: existing[0],
        },
        { status: 409 }
      );
    }

    const seqRes = await db.execute(sql`SELECT nextval('owner_code_seq')::int AS seq`);
    const ownerCode = `OWN-${String(Number(seqRes.rows[0].seq)).padStart(4, "0")}`;

    const [created] = await db
      .insert(customers)
      .values({
        ownerCode,
        name,
        ownerName,
        normalizedName: normalized,
        contactPhone,
        alternatePhone: body.alternatePhone ? String(body.alternatePhone).trim() || null : null,
        companyType: body.companyType === "OWNER" ? "OWNER" : "COMPANY",
        gstNumber: body.gstNumber ? String(body.gstNumber).trim().toUpperCase() || null : null,
        address: body.address ? String(body.address).trim() || null : null,
        notes: body.notes ? String(body.notes).trim() || null : null,
        isActive: body.isActive !== false,
      })
      .returning();

    return NextResponse.json({ customer: created, owner: created }, { status: 201 });
  } catch (error) {
    console.error("Owners/Customers POST error:", error);
    return NextResponse.json({ error: "Failed to create Owner record" }, { status: 500 });
  }
}
