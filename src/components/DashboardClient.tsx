"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  CarFront,
  Route,
  CalendarPlus,
  Truck,
  LogOut,
  IndianRupee,
  ClockAlert,
  ArrowUpRight,
  RefreshCw,
  PlusCircle,
  Printer,
} from "lucide-react";
import { usePageReveal } from "@/lib/gsap-utils";
import { formatINR, formatISTDateTime } from "@/lib/ist";
import { TokenPrintModal, PrintableTokenData } from "./TokenPrintModal";

interface DashboardData {
  todayIST: string;
  kpis: {
    totalVehicles: number;
    totalTrips: number;
    todayEntries: number;
    todayLoadTokens: number;
    todayOutTokens: number;
    cashCollection: number;
    todayCashCollection: number;
    creditPending: number;
    todayCreditPending: number;
    pendingCreditCount: number;
  };
  recentTrips: Array<{
    id: string;
    serialDisplay: string;
    vehicleId: string;
    vehicleNumberFormatted: string;
    driverName: string;
    belongsTo: string;
    tripNumber: number;
    paymentType: "CASH" | "CREDIT";
    amount: number;
    status: string;
    entryAt: string;
    loadTokenNumber: string | null;
    outTokenNumber: string | null;
  }>;
  weeklySeries: Array<{
    day: string;
    label: string;
    entries: number;
    cashTrips: number;
    creditTrips: number;
  }>;
}

