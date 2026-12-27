import React, { Suspense } from "react";
import { requireServerSession } from "@/lib/session";
import { isAdminRole } from "@/lib/roles";
import { OwnersClient } from "@/components/OwnersClient";

async function OwnersLoader() {
  const session = await requireServerSession();
  const role = (session.user as { role?: string }).role;
  return <OwnersClient isAdmin={isAdminRole(role)} />;
}

export default function OwnersPage() {
  return (
    <Suspense fallback={<div className="text-xs text-[var(--text-muted)]">Loading Owner Master…</div>}>
      <OwnersLoader />
    </Suspense>
  );
}
