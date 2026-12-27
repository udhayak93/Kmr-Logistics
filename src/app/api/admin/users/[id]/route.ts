import { NextRequest, NextResponse } from "next/server";
import { eq, and } from "drizzle-orm";
import { hashPassword } from "better-auth/crypto";
import { getDb } from "@/db";
import { user, account, session as sessionTable } from "@/db/schema";
import { requireAdminApiSession } from "@/lib/session";
import { normalizeRole } from "@/lib/roles";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireAdminApiSession();
  if (!guard.session) {
    return NextResponse.json(
      { error: guard.status === 401 ? "Unauthorized" : "Forbidden: Admin access required" },
      { status: guard.status }
    );
  }

  try {
    const db = getDb();
    const { id } = await context.params;
    const body = await req.json();

    const [existing] = await db.select().from(user).where(eq(user.id, id)).limit(1);
    if (!existing) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const name = String(body.name ?? existing.name).trim();
    const requestedRole =
      body.role !== undefined ? normalizeRole(String(body.role)) : normalizeRole(existing.role);
    const isActive =
      body.isActive !== undefined ? Boolean(body.isActive) : existing.isActive;

    if (!name) {
      return NextResponse.json({ error: "Name cannot be empty" }, { status: 400 });
    }

    // Prevent removing admin role or deactivating the currently signed-in admin account
    if (id === guard.session.user.id && (requestedRole !== "admin" || !isActive)) {
      return NextResponse.json(
        { error: "You cannot demote or deactivate your own currently signed-in admin account." },
        { status: 400 }
      );
    }

    const now = new Date();
    const [updated] = await db
      .update(user)
      .set({ name, role: requestedRole, isActive, updatedAt: now })
      .where(eq(user.id, id))
      .returning({
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        isActive: user.isActive,
        createdAt: user.createdAt,
      });

    if (!isActive) {
      await db.delete(sessionTable).where(eq(sessionTable.userId, id));
    }

    if (body.newPassword && String(body.newPassword).length >= 6) {
      const hashed = await hashPassword(String(body.newPassword));
      await db
        .update(account)
        .set({ password: hashed, updatedAt: now })
        .where(and(eq(account.userId, id), eq(account.providerId, "credential")));
    } else if (body.newPassword && String(body.newPassword).length > 0) {
      return NextResponse.json(
        { error: "New password must be at least 6 characters." },
        { status: 400 }
      );
    }

    return NextResponse.json({
      user: { ...updated, role: normalizeRole(updated.role) },
    });
  } catch (error) {
    console.error("Admin user PATCH error:", error);
    return NextResponse.json({ error: "Failed to update staff user" }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireAdminApiSession();
  if (!guard.session) {
    return NextResponse.json(
      { error: guard.status === 401 ? "Unauthorized" : "Forbidden: Admin access required" },
      { status: guard.status }
    );
  }

  try {
    const db = getDb();
    const { id } = await context.params;

    if (id === guard.session.user.id) {
      return NextResponse.json(
        { error: "You cannot delete your own currently signed-in admin account." },
        { status: 400 }
      );
    }

    const [deleted] = await db.delete(user).where(eq(user.id, id)).returning();
    if (!deleted) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    return NextResponse.json({ ok: true, deletedId: id });
  } catch (error) {
    console.error("Admin user DELETE error:", error);
    return NextResponse.json({ error: "Failed to delete staff user" }, { status: 500 });
  }
}
