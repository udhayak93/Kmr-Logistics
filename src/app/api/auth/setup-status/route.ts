import { NextRequest, NextResponse } from "next/server";
import { eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { user } from "@/db/schema";
import { getAuth } from "@/lib/auth";
import { ensureDatabaseReady } from "@/db/bootstrap";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await ensureDatabaseReady();
    const db = getDb();
    const res = await db.execute(sql`SELECT COUNT(*)::int AS count FROM "user"`);
    const count = Number(res.rows[0]?.count ?? 0);
    return NextResponse.json({ needsSetup: count === 0, userCount: count });
  } catch (error) {
    console.error("Setup status error:", error);
    return NextResponse.json({ error: "Failed to check setup status" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    await ensureDatabaseReady();
    const db = getDb();
    const res = await db.execute(sql`SELECT COUNT(*)::int AS count FROM "user"`);
    const count = Number(res.rows[0]?.count ?? 0);

    if (count > 0) {
      return NextResponse.json(
        { error: "System already initialized. Sign in with an existing account." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const name = String(body.name || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");

    if (!name || !email || password.length < 8) {
      return NextResponse.json(
        { error: "Name, valid email, and password (min 8 chars) are required." },
        { status: 400 }
      );
    }

    const signUpRes = await getAuth().api.signUpEmail({
      body: { name, email, password },
    });

    if (!signUpRes?.user?.id) {
      return NextResponse.json({ error: "Failed to create admin user." }, { status: 400 });
    }

    await db
      .update(user)
      .set({ role: "admin", emailVerified: true })
      .where(eq(user.id, signUpRes.user.id));

    return NextResponse.json({ ok: true, user: { ...signUpRes.user, role: "admin" } });
  } catch (error) {
    console.error("Setup admin error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to initialize admin" },
      { status: 500 }
    );
  }
}
