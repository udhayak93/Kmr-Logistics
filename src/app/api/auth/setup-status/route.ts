import { NextRequest, NextResponse } from "next/server";
import type { PoolClient } from "pg";
import { eq, sql } from "drizzle-orm";
import { getDb, getPool } from "@/db";
import { user } from "@/db/schema";
import { auth } from "@/lib/auth";
import { ensureDatabaseReady } from "@/db/bootstrap";

const FIRST_ADMIN_LOCK_ID = 724193821;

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
  let lockClient: PoolClient | null = null;
  let lockAcquired = false;

  try {
    await ensureDatabaseReady();

    const body = await req.json();
    const name = String(body.name || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");

    if (!name || !email || password.length < 12) {
      return NextResponse.json(
        { error: "Name, valid email, and password (min 12 chars) are required." },
        { status: 400 }
      );
    }

    // A session-level advisory lock serializes first-admin attempts across
    // server instances while Better Auth performs its own database writes.
    lockClient = await getPool().connect();
    await lockClient.query("SELECT pg_advisory_lock($1::bigint)", [FIRST_ADMIN_LOCK_ID]);
    lockAcquired = true;

    const countResult = await lockClient.query('SELECT COUNT(*)::int AS count FROM "user"');
    const count = Number(countResult.rows[0]?.count ?? 0);
    if (count > 0) {
      return NextResponse.json(
        { error: "System already initialized. Sign in with an existing account." },
        { status: 403 }
      );
    }

    const signUpRes = await auth.api.signUpEmail({
      body: { name, email, password },
    });

    if (!signUpRes?.user?.id) {
      return NextResponse.json({ error: "Failed to create admin user." }, { status: 400 });
    }

    const db = getDb();
    await db
      .update(user)
      .set({ role: "admin", emailVerified: true })
      .where(eq(user.id, signUpRes.user.id));

    return NextResponse.json({ ok: true, user: { ...signUpRes.user, role: "admin" } });
  } catch (error) {
    console.error("Setup admin error:", error);
    return NextResponse.json(
      { error: "Failed to initialize admin" },
      { status: 500 }
    );
  } finally {
    if (lockClient) {
      if (lockAcquired) {
        try {
          await lockClient.query("SELECT pg_advisory_unlock($1::bigint)", [FIRST_ADMIN_LOCK_ID]);
        } catch (unlockError) {
          console.error("First-admin lock release error:", unlockError);
        }
      }
      lockClient.release();
    }
  }
}
