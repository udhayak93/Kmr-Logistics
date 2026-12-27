"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  FileDown,
  Printer,
  RefreshCw,
  Search,
  ExternalLink,
} from "lucide-react";
import { getISTDateString, formatISTDateTime } from "@/lib/ist";
import { downloadCsv } from "@/lib/csv-export";
import { usePageReveal } from "@/lib/gsap-utils";
import { VehiclePlateBadge } from "./VehiclePlateBadge";

interface VehicleReportRow {
  vehicleId: string;
  vehicleNumber: string;
  vehicleType: string;
  ownerCode: string;
  ownerCompanyName: string;
  ownerName: string;
  driverCode: string;
  driverName: string;
  driverMobile: string;
  dailyTripCount: number;
  monthlyTripCount: number;
  lifetimeTrips: number;
  status: "Running" | "Idle";
}

interface VehicleReportResponse {
  date: string;
  month: string;
  rows: VehicleReportRow[];
  summary: {
    totalVehicles: number;
    runningVehicles: number;
    idleVehicles: number;
    totalDailyTrips: number;
    totalMonthlyTrips: number;
  };
}

export function VehicleWiseReportClient() {
  const revealRef = usePageReveal([]);
  const todayStr = getISTDateString();
  const [date, setDate] = useState(todayStr);
  const [month, setMonth] = useState(todayStr.slice(0, 7));
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "RUNNING" | "IDLE">("ALL");
  const [data, setData] = useState<VehicleReportResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      const sp = new URLSearchParams({
        date,
        month,
        status: statusFilter,
      });
      if (q.trim()) sp.set("q", q.trim());
      const res = await fetch(`/api/fleet/reports/vehicles?${sp.toString()}`, {
        cache: "no-store",
      });
      if (res.ok) {
        setData(await res.json());
      }
    } finally {
      setLoading(false);
    }
  }, [date, month, q, statusFilter]);

  useEffect(() => {
    const t = setTimeout(loadReport, 180);
    return () => clearTimeout(t);
  }, [loadReport]);

  const handleExportCsv = () => {
    if (!data) return;
    downloadCsv(
      `kmr-vehicle-wise-report-${data.date}`,
      [
        "Vehicle Number",
        "Vehicle Type",
        "Owner Company Name",
        "Owner Name",
        "Driver Name",
        "Driver Mobile",
        `Daily Trips (${data.date})`,
        `Monthly Trips (${data.month})`,
        "Running / Idle Status",
      ],
      data.rows.map((r) => [
        r.vehicleNumber,
        r.vehicleType,
        r.ownerCompanyName,
        r.ownerName,
        r.driverName,
        r.driverMobile,
        r.dailyTripCount,
        r.monthlyTripCount,
        r.status,
      ])
    );
  };

  const handlePrint = () => {
    document.body.classList.add("printing-report");
    const cleanup = () => {
      document.body.classList.remove("printing-report");
      window.removeEventListener("afterprint", cleanup);
    };
    window.addEventListener("afterprint", cleanup);
    setTimeout(() => {
      window.print();
      setTimeout(cleanup, 1500);
    }, 60);
  };

  return (
    <div ref={revealRef} className="space-y-6">
      <div
        data-gsap="page-header"
        className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
      >
        <div>
          <h1 className="text-xl sm:text-2xl font-black tracking-tight text-[var(--text-primary)]">
            Vehicle-wise Fleet Report
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">
            Daily &amp; monthly trip count and Running / Idle status per vehicle. Click any plate to inspect full trip history.
          </p>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={loadReport}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-[var(--border-strong)] bg-[var(--bg-surface)]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={!data || data.rows.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-muted)] disabled:opacity-50"
          >
            <FileDown className="h-3.5 w-3.5 text-emerald-500" />
            <span>CSV / Excel</span>
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="fg-btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Print</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div
        data-gsap="fade-up"
        className="no-print corporate-card p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3"
      >
        <div className="lg:col-span-2 relative">
          <Search className="h-4 w-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search Vehicle, Owner Company, or Driver…"
            className="w-full corporate-input pl-9 pr-3 py-2 text-xs sm:text-sm"
          />
        </div>
        <input
          type="date"
          value={date}
          onChange={(e) => {
            setDate(e.target.value);
            if (e.target.value) setMonth(e.target.value.slice(0, 7));
          }}
          className="corporate-input px-3 py-2 text-xs sm:text-sm font-mono"
          aria-label="Daily Date"
        />
        <input
          type="month"
          value={month}
          onChange={(e) => setMonth(e.target.value)}
          className="corporate-input px-3 py-2 text-xs sm:text-sm font-mono"
          aria-label="Monthly Period"
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as "ALL" | "RUNNING" | "IDLE")}
          className="corporate-input px-3 py-2 text-xs sm:text-sm"
          aria-label="Running or Idle Status"
        >
          <option value="ALL">All Statuses</option>
          <option value="RUNNING">Running Only</option>
          <option value="IDLE">Idle Only</option>
        </select>
      </div>

      <div className="hidden print:block border-b-2 border-slate-900 pb-3 mb-4">
        <h2 className="text-lg font-extrabold uppercase">KMR LOGISTICS — VEHICLE-WISE FLEET REPORT</h2>
        <p className="text-xs text-slate-700">
          Daily Date: {date} • Month: {month} • Printed: {formatISTDateTime(new Date())} IST
        </p>
      </div>

      {data && (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {[
            { label: "Registered Vehicles", value: data.summary.totalVehicles },
            { label: "Running Today", value: data.summary.runningVehicles },
            { label: "Idle Today", value: data.summary.idleVehicles },
            { label: `Trips (${data.date})`, value: data.summary.totalDailyTrips },
            { label: `Trips (${data.month})`, value: data.summary.totalMonthlyTrips },
          ].map((c) => (
            <div key={c.label} className="corporate-card p-3.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                {c.label}
              </div>
              <div className="text-xl font-black font-mono mt-1 tabular-nums">{c.value}</div>
            </div>
          ))}
        </div>
      )}

      <div data-gsap="fade-up" className="corporate-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]/60 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                <th className="py-3 px-4">Vehicle Number</th>
                <th className="py-3 px-4">Owner Company</th>
                <th className="py-3 px-4">Owner Name</th>
                <th className="py-3 px-4">Driver Name</th>
                <th className="py-3 px-4 text-center">Daily Trips</th>
                <th className="py-3 px-4 text-center">Monthly Trips</th>
                <th className="py-3 px-4 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {loading && !data ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-[var(--text-muted)]">
                    Loading vehicle report…
                  </td>
                </tr>
              ) : !data || data.rows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-[var(--text-muted)]">
                    No vehicles match the selected filters.
                  </td>
                </tr>
              ) : (
                data.rows.map((r) => (
                  <tr key={r.vehicleId} className="hover:bg-[var(--bg-surface-muted)]/40">
                    <td className="py-3 px-4 whitespace-nowrap">
                      <Link
                        href={`/vehicles?id=${r.vehicleId}`}
                        className="inline-flex items-center gap-1.5 group"
                      >
                        <VehiclePlateBadge number={r.vehicleNumber} />
                        <ExternalLink className="h-3 w-3 opacity-0 group-hover:opacity-100 text-[#6555D9]" />
                      </Link>
                      <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                        {r.vehicleType}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-semibold text-[var(--text-primary)]">
                      {r.ownerCompanyName}
                    </td>
                    <td className="py-3 px-4 text-[var(--text-secondary)]">{r.ownerName}</td>
                    <td className="py-3 px-4">
                      <div className="font-medium">{r.driverName}</div>
                      <div className="text-[11px] font-mono text-[var(--text-muted)]">
                        {r.driverMobile}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-center font-mono font-black text-sm tabular-nums">
                      {r.dailyTripCount}
                    </td>
                    <td className="py-3 px-4 text-center font-mono font-bold text-sm tabular-nums text-[#6555D9] dark:text-[#A599FF]">
                      {r.monthlyTripCount}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                          r.status === "Running"
                            ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                            : "bg-slate-500/15 text-slate-600 dark:text-slate-400"
                        }`}
                      >
                        {r.status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
