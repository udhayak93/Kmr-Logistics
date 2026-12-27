import React, { Suspense } from "react";
import { requireServerSession } from "@/lib/session";
import { normalizeRole } from "@/lib/roles";
import { DashboardClient } from "@/components/DashboardClient";

async function DashboardLoader() {
  const session = await requireServerSession();
  const role = normalizeRole((session.user as { role?: string }).role);
  return <DashboardClient userRole={role} />;
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<div className="text-xs text-[var(--text-muted)]">Loading dashboard…</div>}>
      <DashboardLoader />
    </Suspense>
  );
}
