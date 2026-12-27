"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Building2,
  CarFront,
  Route,
  Activity,
  PauseCircle,
  CalendarRange,
  Truck,
  LogOut,
  IndianRupee,
  ClockAlert,
  RefreshCw,
  PlusCircle,
  Printer,
  FileDown,
  Search,
  FileSpreadsheet,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { usePageReveal } from "@/lib/gsap-utils";
import { formatINR, formatISTDateTime, getISTDateString } from "@/lib/ist";
import { downloadCsv } from "@/lib/csv-export";
import { TokenPrintModal, PrintableTokenData } from "./TokenPrintModal";
import { VehiclePlateBadge } from "./VehiclePlateBadge";

interface FleetVehicleRow {
  vehicleId: string;
  vehicleNumber: string;
  vehicleType: string;
  ownerId: string | null;
  ownerCode: string;
  ownerCompanyName: string;
  ownerName: string;
  driverName: string;
  driverMobile: string;
  dailyTripCount: number;
  monthlyTripCount: number;
  status: "Running" | "Idle";
}

interface FleetDashboardData {
  targetDate: string;
  targetMonth: string;
  kpis: {
    totalOwnerCompanies: number;
    totalRegisteredVehicles: number;
    todayRunningVehicles: number;
    todayIdleVehicles: number;
    todayTotalTrips: number;
    monthlyTotalTrips: number;
    todayLoadTokens: number;
    todayOutTokens: number;
    cashCollection: number;
    creditPending: number;
    pendingCreditCount: number;
  };
  vehicles: FleetVehicleRow[];
  recentTrips: Array<{
    id: string;
    serialDisplay: string;
    vehicleId: string;
    vehicleNumberFormatted: string;
    driverName: string;
    belongsTo: string;
    startingLocation: string | null;
    destination: string | null;
    tripDate: string | null;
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
  }>;
}

