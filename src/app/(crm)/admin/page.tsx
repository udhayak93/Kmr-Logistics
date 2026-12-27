import React, { Suspense } from "react";
import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { requireServerSession } from "@/lib/session";
import { isAdminRole } from "@/lib/roles";
import { AdminPanelClient } from "@/components/AdminPanelClient";

async function AdminPanelGate() {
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
          Only Administrator accounts have full CRUD access to the KMR LOGISTICS Admin Panel.
        </p>
        <Link
          href="/"
          className="fg-btn-primary inline-flex items-center px-4 py-2 rounded-xl text-xs font-bold"
        >
          Return to Dashboard
        </Link>
      </div>
    );
  }

  return <AdminPanelClient currentUserId={session.user.id} />;
}

export default function AdminPage() {
  return (
    <Suspense
      fallback={<div className="text-xs text-[var(--text-muted)]">Loading Admin Panel…</div>}
    >
      <AdminPanelGate />
    </Suspense>
  );
}
