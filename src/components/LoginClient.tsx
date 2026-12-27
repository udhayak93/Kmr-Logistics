"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import gsap from "gsap";
import {
  Shield,
  ArrowRight,
  Lock,
  Mail,
  User,
  AlertCircle,
  Loader2,
  Eye,
  EyeOff,
  Sun,
  Moon,
} from "lucide-react";
import { BrandLogo } from "./BrandLogo";
import { authClient } from "@/lib/auth-client";
import { prefersReducedMotion } from "@/lib/gsap-utils";
import { useTheme } from "./ThemeProvider";

export function LoginClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next") || "/";
  const { theme, toggleTheme } = useTheme();

  const rootRef = useRef<HTMLDivElement | null>(null);
  const [needsSetup, setNeedsSetup] = useState<boolean | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberDevice, setRememberDevice] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/setup-status")
      .then((r) => r.json())
      .then((data) => {
        if (active) setNeedsSetup(Boolean(data.needsSetup));
      })
      .catch(() => {
        if (active) setNeedsSetup(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!rootRef.current || prefersReducedMotion()) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        "[data-login-reveal]",
        { opacity: 0, y: 12 },
        {
          opacity: 1,
          y: 0,
          duration: 0.35,
          stagger: 0.06,
          ease: "power2.out",
          clearProps: "transform",
        }
      );
    }, rootRef);
    return () => ctx.revert();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      if (needsSetup) {
        const res = await fetch("/api/auth/setup-status", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name, email, password }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Failed to initialize administrator");
        }
      }

      const signInRes = await authClient.signIn.email({
        email: email.trim().toLowerCase(),
        password,
        rememberMe: rememberDevice,
      });

      if (signInRes.error) {
        throw new Error(signInRes.error.message || "Invalid email or password");
      }

      router.push(nextPath.startsWith("/") ? nextPath : "/");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      ref={rootRef}
      className="min-h-screen flex flex-col justify-between items-center px-4 sm:px-6 py-8 bg-[var(--bg-login)] text-[var(--text-primary)] relative overflow-hidden"
    >
      {/* Subtle architectural backdrop + FleetGate ambient glow */}
      <div
        className="absolute inset-0 opacity-15 dark:opacity-20 bg-cover bg-center pointer-events-none"
        style={{ backgroundImage: "url('/images/brand-backdrop.webp')" }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[550px] h-[400px] rounded-full bg-gradient-to-tr from-[#6555D9]/15 via-[#3478E5]/10 to-[#12A89A]/10 blur-3xl"
      />

      {/* Top Header Bar */}
      <header
        data-login-reveal
        className="relative z-10 w-full max-w-5xl flex items-center justify-between pb-6"
      >
        <BrandLogo
          showBadge
          subtitle="Uthukottai Gate Logistics & Fleet Transit Control"
        />

        <button
          type="button"
          onClick={toggleTheme}
          aria-label="Toggle Light/Dark Theme"
          className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-300/80 dark:border-[#334155] bg-white/80 dark:bg-slate-800/80 text-slate-700 dark:text-amber-300 hover:brightness-110 transition-all shadow-xs"
        >
          {theme === "dark" ? <Sun className="h-4 w-4 text-amber-300" /> : <Moon className="h-4 w-4" />}
        </button>
      </header>

      {/* Centered FleetGate-style Sign-In Card */}
      <div data-login-reveal className="relative z-10 w-full max-w-md my-auto">
        <div className="rounded-3xl border border-slate-200/90 dark:border-[#24324D] bg-white/95 dark:bg-[#131C31]/95 backdrop-blur-xl shadow-2xl overflow-hidden">
          {/* 4px Top Prism Bar */}
          <div className="h-1 w-full fg-prism-bar" />

          <div className="p-6 sm:p-8 space-y-6">
            <div className="flex flex-col items-center text-center space-y-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#6555D9]/15 border border-[#6555D9]/30 text-[#6555D9] dark:text-[#A599FF]">
                <Lock className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-xl sm:text-2xl font-black tracking-tight text-[var(--text-primary)]">
                  {needsSetup ? "Initialize Admin" : "KMR Logistics Sign In"}
                </h1>
                <p className="text-xs text-[var(--text-muted)] mt-1.5 leading-relaxed max-w-xs mx-auto">
                  {needsSetup
                    ? "Create the primary administrator account for KMR LOGISTICS, Uthukottai."
                    : "Role-based access for Gate Operators, Billing Staff & Administrators."}
                </p>
              </div>
            </div>

            {error && (
              <div className="flex items-start gap-2.5 rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-600 dark:text-red-200">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-500 dark:text-red-400" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {needsSetup && (
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5">
                    Full Name
                  </label>
                  <div className="relative">
                    <User className="h-4 w-4 text-[#6555D9] dark:text-[#7AB0FF] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="KMR Administrator"
                      className="w-full rounded-xl border border-slate-300 dark:border-[#24324D] bg-slate-50/70 dark:bg-[#1B2640] pl-10 pr-4 py-2.5 text-xs font-medium text-[var(--text-primary)] placeholder-slate-400 dark:placeholder-slate-500 focus:border-[#6555D9] focus:outline-none focus:ring-2 focus:ring-[#6555D9]/40"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5">
                  Account ID / Registered Email
                </label>
                <div className="relative">
                  <Mail className="h-4 w-4 text-[#6555D9] dark:text-[#7AB0FF] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="user@kmr.com"
                    className="w-full rounded-xl border border-slate-300 dark:border-[#24324D] bg-slate-50/70 dark:bg-[#1B2640] pl-10 pr-4 py-2.5 text-xs font-medium text-[var(--text-primary)] placeholder-slate-400 dark:placeholder-slate-500 focus:border-[#6555D9] focus:outline-none focus:ring-2 focus:ring-[#6555D9]/40"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    Password
                  </label>
                  <span className="text-[11px] font-semibold text-[#6555D9] dark:text-[#A599FF]">
                    Uthukottai Hub
                  </span>
                </div>
                <div className="relative">
                  <Lock className="h-4 w-4 text-[#6555D9] dark:text-[#7AB0FF] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={needsSetup ? 8 : 6}
                    autoComplete={needsSetup ? "new-password" : "current-password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••••••"
                    className="w-full rounded-xl border border-slate-300 dark:border-[#24324D] bg-slate-50/70 dark:bg-[#1B2640] pl-10 pr-10 py-2.5 text-xs font-medium text-[var(--text-primary)] placeholder-slate-400 dark:placeholder-slate-500 focus:border-[#6555D9] focus:outline-none focus:ring-2 focus:ring-[#6555D9]/40"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[var(--text-primary)] transition-colors"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between pt-0.5 text-[11px]">
                <label className="flex items-center gap-2 text-[var(--text-muted)] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={rememberDevice}
                    onChange={(e) => setRememberDevice(e.target.checked)}
                    className="h-4 w-4 rounded accent-[#6555D9]"
                  />
                  <span>Remember this device</span>
                </label>
                <span className="font-semibold text-[#0E8378] dark:text-[#4AE0D2]">
                  Encrypted Session
                </span>
              </div>

              <button
                type="submit"
                disabled={submitting || needsSetup === null}
                className="w-full fg-btn-primary inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-xs font-black uppercase tracking-wider disabled:opacity-50"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>{needsSetup ? "Initializing..." : "Signing In..."}</span>
                  </>
                ) : (
                  <>
                    <span>{needsSetup ? "Initialize Admin & Enter" : "Sign In to KMR System"}</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </form>
          </div>
        </div>

        {/* Below-card security notice */}
        <div className="mt-4 flex items-center justify-center gap-2 text-center text-[11px] text-[var(--text-muted)] px-3">
          <Shield className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
          <span>
            Strict Role-Based Security: Staff accounts are provisioned exclusively by Administrators.
          </span>
        </div>
      </div>

      {/* Footer */}
      <footer
        data-login-reveal
        className="relative z-10 w-full max-w-5xl pt-6 text-center text-[11px] text-slate-500"
      >
        KMR LOGISTICS Enterprise • Uthukottai Gate Logistics &amp; Fleet Control • Independent CRM
      </footer>
    </div>
  );
}
