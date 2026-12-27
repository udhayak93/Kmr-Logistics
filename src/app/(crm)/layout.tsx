import React, { Suspense } from "react";
import { requireServerSession } from "@/lib/session";
import { AppShell } from "@/components/AppShell";
import { BrandLogo } from "@/components/BrandLogo";
import { normalizeRole } from "@/lib/roles";

async function AuthenticatedShell({ children }: { children: React.ReactNode }) {
  const session = await requireServerSession();
  const user = {
    name: session.user.name,
    email: session.user.email,
    role: normalizeRole((session.user as { role?: string }).role),
  };

  return <AppShell user={user}>{children}</AppShell>;
}

function LoadingScreen() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-[var(--bg-app)] p-6">
      <div className="flex flex-col items-center gap-4">
        <BrandLogo />
        <div className="flex items-center gap-2 text-xs font-medium text-[var(--text-muted)]">
          <span className="h-2 w-2 rounded-full bg-amber-500 animate-pulse" />
          <span>Loading KMR LOGISTICS Fleet &amp; Transport System…</span>
        </div>
      </div>
    </div>
  );
}

export default function CrmLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<LoadingScreen />}>
      <AuthenticatedShell>{children}</AuthenticatedShell>
    </Suspense>
  );
}
