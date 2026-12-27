import { NextRequest, NextResponse } from "next/server";
import { asc, eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { ensureDatabaseReady } from "@/db/bootstrap";
import { registrationStates } from "@/db/schema";
import { requireAdminApiSession } from "@/lib/session";

export async function GET() {
  const guard = await requireAdminApiSession();
  if (!guard.session) {
    return NextResponse.json(
      { error: guard.status === 401 ? "Unauthorized" : "Forbidden: Admin access required" },
      { status: guard.status }
    );
  }

  try {
    await ensureDatabaseReady();
    const db = getDb();
    const states = await db
      .select()
      .from(registrationStates)
      .orderBy(asc(registrationStates.sortOrder), asc(registrationStates.code));
    return NextResponse.json({ states });
  } catch (error) {
    console.error("Admin states GET error:", error);
    return NextResponse.json({ error: "Failed to load states" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const guard = await requireAdminApiSession();
  if (!guard.session) {
    return NextResponse.json(
      { error: guard.status === 401 ? "Unauthorized" : "Forbidden: Admin access required" },
      { status: guard.status }
    );
  }

  try {
    await ensureDatabaseReady();
    const db = getDb();
    const body = await req.json();

    const code = String(body.code || "")
      .toUpperCase()
      .replace(/[^A-Z]/g, "")
      .slice(0, 3);
    const name = String(body.name || "").trim();
    const isActive = body.isActive !== false;

    if (code.length < 2) {
      return NextResponse.json(
        { error: "State code must be 2–3 uppercase letters (e.g., KA, KL)." },
        { status: 400 }
      );
    }
    if (!name) {
      return NextResponse.json({ error: "State name is required." }, { status: 400 });
    }

    const existing = await db
      .select({ id: registrationStates.id })
      .from(registrationStates)
      .where(eq(registrationStates.code, code))
      .limit(1);

    if (existing.length > 0) {
      return NextResponse.json(
        { error: `State code "${code}" already exists.` },
        { status: 409 }
      );
    }

    const maxOrderRes = await db.execute(
      sql`SELECT COALESCE(MAX(sort_order), 0)::int AS max_order FROM registration_states`
    );
    const nextOrder =
      body.sortOrder !== undefined && Number.isFinite(Number(body.sortOrder))
        ? Number(body.sortOrder)
        : Number(maxOrderRes.rows[0]?.max_order ?? 0) + 1;

    const [created] = await db
      .insert(registrationStates)
      .values({
        code,
        name,
        isActive,
        sortOrder: nextOrder,
      })
      .returning();

    return NextResponse.json({ state: created }, { status: 201 });
  } catch (error) {
    console.error("Admin states POST error:", error);
    return NextResponse.json({ error: "Failed to add state" }, { status: 500 });
  }
}
