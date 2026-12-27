import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "./auth";
import { canAccessFleetWrite, isAdminRole } from "./roles";

export async function getServerSession() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });
  if (!session) return null;
  const userObj = session.user as { isActive?: boolean };
  if (userObj.isActive === false) {
    return null;
  }
  return session;
}

export async function requireServerSession() {
  const session = await getServerSession();
  if (!session) {
    redirect("/login");
  }
  return session;
}

export async function requireApiSession() {
  return getServerSession();
}

export async function requireFleetWriteApiSession() {
  const session = await getServerSession();
  if (!session) {
    return { status: 401 as const, session: null };
  }
  const role = (session.user as { role?: string }).role;
  if (!canAccessFleetWrite(role)) {
    return { status: 403 as const, session: null };
  }
  return { status: 200 as const, session };
}

export async function requireAdminApiSession() {
  const session = await getServerSession();
  if (!session) {
    return { status: 401 as const, session: null };
  }
  const role = (session.user as { role?: string }).role;
  if (!isAdminRole(role)) {
    return { status: 403 as const, session: null };
  }
  return { status: 200 as const, session };
}
