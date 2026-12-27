export type AppRole = "admin" | "staff" | "viewer";

export function normalizeRole(role?: string | null): AppRole {
  const lower = (role || "").trim().toLowerCase();
  if (lower === "admin") return "admin";
  if (lower === "viewer") return "viewer";
  // Both 'staff' and legacy 'operator' share staff capabilities
  return "staff";
}

export function isAdminRole(role?: string | null): boolean {
  return normalizeRole(role) === "admin";
}

export function isStaffRole(role?: string | null): boolean {
  return normalizeRole(role) === "staff";
}

export function canAccessFleetWrite(role?: string | null): boolean {
  const norm = normalizeRole(role);
  return norm === "admin" || norm === "staff";
}

export function displayRoleLabel(role?: string | null): string {
  const norm = normalizeRole(role);
  if (norm === "admin") return "ADMIN";
  if (norm === "viewer") return "VIEWER";
  return "STAFF";
}
