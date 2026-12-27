import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "./auth";

export async function getServerSession() {
  return getAuth().api.getSession({
    headers: await headers(),
  });
}

export async function requireServerSession() {
  const session = await getServerSession();
  if (!session) {
    redirect("/login");
  }
  return session;
}

export async function requireApiSession() {
  const session = await getServerSession();
  if (!session) {
    return null;
  }
  return session;
}

export async function requireAdminApiSession() {
  const session = await getServerSession();
  if (!session) {
    return { status: 401 as const, session: null };
  }
  const role = (session.user as { role?: string }).role || "operator";
  if (role !== "admin") {
    return { status: 403 as const, session: null };
  }
  return { status: 200 as const, session };
}
