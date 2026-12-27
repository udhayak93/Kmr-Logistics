import React, { Suspense } from "react";
import { requireServerSession } from "@/lib/session";
import { displayRoleLabel } from "@/lib/roles";
import { AccountPasswordClient } from "@/components/AccountPasswordClient";

async function AccountLoader() {
  const session = await requireServerSession();
  const roleLabel = displayRoleLabel((session.user as { role?: string }).role);
  return (
    <AccountPasswordClient
      email={session.user.email}
      name={session.user.name}
      roleLabel={roleLabel}
    />
  );
}

export default function AccountPage() {
  return (
    <Suspense fallback={<div className="text-xs text-[var(--text-muted)]">Loading account…</div>}>
      <AccountLoader />
    </Suspense>
  );
}
