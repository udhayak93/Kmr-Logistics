"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Building2,
  FileDown,
  Printer,
  RefreshCw,
  Search,
} from "lucide-react";
import { getISTDateString, formatISTDateTime } from "@/lib/ist";
import { downloadCsv } from "@/lib/csv-export";
import { usePageReveal } from "@/lib/gsap-utils";
import { VehiclePlateBadge } from "./VehiclePlateBadge";

interface DailyCompanySection {
  ownerId: string | null;
  ownerCode: string;
  ownerCompanyName: string;
  ownerName: string;
  ownerMobile: string;
  vehicles: Array<{
    vehicleId: string;
    vehicleNumber: string;
    vehicleType: string;
    driverName: string;
    driverCode: string;
    tripCount: number;
    status: "Running" | "Idle";
  }>;
  summary: {
    totalRegisteredVehicles: number;
    vehiclesOperated: number;
    idleVehicles: number;
    totalTrips: number;
  };
}

interface DailyReportResponse {
  date: string;
  companies: DailyCompanySection[];
  overallSummary: {
    date: string;
    totalOwnerCompanies: number;
    totalRegisteredVehicles: number;
    totalRunningVehicles: number;
    totalIdleVehicles: number;
    totalTrips: number;
  };
}

export function DailyOwnerReportClient() {
  const revealRef = usePageReveal([]);
  const [date, setDate] = useState(getISTDateString());
  const [q, setQ] = useState("");
  const [data, setData] = useState<DailyReportResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [exportingPdf, setExportingPdf] = useState(false);

  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      const sp = new URLSearchParams({ date });
      if (q.trim()) sp.set("q", q.trim());
      const res = await fetch(`/api/fleet/reports/daily?${sp.toString()}`, {
        cache: "no-store",
      });
      if (res.ok) {
        setData(await res.json());
      }
    } finally {
      setLoading(false);
    }
  }, [date, q]);

  useEffect(() => {
    const t = setTimeout(loadReport, 180);
    return () => clearTimeout(t);
  }, [loadReport]);

  const handleExportCsv = () => {
    if (!data) return;
    const rows: Array<Array<string | number>> = [];
    for (const comp of data.companies) {
      for (const v of comp.vehicles) {
        rows.push([
          comp.ownerCompanyName,
          comp.ownerName,
          v.vehicleNumber,
          v.vehicleType,
          v.driverName,
          v.tripCount,
          v.status,
          comp.summary.totalRegisteredVehicles,
          comp.summary.vehiclesOperated,
          comp.summary.idleVehicles,
          comp.summary.totalTrips,
        ]);
      }
    }
    downloadCsv(
      `kmr-daily-owner-report-${data.date}`,
      [
        "Owner Company Name",
        "Owner Name",
        "Vehicle Number",
        "Vehicle Type",
        "Assigned Driver",
        "Trip Count",
        "Status",
        "Company Total Vehicles",
        "Company Operated Today",
        "Company Idle Today",
        "Company Total Trips Today",
      ],
      rows
    );
  };

  const handleExportPdf = async () => {
    if (!data) return;
    setExportingPdf(true);
    try {
      const [{ jsPDF }, autoTableModule] = await Promise.all([
        import("jspdf"),
        import("jspdf-autotable"),
      ]);
      const autoTable = autoTableModule.default;
      const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });

      doc.setFontSize(14);
      doc.text("KMR LOGISTICS — DAILY OWNER-WISE FLEET REPORT", 14, 15);
      doc.setFontSize(9.5);
      doc.text(
        `Date (IST): ${data.date}  |  Companies: ${data.overallSummary.totalOwnerCompanies}  |  Registered Vehicles: ${data.overallSummary.totalRegisteredVehicles}  |  Running: ${data.overallSummary.totalRunningVehicles}  |  Idle: ${data.overallSummary.totalIdleVehicles}  |  Total Trips: ${data.overallSummary.totalTrips}`,
        14,
        22
      );

      let cursorY = 28;
      for (const comp of data.companies) {
        if (cursorY > 255) {
          doc.addPage();
          cursorY = 16;
        }
        doc.setFontSize(10.5);
        doc.text(
          `OWNER COMPANY: ${comp.ownerCompanyName.toUpperCase()} (${comp.ownerName})`,
          14,
          cursorY
        );
        autoTable(doc, {
          head: [["Vehicle Number", "Type", "Driver", "Trip Count", "Status"]],
          body: comp.vehicles.map((v) => [
            v.vehicleNumber,
            v.vehicleType,
            v.driverName,
            v.tripCount,
            v.status,
          ]),
          startY: cursorY + 2,
          styles: { fontSize: 8.5, cellPadding: 2 },
          headStyles: { fillColor: [30, 41, 59] },
        });
        const finalY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? cursorY + 15;
        doc.setFontSize(8.5);
        doc.text(
          `Company Summary — Total Vehicles: ${comp.summary.totalRegisteredVehicles} | Operated Today: ${comp.summary.vehiclesOperated} | Idle: ${comp.summary.idleVehicles} | Total Trips Today: ${comp.summary.totalTrips}`,
          14,
          finalY + 5
        );
        cursorY = finalY + 13;
      }

      doc.save(`kmr-daily-owner-report-${data.date}.pdf`);
    } finally {
      setExportingPdf(false);
    }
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

  const s = data?.overallSummary;

  return (
    <div ref={revealRef} className="space-y-6">
      <div
        data-gsap="page-header"
        className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
      >
        <div>
          <h1 className="text-xl sm:text-2xl font-black tracking-tight text-[var(--text-primary)]">
            Daily Owner Company Report
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">
            Every registered vehicle grouped by Owner Company showing daily trips and Running / Idle status.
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
            disabled={!data || data.companies.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-muted)] disabled:opacity-50"
          >
            <FileDown className="h-3.5 w-3.5 text-emerald-500" />
            <span>CSV / Excel</span>
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-muted)]"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Print</span>
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            disabled={exportingPdf || !data}
            className="fg-btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold disabled:opacity-50"
          >
            <FileDown className="h-3.5 w-3.5" />
            <span>{exportingPdf ? "Exporting…" : "Export PDF"}</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div
        data-gsap="fade-up"
        className="no-print corporate-card p-4 grid grid-cols-1 sm:grid-cols-3 gap-3"
      >
        <div>
          <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)] mb-1">
            Report Date (IST)
          </label>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="w-full corporate-input px-3 py-2 text-xs sm:text-sm font-mono"
          />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)] mb-1">
            Search Owner Company or Vehicle Number
          </label>
          <div className="relative">
            <Search className="h-4 w-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="e.g., Ramesh Transport or TN 63 AB 1234"
              className="w-full corporate-input pl-9 pr-3 py-2 text-xs sm:text-sm"
            />
          </div>
        </div>
      </div>

      {/* Print Header */}
      <div className="hidden print:block border-b-2 border-slate-900 pb-3 mb-4">
        <h2 className="text-lg font-extrabold uppercase">KMR LOGISTICS — DAILY OWNER COMPANY REPORT</h2>
        <p className="text-xs text-slate-700">
          Report Date: {date} (IST) • Printed: {formatISTDateTime(new Date())} IST
        </p>
      </div>

      {/* Overall Daily Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {[
          { label: "Total Owner Companies", value: s?.totalOwnerCompanies ?? 0, tone: "text-[var(--text-primary)]" },
          { label: "Total Registered Vehicles", value: s?.totalRegisteredVehicles ?? 0, tone: "text-[var(--text-primary)]" },
          { label: "Total Running Vehicles", value: s?.totalRunningVehicles ?? 0, tone: "text-emerald-600 dark:text-emerald-400" },
          { label: "Total Idle Vehicles", value: s?.totalIdleVehicles ?? 0, tone: "text-amber-600 dark:text-amber-400" },
          { label: "Total Trips Today", value: s?.totalTrips ?? 0, tone: "text-[#6555D9] dark:text-[#A599FF]" },
        ].map((card) => (
          <div key={card.label} className="corporate-card p-3.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
              {card.label}
            </div>
            <div className={`text-2xl font-black font-mono mt-1 tabular-nums ${card.tone}`}>
              {card.value}
            </div>
          </div>
        ))}
      </div>

      {/* Owner Company Grouped Sections */}
      {loading && !data ? (
        <div className="corporate-card p-10 text-center text-xs text-[var(--text-muted)]">
          Generating Owner Company daily report…
        </div>
      ) : !data || data.companies.length === 0 ? (
        <div className="corporate-card p-10 text-center text-xs text-[var(--text-muted)]">
          No registered Owner Companies or vehicles found for this filter.
        </div>
      ) : (
        <div className="space-y-5">
          {data.companies.map((comp) => (
            <div
              key={comp.ownerId || comp.ownerCompanyName}
              className="corporate-card overflow-hidden break-inside-avoid"
            >
              <div className="h-1 w-full fg-prism-bar" />
              <div className="px-5 py-3.5 border-b border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <Building2 className="h-4 w-4 text-[#6555D9]" />
                  <div>
                    <h2 className="text-sm font-black uppercase tracking-wide text-[var(--text-primary)]">
                      OWNER COMPANY: {comp.ownerCompanyName}
                    </h2>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      Owner: {comp.ownerName}
                      {comp.ownerCode ? ` • ${comp.ownerCode}` : ""}
                      {comp.ownerMobile ? ` • ${comp.ownerMobile}` : ""}
                    </p>
                  </div>
                </div>
                <span className="text-xs font-mono font-bold px-3 py-1 rounded-full bg-[#6555D9]/15 text-[#6555D9] dark:text-[#A599FF] self-start sm:self-auto">
                  {comp.summary.totalTrips} {comp.summary.totalTrips === 1 ? "Trip" : "Trips"} on {data.date}
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]/30 text-[11px] font-semibold uppercase text-[var(--text-muted)]">
                      <th className="py-2.5 px-5">Vehicle Number</th>
                      <th className="py-2.5 px-5">Vehicle Type</th>
                      <th className="py-2.5 px-5">Assigned Driver</th>
                      <th className="py-2.5 px-5 text-center">Trip Count</th>
                      <th className="py-2.5 px-5 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {comp.vehicles.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-5 px-5 text-center text-[var(--text-muted)]">
                          No vehicles registered under this company yet.
                        </td>
                      </tr>
                    ) : (
                      comp.vehicles.map((v) => (
                        <tr key={v.vehicleId} className="hover:bg-[var(--bg-surface-muted)]/30">
                          <td className="py-2.5 px-5 whitespace-nowrap">
                            <Link href={`/vehicles?id=${v.vehicleId}`}>
                              <VehiclePlateBadge number={v.vehicleNumber} />
                            </Link>
                          </td>
                          <td className="py-2.5 px-5 text-[var(--text-secondary)]">
                            {v.vehicleType}
                          </td>
                          <td className="py-2.5 px-5 text-[var(--text-secondary)]">
                            {v.driverName}
                          </td>
                          <td className="py-2.5 px-5 text-center font-mono font-black text-sm tabular-nums">
                            {v.tripCount}
                          </td>
                          <td className="py-2.5 px-5 text-right whitespace-nowrap">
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

              {/* Company Summary Footer */}
              <div className="px-5 py-3 bg-[var(--bg-surface-muted)]/60 border-t border-[var(--border-subtle)] grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <span className="text-[10px] uppercase text-[var(--text-muted)] block">
                    Total Registered Vehicles
                  </span>
                  <strong className="font-mono text-sm">
                    {comp.summary.totalRegisteredVehicles}
                  </strong>
                </div>
                <div>
                  <span className="text-[10px] uppercase text-[var(--text-muted)] block">
                    Vehicles Operated Today
                  </span>
                  <strong className="font-mono text-sm text-emerald-600 dark:text-emerald-400">
                    {comp.summary.vehiclesOperated}
                  </strong>
                </div>
                <div>
                  <span className="text-[10px] uppercase text-[var(--text-muted)] block">
                    Idle Vehicles
                  </span>
                  <strong className="font-mono text-sm text-amber-600 dark:text-amber-400">
                    {comp.summary.idleVehicles}
                  </strong>
                </div>
                <div>
                  <span className="text-[10px] uppercase text-[var(--text-muted)] block">
                    Total Trips Today
                  </span>
                  <strong className="font-mono text-sm text-[#6555D9] dark:text-[#A599FF]">
                    {comp.summary.totalTrips}
                  </strong>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