export function DashboardClient() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [printToken, setPrintToken] = useState<PrintableTokenData | null>(null);

  const revealRef = usePageReveal([Boolean(data)]);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/dashboard", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load dashboard metrics");
      const json = await res.json();
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load dashboard");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadDashboard();
    }, 0);
    return () => clearTimeout(t);
  }, [loadDashboard]);

  const kpis = data?.kpis;
  const maxWeekly = Math.max(1, ...(data?.weeklySeries.map((d) => d.entries) ?? [1]));

  const kpiCards = [
    {
      label: "Total Vehicles",
      value: kpis ? kpis.totalVehicles.toLocaleString("en-IN") : "—",
      sub: "Registered fleet master",
      icon: CarFront,
      accent: "text-sky-600 dark:text-sky-400 bg-sky-500/10",
      href: "/vehicles",
    },
    {
      label: "Total Trips",
      value: kpis ? kpis.totalTrips.toLocaleString("en-IN") : "—",
      sub: "Lifetime recorded trips",
      icon: Route,
      accent: "text-indigo-600 dark:text-indigo-400 bg-indigo-500/10",
      href: "/reports",
    },
    {
      label: "Today's Entries",
      value: kpis ? kpis.todayEntries.toLocaleString("en-IN") : "—",
      sub: data?.todayIST ? `IST • ${data.todayIST}` : "Today (IST)",
      icon: CalendarPlus,
      accent: "text-blue-600 dark:text-blue-400 bg-blue-500/10",
      href: "/entry",
    },
    {
      label: "Today's Load Tokens",
      value: kpis ? kpis.todayLoadTokens.toLocaleString("en-IN") : "—",
      sub: "Hitachi loading passes",
      icon: Truck,
      accent: "text-amber-600 dark:text-amber-400 bg-amber-500/10",
      href: "/tokens/load",
    },
    {
      label: "Today's OUT Tokens",
      value: kpis ? kpis.todayOutTokens.toLocaleString("en-IN") : "—",
      sub: "Vehicle exit passes",
      icon: LogOut,
      accent: "text-cyan-600 dark:text-cyan-400 bg-cyan-500/10",
      href: "/tokens/out",
    },
    {
      label: "CASH Collection",
      value: kpis ? formatINR(kpis.cashCollection) : "—",
      sub: kpis ? `Today: ${formatINR(kpis.todayCashCollection)}` : "Total cash received",
      icon: IndianRupee,
      accent: "text-emerald-600 dark:text-emerald-400 bg-emerald-500/10",
      href: "/payments",
    },
    {
      label: "CREDIT Pending",
      value: kpis ? formatINR(kpis.creditPending) : "—",
      sub: kpis ? `${kpis.pendingCreditCount} unpaid trips` : "Outstanding credit",
      icon: ClockAlert,
      accent: "text-rose-600 dark:text-rose-400 bg-rose-500/10",
      href: "/payments?status=PENDING",
    },
  ];

  const handleQuickTokenOpen = async (tripId: string, tokenType: "LOAD" | "OUT") => {
    const res = await fetch("/api/tokens", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tripId, tokenType }),
    });
    const json = await res.json();
    if (res.ok && json.token) {
      setPrintToken({
        id: json.token.id,
        tokenNumber: json.token.tokenNumber,
        tokenType: json.token.tokenType,
        createdAt: json.token.createdAt,
        paymentType: json.token.paymentType,
        vehicleNumberFormatted: json.token.vehicleNumberFormatted,
        printCount: json.token.printCount,
      });
      loadDashboard();
    }
  };

  return (
    <div ref={revealRef} className="space-y-6">
      {/* Page Header */}
      <div
        data-gsap="page-header"
        className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
      >
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            Operations Overview
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">
            Real-time fleet dispatch, token flow, and settlement ledger for KMR LOGISTICS, Uthukottai.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={loadDashboard}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] transition-colors"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
          <Link
            href="/tokens/load"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] transition-colors"
          >
            <Truck className="h-3.5 w-3.5 text-amber-500" />
            <span>Load Token</span>
          </Link>
          <Link
            href="/tokens/out"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] transition-colors"
          >
            <LogOut className="h-3.5 w-3.5 text-cyan-500" />
            <span>OUT Token</span>
          </Link>
          <Link
            href="/entry"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400 transition-colors"
          >
            <PlusCircle className="h-3.5 w-3.5" />
            <span>New Vehicle Entry</span>
          </Link>
        </div>
      </div>

      {error && (
        <div className="corporate-card p-4 border-red-500/40 bg-red-500/5 text-sm text-red-600 dark:text-red-400">
          {error}
        </div>
      )}

      {/* 7 Required KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-3.5">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.label}
              href={card.href}
              data-gsap="kpi-card"
              className="corporate-card p-4 hover:border-slate-400/70 dark:hover:border-slate-600 transition-all duration-150 group flex flex-col justify-between"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] leading-snug">
                  {card.label}
                </span>
                <span className={`p-1.5 rounded-lg shrink-0 ${card.accent}`}>
                  <Icon className="h-4 w-4" />
                </span>
              </div>
              <div className="mt-3">
                <div className="text-xl font-bold tracking-tight text-[var(--text-primary)] tabular-nums">
                  {loading && !data ? (
                    <span className="inline-block h-6 w-16 rounded bg-[var(--bg-surface-muted)] animate-pulse" />
                  ) : (
                    card.value
                  )}
                </div>
                <div className="mt-1 flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                  <span className="truncate">{card.sub}</span>
                  <ArrowUpRight className="h-3 w-3 opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                </div>
              </div>
            </Link>
          );
        })}
      </div>

      {/* Main Content Split: 7-Day Activity + Recent Trips */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* 7-Day Dispatch Bar Visualization */}
        <div data-gsap="fade-up" className="lg:col-span-4 corporate-card p-5 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                7-Day Dispatch Volume
              </h2>
              <p className="text-xs text-[var(--text-muted)]">IST daily trip count (CASH vs CREDIT)</p>
            </div>
            <Link
              href="/reports"
              className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline"
            >
              Full Reports
            </Link>
          </div>

          <div className="flex-1 flex items-end justify-between gap-2 pt-4 min-h-[180px]">
            {(data?.weeklySeries || []).map((day) => {
              const heightPct = Math.round((day.entries / maxWeekly) * 100);
              return (
                <div key={day.day} className="flex-1 flex flex-col items-center gap-2">
                  <span className="text-[11px] font-mono font-semibold text-[var(--text-secondary)] tabular-nums">
                    {day.entries}
                  </span>
                  <div className="w-full max-w-[34px] h-32 rounded-md bg-[var(--bg-surface-muted)] flex items-end overflow-hidden p-0.5">
                    <div
                      className="w-full rounded-sm bg-gradient-to-t from-slate-800 to-sky-500 dark:from-sky-600 dark:to-sky-400 transition-all duration-300"
                      style={{ height: `${Math.max(day.entries > 0 ? 10 : 0, heightPct)}%` }}
                      title={`${day.day}: ${day.entries} trips (${day.cashTrips} CASH, ${day.creditTrips} CREDIT)`}
                    />
                  </div>
                  <span className="text-[11px] font-medium text-[var(--text-muted)]">
                    {day.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Recent Gate Entries & Token Status */}
        <div data-gsap="fade-up" className="lg:col-span-8 corporate-card overflow-hidden flex flex-col">
          <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-subtle)]">
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Recent Vehicle Entries
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Latest trips with single-click Load &amp; OUT token dispatch
              </p>
            </div>
            <Link
              href="/tokens/history"
              className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline"
            >
              Token History →
            </Link>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]/60 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  <th className="py-2.5 px-3">Serial</th>
                  <th className="py-2.5 px-3">Vehicle</th>
                  <th className="py-2.5 px-3">Belongs To / Driver</th>
                  <th className="py-2.5 px-3">Payment</th>
                  <th className="py-2.5 px-3">Tokens</th>
                  <th className="py-2.5 px-3 text-right">Entry (IST)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] text-xs">
                {loading && !data ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-[var(--text-muted)]">
                      Loading recent entries…
                    </td>
                  </tr>
                ) : data && data.recentTrips.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center">
                      <p className="text-sm font-medium text-[var(--text-primary)]">
                        No vehicle entries recorded yet
                      </p>
                      <p className="text-xs text-[var(--text-muted)] mt-1">
                        Create your first vehicle entry to generate sequential serial numbers and tokens.
                      </p>
                      <Link
                        href="/entry"
                        className="mt-3 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-slate-900 text-white dark:bg-sky-500 dark:text-slate-950"
                      >
                        <PlusCircle className="h-3.5 w-3.5" />
                        <span>Create First Entry</span>
                      </Link>
                    </td>
                  </tr>
                ) : (
                  data?.recentTrips.map((trip) => (
                    <tr
                      key={trip.id}
                      className="hover:bg-[var(--bg-surface-muted)]/40 transition-colors"
                    >
                      <td className="py-2.5 px-3 font-mono font-semibold text-[var(--text-primary)] whitespace-nowrap tabular-nums">
                        #{trip.serialDisplay}
                        <span className="ml-1.5 text-[10px] font-sans px-1.5 py-0.5 rounded bg-[var(--bg-surface-muted)] text-[var(--text-muted)]">
                          T{trip.tripNumber}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-mono font-bold text-[var(--text-primary)] whitespace-nowrap">
                        <Link href={`/vehicles?id=${trip.vehicleId}`} className="hover:underline">
                          {trip.vehicleNumberFormatted}
                        </Link>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-medium text-[var(--text-primary)] truncate max-w-[140px]">
                          {trip.belongsTo}
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)] truncate max-w-[140px]">
                          {trip.driverName}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                            trip.paymentType === "CASH"
                              ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                              : "bg-amber-500/10 text-amber-700 dark:text-amber-400"
                          }`}
                        >
                          {trip.paymentType}
                        </span>
                        {trip.amount > 0 && (
                          <span className="ml-1.5 font-mono text-[11px] text-[var(--text-secondary)] tabular-nums">
                            {formatINR(trip.amount)}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleQuickTokenOpen(trip.id, "LOAD")}
                            className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium border transition-colors ${
                              trip.loadTokenNumber
                                ? "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                                : "border-[var(--border-strong)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)]"
                            }`}
                            title={
                              trip.loadTokenNumber
                                ? `Reprint ${trip.loadTokenNumber}`
                                : "Issue Load Token"
                            }
                          >
                            <Printer className="h-3 w-3" />
                            <span>{trip.loadTokenNumber || "Load"}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleQuickTokenOpen(trip.id, "OUT")}
                            className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium border transition-colors ${
                              trip.outTokenNumber
                                ? "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300"
                                : "border-[var(--border-strong)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)]"
                            }`}
                            title={
                              trip.outTokenNumber
                                ? `Reprint ${trip.outTokenNumber}`
                                : "Issue OUT Token"
                            }
                          >
                            <Printer className="h-3 w-3" />
                            <span>{trip.outTokenNumber || "OUT"}</span>
                          </button>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-[11px] text-[var(--text-muted)] whitespace-nowrap tabular-nums">
                        {formatISTDateTime(trip.entryAt)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <TokenPrintModal
        token={printToken}
        isReprint={Boolean(printToken && (printToken.printCount ?? 0) > 1)}
        onClose={() => setPrintToken(null)}
      />
    </div>
  );
}
