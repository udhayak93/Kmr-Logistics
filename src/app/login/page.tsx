import React, { Suspense } from "react";
import { redirect } from "next/navigation";
import { getServerSession } from "@/lib/session";
import { LoginClient } from "@/components/LoginClient";

async function LoginGate() {
  const session = await getServerSession();
  if (session) {
    redirect("/");
  }
  return <LoginClient />;
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-950 flex items-center justify-center text-xs text-slate-400">
          Loading KMR LOGISTICS Sign In…
        </div>
      }
    >
      <LoginGate />
    </Suspense>
  );
}
