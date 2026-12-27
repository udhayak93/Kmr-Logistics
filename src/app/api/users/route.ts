import { NextRequest, NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { user } from "@/db/schema";
import { auth } from "@/lib/auth";
import { requireAdminApiSession } from "@/lib/session";
import { normalizeRole } from "@/lib/roles";

export async function GET() {
  const guard = await requireAdminApiSession();
  if (!guard.session) {
    return NextResponse.json(
      { error: guard.status === 401 ? "Unauthorized" : "Forbidden: Admin access required" },
      { status: guard.status }
    );
  }

  try {
    const db = getDb();
    const users = await db
      .select({
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        isActive: user.isActive,
        createdAt: user.createdAt,
      })
      .from(user)
      .orderBy(desc(user.createdAt));

    return NextResponse.json({
      users: users.map((u) => ({
        ...u,
        role: normalizeRole(u.role),
      })),
    });
  } catch (error) {
    console.error("Users GET error:", error);
    return NextResponse.json({ error: "Failed to load staff accounts" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const guard = await requireAdminApiSession();
  if (!guard.session) {
    return NextResponse.json(
      { error: guard.status === 401 ? "Unauthorized" : "Forbidden: Only administrators can create staff accounts." },
      { status: guard.status }
    );
  }

  try {
    const body = await req.json();
    const name = String(body.name || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const rawRole = String(body.role || "staff").toLowerCase();
    const role =
      rawRole === "admin" ? "admin" : rawRole === "viewer" ? "viewer" : "staff";

    if (!name || !email || password.length < 6) {
      return NextResponse.json(
        { error: "Name, valid email, and password (min 6 chars) are required." },
        { status: 400 }
      );
    }

    const db = getDb();
    const existing = await db
      .select({ id: user.id })
      .from(user)
      .where(eq(user.email, email))
      .limit(1);

    if (existing.length > 0) {
      return NextResponse.json({ error: "Email already registered." }, { status: 409 });
    }

    const signUpRes = await auth.api.signUpEmail({
      body: { name, email, password },
    });

    if (!signUpRes?.user?.id) {
      return NextResponse.json({ error: "Failed to create staff user." }, { status: 400 });
    }

    await db
      .update(user)
      .set({ role, emailVerified: true, isActive: true })
      .where(eq(user.id, signUpRes.user.id));

    return NextResponse.json(
      {
        user: {
          id: signUpRes.user.id,
          name,
          email,
          role,
          isActive: true,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Users POST error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to create staff account" },
      { status: 500 }
    );
  }
}
