import { NextRequest, NextResponse } from "next/server";
import { eq, desc, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { ensureDatabaseReady } from "@/db/bootstrap";
import { customers, vehicles, trips } from "@/db/schema";
import { requireApiSession } from "@/lib/session";
import { normalizeName } from "@/lib/vehicle";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await requireApiSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    await ensureDatabaseReady();
    const db = getDb();
    const { id } = await context.params;

    const [customer] = await db
      .select()
      .from(customers)
      .where(eq(customers.id, id))
      .limit(1);

    if (!customer) {
      return NextResponse.json({ error: "Customer not found" }, { status: 404 });
    }

    const [customerVehicles, customerTrips, summaryRes] = await Promise.all([
      db
        .select()
        .from(vehicles)
        .where(eq(vehicles.customerId, id))
        .orderBy(desc(vehicles.totalTrips)),
      db
        .select()
        .from(trips)
        .where(eq(trips.customerId, id))
        .orderBy(desc(trips.entryAt))
        .limit(50),
      db.execute(sql`
        SELECT
          COALESCE(SUM(CASE WHEN payment_type = 'CASH' THEN paid_amount ELSE 0 END), 0)::float8 AS cash_paid,
          COALESCE(SUM(CASE WHEN payment_type = 'CREDIT' AND status != 'PAID' THEN (amount - paid_amount) ELSE 0 END), 0)::float8 AS credit_pending,
          COALESCE(SUM(CASE WHEN payment_type = 'CREDIT' AND status = 'PAID' THEN paid_amount ELSE 0 END), 0)::float8 AS credit_settled
        FROM payments
        WHERE customer_id = ${id}
      `),
    ]);

    return NextResponse.json({
      customer,
      summary: {
        vehicleCount: customerVehicles.length,
        cashPaid: Number(summaryRes.rows[0]?.cash_paid ?? 0),
        creditPending: Number(summaryRes.rows[0]?.credit_pending ?? 0),
        creditSettled: Number(summaryRes.rows[0]?.credit_settled ?? 0),
      },
      vehicles: customerVehicles,
      recentTrips: customerTrips.map((t) => ({ ...t, amount: Number(t.amount) })),
    });
  } catch (error) {
    console.error("Customer detail GET error:", error);
    return NextResponse.json({ error: "Failed to load customer details" }, { status: 500 });
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await requireApiSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    await ensureDatabaseReady();
    const db = getDb();
    const { id } = await context.params;
    const body = await req.json();

    const [existing] = await db
      .select()
      .from(customers)
      .where(eq(customers.id, id))
      .limit(1);

    if (!existing) {
      return NextResponse.json({ error: "Customer not found" }, { status: 404 });
    }

    const name = String(body.name ?? existing.name).trim();
    if (!name) {
      return NextResponse.json({ error: "Customer name cannot be empty" }, { status: 400 });
    }
    const normalized = normalizeName(name);

    const [updated] = await db
      .update(customers)
      .set({
        name,
        normalizedName: normalized,
        contactPhone:
          body.contactPhone !== undefined
            ? String(body.contactPhone || "").trim() || null
            : existing.contactPhone,
        companyType:
          body.companyType === "OWNER" || body.companyType === "COMPANY"
            ? body.companyType
            : existing.companyType,
        address:
          body.address !== undefined
            ? String(body.address || "").trim() || null
            : existing.address,
        notes:
          body.notes !== undefined
            ? String(body.notes || "").trim() || null
            : existing.notes,
        updatedAt: new Date(),
      })
      .where(eq(customers.id, id))
      .returning();

    return NextResponse.json({ customer: updated });
  } catch (error) {
    console.error("Customer PATCH error:", error);
    return NextResponse.json({ error: "Failed to update customer" }, { status: 500 });
  }
}
