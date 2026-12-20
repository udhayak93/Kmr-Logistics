"use client";

import React, { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import gsap from "gsap";
import {
  ShieldCheck,
  ArrowRight,
  Lock,
  Mail,
  User,
  AlertCircle,
  Loader2,
  MapPin,
} from "lucide-react";
import { BrandLogo } from "./BrandLogo";
import { authClient } from "@/lib/auth-client";
import { prefersReducedMotion } from "@/lib/gsap-utils";

export function LoginClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next") || "/";

  const rootRef = useRef<HTMLDivElement | null>(null);
  const [needsSetup, setNeedsSetup] = useState<boolean | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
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
        { opacity: 0, y: 14 },
        { opacity: 1, y: 0, duration: 0.4, stagger: 0.07, ease: "power2.out", clearProps: "transform" }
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
      className="min-h-screen grid lg:grid-cols-12 bg-slate-950 text-slate-100 relative overflow-hidden"
    >
      {/* Subtle architectural backdrop */}
      <div
        className="absolute inset-0 opacity-25 bg-cover bg-center pointer-events-none"
        style={{ backgroundImage: "url('/images/brand-backdrop.webp')" }}
      />

      {/* Left Showcase Panel */}
      <div className="relative z-10 hidden lg:flex lg:col-span-7 flex-col justify-between p-10 xl:p-14 border-r border-slate-800/80">
        <div data-login-reveal>
          <BrandLogo lightText />
        </div>

        <div data-login-reveal className="my-auto space-y-6 max-w-2xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/30 bg-amber-400/10 px-3.5 py-1 text-xs font-medium text-amber-300">
            <MapPin className="h-3.5 w-3.5" />
            <span>Uthukottai Operations Command</span>
          </div>

          <h1 className="text-3xl xl:text-4xl font-bold tracking-tight text-white leading-tight">
            Enterprise Fleet Dispatch, Gate Tokens &amp; Billing Control
          </h1>

          <p className="text-sm xl:text-base text-slate-300 leading-relaxed max-w-xl">
            Unified operations platform for KMR LOGISTICS — instant vehicle identification,
            automatic trip numbering, independent Load &amp; OUT gate passes, and real-time
            CASH/CREDIT settlement tracking.
          </p>

          <div className="relative rounded-xl overflow-hidden border border-slate-700/80 shadow-2xl aspect-[16/10] bg-slate-900">
            <Image
              src="/images/login-hero.webp"
              alt="KMR LOGISTICS Uthukottai Fleet Yard"
              fill
              priority
              sizes="(max-width: 1024px) 100vw, 55vw"
              className="object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/20 to-transparent" />
            <div className="absolute bottom-4 left-5 right-5 flex items-center justify-between text-xs text-slate-200">
              <span className="font-semibold tracking-wide">
                KMR LOGISTICS • UTHUKOTTAI HUB
              </span>
              <span className="font-mono text-amber-300">IST (UTC+05:30)</span>
            </div>
          </div>
        </div>

        <div data-login-reveal className="flex items-center justify-between text-xs text-slate-400">
          <span>Independent Dedicated Database &amp; Secure Session Access</span>
          <span>© {new Date().getFullYear()} KMR LOGISTICS</span>
        </div>
      </div>

      {/* Right Login Card */}
      <div className="relative z-10 lg:col-span-5 flex items-center justify-center p-6 sm:p-10 bg-slate-950/80 backdrop-blur-md">
        <div data-login-reveal className="w-full max-w-md space-y-6">
          <div className="lg:hidden mb-4">
            <BrandLogo lightText />
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-7 sm:p-8 shadow-2xl">
            <div className="flex items-center gap-2.5 text-sky-400 text-xs font-semibold uppercase tracking-wider mb-2">
              <ShieldCheck className="h-4 w-4" />
              <span>{needsSetup ? "Initial System Setup" : "Authorized Staff Sign In"}</span>
            </div>

            <h2 className="text-xl font-bold text-white">
              {needsSetup ? "Create Administrator Account" : "Sign in to KMR CRM"}
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              {needsSetup
                ? "Configure the primary administrator account for KMR LOGISTICS, Uthukottai."
                : "Enter your operator or administrator credentials to access operations."}
            </p>

            {error && (
              <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-400" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              {needsSetup && (
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Full Name
                  </label>
                  <div className="relative">
                    <User className="h-4 w-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g., KMR Administrator"
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 pl-9 pr-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="h-4 w-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@kmrlogistics.in"
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 pl-9 pr-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <Lock className="h-4 w-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    minLength={8}
                    autoComplete={needsSetup ? "new-password" : "current-password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••••••"
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 pl-9 pr-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting || needsSetup === null}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-sky-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-sky-400 transition-colors disabled:opacity-50"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>{needsSetup ? "Initializing..." : "Signing in..."}</span>
                  </>
                ) : (
                  <>
                    <span>{needsSetup ? "Initialize Admin & Continue" : "Sign In"}</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