export function DashboardClient({ userRole = "staff" }: { userRole?: string }) {
  const isAdmin = userRole === "admin";
  const todayDefault = getISTDateString();

  const [targetDate, setTargetDate] = useState(todayDefault);
  const [targetMonth, setTargetMonth] = useState(todayDefault.slice(0, 7));
  const [ownerQ, setOwnerQ] = useState("");
  const [vehicleQ, setVehicleQ] = useState("");

  const [data, setData] = useState<FleetDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [printToken, setPrintToken] = useState<PrintableTokenData | null>(null);

  const revealRef = usePageReveal([Boolean(data)]);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const sp = new URLSearchParams({
        date: targetDate,
        month: targetMonth,
      });
      if (ownerQ.trim()) sp.set("ownerQ", ownerQ.trim());
      if (vehicleQ.trim()) sp.set("vehicleQ", vehicleQ.trim());

      const res = await fetch(`/api/fleet/dashboard?${sp.toString()}`, {
        cache: "no-store",
      });
      if (!res.ok) throw new Error("Failed to load fleet dashboard metrics");
      const json = await res.json();
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load dashboard");
    } finally {
      setLoading(false);
    }
  }, [targetDate, targetMonth, ownerQ, vehicleQ]);

  useEffect(() => {
    const t = setTimeout(loadDashboard, 160);
    return () => clearTimeout(t);
  }, [loadDashboard]);

  const kpis = data?.kpis;
  const maxWeekly = Math.max(1, ...(data?.weeklySeries.map((d) => d.entries) ?? [1]));

  const fleetCards = [
    {
      label: "Total Owner Companies",
      value: kpis ? kpis.totalOwnerCompanies.toLocaleString("en-IN") : "—",
      sub: "Active registered owners",
      icon: Building2,
      accent: "text-[#6555D9] dark:text-[#A599FF] bg-[#6555D9]/12",
      href: "/owners",
    },
    {
      label: "Total Registered Vehicles",
      value: kpis ? kpis.totalRegisteredVehicles.toLocaleString("en-IN") : "—",
      sub: "Active fleet master",
      icon: CarFront,
      accent: "text-sky-600 dark:text-sky-400 bg-sky-500/10",
      href: "/vehicles",
    },
    {
      label: "Today's Running Vehicles",
      value: kpis ? kpis.todayRunningVehicles.toLocaleString("en-IN") : "—",
      sub: `Operated on ${data?.targetDate || targetDate}`,
      icon: Activity,
      accent: "text-emerald-600 dark:text-emerald-400 bg-emerald-500/10",
      href: "/reports/daily",
    },
    {
      label: "Today's Idle Vehicles",
      value: kpis ? kpis.todayIdleVehicles.toLocaleString("en-IN") : "—",
      sub: "0 trips on selected date",
      icon: PauseCircle,
      accent: "text-amber-600 dark:text-amber-400 bg-amber-500/10",
      href: "/reports/daily",
    },
    {
      label: "Today's Total Trips",
      value: kpis ? kpis.todayTotalTrips.toLocaleString("en-IN") : "—",
      sub: `IST • ${data?.targetDate || targetDate}`,
      icon: Route,
      accent: "text-indigo-600 dark:text-indigo-400 bg-indigo-500/10",
      href: "/trips",
    },
    {
      label: "Monthly Total Trips",
      value: kpis ? kpis.monthlyTotalTrips.toLocaleString("en-IN") : "—",
      sub: `Month ${data?.targetMonth || targetMonth}`,
      icon: CalendarRange,
      accent: "text-cyan-600 dark:text-cyan-400 bg-cyan-500/10",
      href: "/reports/monthly",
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
      void loadDashboard();
    }
  };

  const handleExportFleetCsv = () => {
    if (!data) return;
    downloadCsv(
      `kmr-fleet-status-${data.targetDate}`,
      [
        "Vehicle Number",
        "Vehicle Type",
        "Owner Company Name",
        "Owner Name",
        "Assigned Driver",
        "Driver Mobile",
        `Daily Trips (${data.targetDate})`,
        `Monthly Trips (${data.targetMonth})`,
        "Status",
      ],
      data.vehicles.map((v) => [
        v.vehicleNumber,
        v.vehicleType,
        v.ownerCompanyName,
        v.ownerName,
        v.driverName,
        v.driverMobile,
        v.dailyTripCount,
        v.monthlyTripCount,
        v.status,
      ])
    );
  };

  return (
    <div ref={revealRef} className="space-y-6">
      {/* Header */}
      <div
        data-gsap="page-header"
        className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
      >
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-[var(--text-primary)]">
              {isAdmin ? "Admin Fleet & Operations Dashboard" : "Staff Operations Dashboard"}
            </h1>
            <span className="rounded-full border border-[#12A89A]/35 bg-[#12A89A]/10 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-[#0E8378] dark:text-[#4AE0D2]">
              {isAdmin ? "ADMIN" : "STAFF"}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">
            Live Fleet, Owner Company utilization, Trip Dispatch &amp; Token Control for KMR LOGISTICS, Uthukottai.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={loadDashboard}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
          <Link
            href="/reports/daily"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)]"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-[#6555D9]" />
            <span>Daily Owner Report</span>
          </Link>
          <Link
            href="/reports/monthly"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)]"
          >
            <CalendarRange className="h-3.5 w-3.5 text-[#12A89A]" />
            <span>Monthly Report</span>
          </Link>
          <Link
            href="/entry"
            className="fg-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold tracking-wide"
          >
            <PlusCircle className="h-3.5 w-3.5" />
            <span>Trip Entry</span>
          </Link>
        </div>
      </div>

      {error && (
        <div className="corporate-card p-4 border-red-500/40 bg-red-500/5 text-sm text-red-600 dark:text-red-400">
          {error}
        </div>
      )}

      {/* Primary 6 Fleet KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
        {fleetCards.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.label}
              href={card.href}
              data-gsap="kpi-card"
              className="corporate-card kpi-card-hover p-4 group flex flex-col justify-between relative overflow-hidden"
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
                <div className="text-2xl font-black tracking-tight text-[var(--text-primary)] tabular-nums font-mono">
                  {loading && !data ? (
                    <span className="inline-block h-6 w-14 rounded bg-[var(--bg-surface-muted)] animate-pulse" />
                  ) : (
                    card.value
                  )}
                </div>
                <div className="mt-1 text-[11px] text-[var(--text-muted)] truncate">
                  {card.sub}
                </div>
              </div>
            </Link>
          );
        })}
      </div>

      {/* Secondary Gate & Quick Navigation Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <Link href="/tokens/load" className="corporate-card p-3.5 flex items-center justify-between">
          <div>
            <div className="text-[10px] font-bold uppercase text-[var(--text-muted)]">
              Load Tokens ({targetDate})
            </div>
            <div className="text-lg font-bold font-mono mt-0.5">
              {kpis?.todayLoadTokens ?? 0}
            </div>
          </div>
          <Truck className="h-5 w-5 text-amber-500" />
        </Link>
        <Link href="/tokens/out" className="corporate-card p-3.5 flex items-center justify-between">
          <div>
            <div className="text-[10px] font-bold uppercase text-[var(--text-muted)]">
              OUT Tokens ({targetDate})
            </div>
            <div className="text-lg font-bold font-mono mt-0.5">
              {kpis?.todayOutTokens ?? 0}
            </div>
          </div>
          <LogOut className="h-5 w-5 text-cyan-500" />
        </Link>
        <Link href="/payments" className="corporate-card p-3.5 flex items-center justify-between">
          <div>
            <div className="text-[10px] font-bold uppercase text-[var(--text-muted)]">
              CASH Collection
            </div>
            <div className="text-lg font-bold font-mono text-emerald-600 dark:text-emerald-400 mt-0.5">
              {formatINR(kpis?.cashCollection ?? 0)}
            </div>
          </div>
          <IndianRupee className="h-5 w-5 text-emerald-500" />
        </Link>
        <Link
          href="/payments?status=PENDING"
          className="corporate-card p-3.5 flex items-center justify-between"
        >
          <div>
            <div className="text-[10px] font-bold uppercase text-[var(--text-muted)]">
              CREDIT Pending ({kpis?.pendingCreditCount ?? 0})
            </div>
            <div className="text-lg font-bold font-mono text-rose-600 dark:text-rose-400 mt-0.5">
              {formatINR(kpis?.creditPending ?? 0)}
            </div>
          </div>
          <ClockAlert className="h-5 w-5 text-rose-500" />
        </Link>
      </div>

      {/* Role-Focused Quick Actions */}
      <div className="corporate-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Link
            href="/vehicles"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--bg-surface-muted)] hover:brightness-95 font-semibold"
          >
            <CarFront className="h-3.5 w-3.5 text-sky-500" />
            <span>Register Vehicle</span>
          </Link>
          <Link
            href="/drivers"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--bg-surface-muted)] hover:brightness-95 font-semibold"
          >
            <UserCheck className="h-3.5 w-3.5 text-[#12A89A]" />
            <span>Manage Drivers</span>
          </Link>
          <Link
            href="/owners"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--bg-surface-muted)] hover:brightness-95 font-semibold"
          >
            <Building2 className="h-3.5 w-3.5 text-[#6555D9]" />
            <span>{isAdmin ? "Manage Owners" : "View Owners"}</span>
          </Link>
          {isAdmin && (
            <Link
              href="/users"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#6555D9]/15 text-[#6555D9] dark:text-[#A599FF] font-semibold"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Staff &amp; User Management</span>
            </Link>
          )}
        </div>

        <button
          type="button"
          onClick={handleExportFleetCsv}
          disabled={!data || data.vehicles.length === 0}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-[var(--border-strong)] hover:bg-[var(--bg-surface-muted)] disabled:opacity-50"
        >
          <FileDown className="h-3.5 w-3.5 text-emerald-500" />
          <span>Export Fleet CSV</span>
        </button>
      </div>

      {/* Live Fleet Status Filters & Table */}
      <div data-gsap="fade-up" className="corporate-card overflow-hidden">
        <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-[var(--text-primary)]">
              Live Fleet Status &amp; Vehicle Trip Summary
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Click any Vehicle Number to view its complete historical trip details.
            </p>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <input
              type="date"
              value={targetDate}
              onChange={(e) => {
                setTargetDate(e.target.value);
                if (e.target.value) setTargetMonth(e.target.value.slice(0, 7));
              }}
              className="corporate-input px-2.5 py-1.5 text-xs font-mono"
              aria-label="Daily Filter Date"
            />
            <input
              type="month"
              value={targetMonth}
              onChange={(e) => setTargetMonth(e.target.value)}
              className="corporate-input px-2.5 py-1.5 text-xs font-mono"
              aria-label="Monthly Filter Month"
            />
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={ownerQ}
                onChange={(e) => setOwnerQ(e.target.value)}
                placeholder="Owner Company…"
                className="w-full corporate-input pl-8 pr-2.5 py-1.5 text-xs"
              />
            </div>
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={vehicleQ}
                onChange={(e) => setVehicleQ(e.target.value)}
                placeholder="Vehicle Number…"
                className="w-full corporate-input pl-8 pr-2.5 py-1.5 text-xs"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]/60 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                <th className="py-2.5 px-4">Vehicle Number</th>
                <th className="py-2.5 px-4">Owner Company</th>
                <th className="py-2.5 px-4">Owner Name</th>
                <th className="py-2.5 px-4">Assigned Driver</th>
                <th className="py-2.5 px-4 text-center">Daily Trips</th>
                <th className="py-2.5 px-4 text-center">Monthly Trips</th>
                <th className="py-2.5 px-4 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {loading && !data ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-[var(--text-muted)]">
                    Loading live fleet status…
                  </td>
                </tr>
              ) : !data || data.vehicles.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-[var(--text-muted)]">
                    No registered vehicles found for the selected search filters.
                  </td>
                </tr>
              ) : (
                data.vehicles.map((v) => (
                  <tr key={v.vehicleId} className="hover:bg-[var(--bg-surface-muted)]/40">
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <Link href={`/vehicles?id=${v.vehicleId}`} className="hover:opacity-85">
                        <VehiclePlateBadge number={v.vehicleNumber} />
                      </Link>
                      <div className="text-[10px] text-[var(--text-muted)] mt-0.5">
                        {v.vehicleType}
                      </div>
                    </td>
                    <td className="py-2.5 px-4 font-semibold text-[var(--text-primary)]">
                      {v.ownerCompanyName}
                    </td>
                    <td className="py-2.5 px-4 text-[var(--text-secondary)]">{v.ownerName}</td>
                    <td className="py-2.5 px-4">
                      <div>{v.driverName}</div>
                      <div className="text-[10px] font-mono text-[var(--text-muted)]">
                        {v.driverMobile}
                      </div>
                    </td>
                    <td className="py-2.5 px-4 text-center font-mono font-black text-sm tabular-nums">
                      {v.dailyTripCount}
                    </td>
                    <td className="py-2.5 px-4 text-center font-mono font-bold text-[#6555D9] dark:text-[#A599FF] tabular-nums">
                      {v.monthlyTripCount}
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                          v.status === "Running"
                            ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                            : "bg-slate-500/15 text-slate-600 dark:text-slate-400"
                        }`}
                      >
                        {v.status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Bottom Split: 7-Day Activity + Recent Trips */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div data-gsap="fade-up" className="lg:col-span-4 corporate-card p-5 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                7-Day Trip Volume
              </h2>
              <p className="text-xs text-[var(--text-muted)]">Daily trips ending {targetDate}</p>
            </div>
            <Link
              href="/reports/daily"
              className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline"
            >
              Owner Report
            </Link>
          </div>

          <div className="flex-1 flex items-end justify-between gap-2 pt-4 min-h-[170px]">
            {(data?.weeklySeries || []).map((day) => {
              const heightPct = Math.round((day.entries / maxWeekly) * 100);
              return (
                <div key={day.day} className="flex-1 flex flex-col items-center gap-2">
                  <span className="text-[11px] font-mono font-semibold text-[var(--text-secondary)] tabular-nums">
                    {day.entries}
                  </span>
                  <div className="w-full max-w-[34px] h-28 rounded-md bg-[var(--bg-surface-muted)] flex items-end overflow-hidden p-0.5">
                    <div
                      className="w-full rounded-sm bg-gradient-to-t from-[#6555D9] via-[#3478E5] to-[#12A89A] transition-all duration-300"
                      style={{ height: `${Math.max(day.entries > 0 ? 10 : 0, heightPct)}%` }}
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

        <div data-gsap="fade-up" className="lg:col-span-8 corporate-card overflow-hidden flex flex-col">
          <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-subtle)]">
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Recent Trips &amp; Gate Tokens
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Latest recorded trips with route and single-click Load / OUT token print
              </p>
            </div>
            <Link
              href="/trips"
              className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline"
            >
              All Trip History →
            </Link>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]/60 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  <th className="py-2.5 px-3">Serial</th>
                  <th className="py-2.5 px-3">Vehicle</th>
                  <th className="py-2.5 px-3">Owner &amp; Driver</th>
                  <th className="py-2.5 px-3">Route</th>
                  <th className="py-2.5 px-3">Tokens</th>
                  <th className="py-2.5 px-3 text-right">Entry (IST)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] text-xs">
                {loading && !data ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-[var(--text-muted)]">
                      Loading recent trips…
                    </td>
                  </tr>
                ) : data && data.recentTrips.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-[var(--text-muted)]">
                      No trips recorded yet.
                    </td>
                  </tr>
                ) : (
                  data?.recentTrips.map((trip) => (
                    <tr
                      key={trip.id}
                      className="hover:bg-[var(--bg-surface-muted)]/40 transition-colors"
                    >
                      <td className="py-2.5 px-3 font-mono font-semibold whitespace-nowrap">
                        #{trip.serialDisplay}
                        <span className="ml-1.5 text-[10px] font-sans px-1.5 py-0.5 rounded bg-[var(--bg-surface-muted)] text-[var(--text-muted)]">
                          T{trip.tripNumber}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <Link href={`/vehicles?id=${trip.vehicleId}`}>
                          <VehiclePlateBadge number={trip.vehicleNumberFormatted} />
                        </Link>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-medium truncate max-w-[140px]">{trip.belongsTo}</div>
                        <div className="text-[11px] text-[var(--text-muted)] truncate max-w-[140px]">
                          {trip.driverName}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-[11px]">
                        {trip.startingLocation && trip.destination
                          ? `${trip.startingLocation} → ${trip.destination}`
                          : trip.paymentType}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleQuickTokenOpen(trip.id, "LOAD")}
                            className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium border ${
                              trip.loadTokenNumber
                                ? "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                                : "border-[var(--border-strong)] text-[var(--text-secondary)]"
                            }`}
                          >
                            <Printer className="h-3 w-3" />
                            <span>{trip.loadTokenNumber || "Load"}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleQuickTokenOpen(trip.id, "OUT")}
                            className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium border ${
                              trip.outTokenNumber
                                ? "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300"
                                : "border-[var(--border-strong)] text-[var(--text-secondary)]"
                            }`}
                          >
                            <Printer className="h-3 w-3" />
                            <span>{trip.outTokenNumber || "OUT"}</span>
                          </button>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-[11px] text-[var(--text-muted)] whitespace-nowrap">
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
