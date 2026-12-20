import React, { Suspense } from "react";
import { requireServerSession } from "@/lib/session";
import { SettingsClient } from "@/components/SettingsClient";

async function SettingsLoader() {
  const session = await requireServerSession();
  const role = (session.user as { role?: string }).role || "operator";
  return <SettingsClient currentUserRole={role} />;
}

export default function SettingsPage() {
  return (
    <Suspense fallback={<div className="text-xs text-[var(--text-muted)]">Loading settings…</div>}>
      <SettingsLoader />
    </Suspense>
  );
}
