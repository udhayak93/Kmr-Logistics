import { NextRequest, NextResponse } from "next/server";
import { eq, desc, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { ensureDatabaseReady } from "@/db/bootstrap";
import { customers, vehicles, trips } from "@/db/schema";
import { requireAdminApiSession, requireApiSession } from "@/lib/session";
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
      return NextResponse.json({ error: "Owner / Company not found" }, { status: 404 });
    }

    const [customerVehicles, customerTrips, summaryRes] = await Promise.all([
      db
        .select()
        .from(vehicles)
        .where(eq(vehicles.customerId, id))
        .orderBy(desc(vehicles.totalTrips), vehicles.vehicleNumberFormatted),
      db
        .select()
        .from(trips)
        .where(eq(trips.customerId, id))
        .orderBy(desc(trips.entryAt))
        .limit(100),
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
      owner: customer,
      summary: {
        vehicleCount: customerVehicles.length,
        totalTrips: customerTrips.length,
        cashPaid: Number(summaryRes.rows[0]?.cash_paid ?? 0),
        creditPending: Number(summaryRes.rows[0]?.credit_pending ?? 0),
        creditSettled: Number(summaryRes.rows[0]?.credit_settled ?? 0),
      },
      vehicles: customerVehicles,
      recentTrips: customerTrips.map((t) => ({ ...t, amount: Number(t.amount) })),
    });
  } catch (error) {
    console.error("Owner detail GET error:", error);
    return NextResponse.json({ error: "Failed to load owner details" }, { status: 500 });
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireAdminApiSession();
  if (!guard.session) {
    return NextResponse.json(
      {
        error:
          guard.status === 401
            ? "Unauthorized"
            : "Forbidden: Only Administrators can edit or deactivate Owner records.",
      },
      { status: guard.status }
    );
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
      return NextResponse.json({ error: "Owner / Company not found" }, { status: 404 });
    }

    const name = String(body.name ?? existing.name).trim();
    if (!name) {
      return NextResponse.json({ error: "Owner Company Name cannot be empty" }, { status: 400 });
    }
    const normalized = normalizeName(name);

    if (normalized !== existing.normalizedName) {
      const conflict = await db
        .select({ id: customers.id })
        .from(customers)
        .where(eq(customers.normalizedName, normalized))
        .limit(1);
      if (conflict.length > 0) {
        return NextResponse.json(
          { error: `Another Owner / Company named "${name}" already exists.` },
          { status: 409 }
        );
      }
    }

    const ownerName =
      body.ownerName !== undefined
        ? String(body.ownerName || name).trim()
        : existing.ownerName || name;

    const now = new Date();
    const updated = await db.transaction(async (tx) => {
      const [row] = await tx
        .update(customers)
        .set({
          name,
          ownerName,
          normalizedName: normalized,
          contactPhone:
            body.contactPhone !== undefined
              ? String(body.contactPhone || "").trim() || null
              : existing.contactPhone,
          alternatePhone:
            body.alternatePhone !== undefined
              ? String(body.alternatePhone || "").trim() || null
              : existing.alternatePhone,
          companyType:
            body.companyType === "OWNER" || body.companyType === "COMPANY"
              ? body.companyType
              : existing.companyType,
          gstNumber:
            body.gstNumber !== undefined
              ? String(body.gstNumber || "").trim().toUpperCase() || null
              : existing.gstNumber,
          address:
            body.address !== undefined
              ? String(body.address || "").trim() || null
              : existing.address,
          notes:
            body.notes !== undefined
              ? String(body.notes || "").trim() || null
              : existing.notes,
          isActive:
            body.isActive !== undefined ? Boolean(body.isActive) : existing.isActive,
          updatedAt: now,
        })
        .where(eq(customers.id, id))
        .returning();

      // Keep active vehicles' belongsTo label synchronized without altering historical trips
      if (name !== existing.name) {
        await tx
          .update(vehicles)
          .set({ belongsTo: name, updatedAt: now })
          .where(eq(vehicles.customerId, id));
      }

      return row;
    });

    return NextResponse.json({ customer: updated, owner: updated });
  } catch (error) {
    console.error("Owner PATCH error:", error);
    return NextResponse.json({ error: "Failed to update owner" }, { status: 500 });
  }
}
