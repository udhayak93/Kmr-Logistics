import React, { Suspense } from "react";
import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { requireServerSession } from "@/lib/session";
import { isAdminRole } from "@/lib/roles";
import { SettingsClient } from "@/components/SettingsClient";

async function SettingsLoader() {
  const session = await requireServerSession();
  const role = (session.user as { role?: string }).role;

  if (!isAdminRole(role)) {
    return (
      <div className="max-w-lg mx-auto my-16 corporate-card p-8 text-center space-y-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-red-500/15 text-red-500">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h1 className="text-lg font-black">Administrator Access Required</h1>
        <p className="text-xs text-[var(--text-muted)]">
          Application Settings are restricted to Administrators. To update your personal password, use Account Security.
        </p>
        <div className="flex items-center justify-center gap-2">
          <Link
            href="/account"
            className="fg-btn-primary inline-flex items-center px-4 py-2 rounded-xl text-xs font-bold"
          >
            Change My Password
          </Link>
          <Link
            href="/"
            className="inline-flex items-center px-4 py-2 rounded-xl text-xs font-semibold border border-[var(--border-strong)]"
          >
            Dashboard
          </Link>
        </div>
      </div>
    );
  }

  return <SettingsClient currentUserRole="admin" />;
}

export default function SettingsPage() {
  return (
    <Suspense fallback={<div className="text-xs text-[var(--text-muted)]">Loading settings…</div>}>
      <SettingsLoader />
    </Suspense>
  );
}
