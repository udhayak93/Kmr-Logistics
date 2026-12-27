"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  FileDown,
  Printer,
  RefreshCw,
  FileSpreadsheet,
  CalendarRange,
  CarFront,
} from "lucide-react";
import { formatINR, formatISTDateTime, getISTDateString } from "@/lib/ist";
import { usePageReveal } from "@/lib/gsap-utils";

type ReportType =
  | "trips"
  | "load_tokens"
  | "out_tokens"
  | "payments"
  | "vehicle_wise"
  | "customer_wise";

type PeriodType = "daily" | "weekly" | "monthly" | "custom";

interface ReportResponse {
  periodLabel: string;
  reportType: ReportType;
  summary: {
    totalTrips: number;
    uniqueVehicles: number;
    cashTrips: number;
    creditTrips: number;
    cashReceived: number;
    creditPending: number;
    totalAmount: number;
    loadTokens: number;
    outTokens: number;
  };
  rows: Record<string, unknown>[];
}

export function ReportsClient() {
  const revealRef = usePageReveal([]);

  const [reportType, setReportType] = useState<ReportType>("trips");
  const [period, setPeriod] = useState<PeriodType>("daily");
  const [fromDate, setFromDate] = useState(getISTDateString());
  const [toDate, setToDate] = useState(getISTDateString());
  const [paymentType, setPaymentType] = useState<"ALL" | "CASH" | "CREDIT">("ALL");

  const [data, setData] = useState<ReportResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [exportingPdf, setExportingPdf] = useState(false);

  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      const sp = new URLSearchParams({
        reportType,
        period,
        paymentType,
      });
      if (period === "custom" || period === "daily") {
        sp.set("from", fromDate);
        sp.set("to", toDate);
      }

      const res = await fetch(`/api/reports?${sp.toString()}`, { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        setData(json);
      }
    } finally {
      setLoading(false);
    }
  }, [reportType, period, fromDate, toDate, paymentType]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadReport();
    }, 0);
    return () => clearTimeout(t);
  }, [loadReport]);

  const handlePrintReport = () => {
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

  const handleExportPdf = async () => {
    if (!data) return;
    setExportingPdf(true);
    try {
      const [{ jsPDF }, autoTableModule] = await Promise.all([
        import("jspdf"),
        import("jspdf-autotable"),
      ]);
      const autoTable = autoTableModule.default;

      const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
      doc.setFontSize(15);
      doc.text("KMR LOGISTICS — UTHUKOTTAI", 14, 15);
      doc.setFontSize(10);
      doc.text(
        `Report: ${reportType.replace(/_/g, " ").toUpperCase()}  |  Period: ${data.periodLabel}  |  Generated: ${formatISTDateTime(new Date())} IST`,
        14,
        22
      );
      doc.setFontSize(9);
      doc.text(
        `Trips: ${data.summary.totalTrips}  |  Load Tokens: ${data.summary.loadTokens}  |  OUT Tokens: ${data.summary.outTokens}  |  Cash Received: Rs.${data.summary.cashReceived.toFixed(2)}  |  Credit Pending: Rs.${data.summary.creditPending.toFixed(2)}`,
        14,
        28
      );

      let head: string[][] = [];
      let body: (string | number)[][] = [];

      if (reportType === "load_tokens" || reportType === "out_tokens") {
        head = [["Token No.", "Type", "Vehicle Number", "Trip Ref", "Driver", "Belongs To", "Payment", "Created (IST)"]];
        body = data.rows.map((r) => [
          String(r.tokenNumber),
          String(r.tokenType),
          String(r.vehicleNumberFormatted),
          `#${r.tripSerial} (T${r.tripNumber})`,
          String(r.driverName),
          String(r.belongsTo),
          String(r.paymentType),
          formatISTDateTime(String(r.createdAt)),
        ]);
      } else if (reportType === "vehicle_wise") {
        head = [["Vehicle Number", "Driver", "Belongs To", "Period Trips", "Lifetime Trips", "Cash Paid (Rs)", "Credit Pending (Rs)", "Last Visit (IST)"]];
        body = data.rows.map((r) => [
          String(r.vehicleNumberFormatted),
          String(r.driverName),
          String(r.belongsTo),
          Number(r.periodTrips),
          Number(r.lifetimeTrips),
          Number(r.cashReceived).toFixed(2),
          Number(r.creditPending).toFixed(2),
          formatISTDateTime(String(r.lastEntryAt)),
        ]);
      } else if (reportType === "customer_wise") {
        head = [["Customer / Owner", "Vehicles", "Total Trips", "CASH Trips", "CREDIT Trips", "Cash Paid (Rs)", "Credit Pending (Rs)"]];
        body = data.rows.map((r) => [
          String(r.customerName),
          Number(r.vehiclesCount),
          Number(r.tripCount),
          Number(r.cashTrips),
          Number(r.creditTrips),
          Number(r.cashReceived).toFixed(2),
          Number(r.creditPending).toFixed(2),
        ]);
      } else {
        head = [["Serial", "Vehicle Number", "Driver", "Belongs To", "Load Token", "OUT Token", "Payment", "Amount (Rs)", "Entry (IST)"]];
        body = data.rows.map((r) => [
          `#${r.serialDisplay} (T${r.tripNumber})`,
          String(r.vehicleNumberFormatted),
          String(r.driverName),
          String(r.belongsTo),
          r.loadTokenNumber ? String(r.loadTokenNumber) : "—",
          r.outTokenNumber ? String(r.outTokenNumber) : "—",
          `${r.paymentType} (${r.paymentStatus})`,
          Number(r.amount).toFixed(2),
          formatISTDateTime(String(r.entryAt)),
        ]);
      }

      autoTable(doc, {
        head,
        body,
        startY: 33,
        styles: { fontSize: 8, cellPadding: 2.5 },
        headStyles: { fillColor: [15, 41, 66] },
      });

      doc.save(`kmr-logistics-${reportType}-${getISTDateString()}.pdf`);
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <div ref={revealRef} className="space-y-6">
      <div
        data-gsap="page-header"
        className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
      >
        <div>
          <h1 className="text-xl sm:text-2xl font-black tracking-tight text-[var(--text-primary)]">
            Corporate Reports
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">
            Daily, weekly, monthly, vehicle-wise, customer-wise, token, and CASH/CREDIT analytics.
          </p>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={loadReport}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-[var(--border-strong)] bg-[var(--bg-surface)]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={handlePrintReport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-muted)]"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Print Report</span>
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            disabled={exportingPdf || !data}
            className="fg-btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold disabled:opacity-50"
          >
            <FileDown className="h-3.5 w-3.5" />
            <span>{exportingPdf ? "Exporting..." : "Export PDF"}</span>
          </button>
        </div>
      </div>

      {/* Quick Fleet Reports Strip */}
      <div data-gsap="fade-up" className="no-print grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Link
          href="/reports/daily"
          className="corporate-card kpi-card-hover p-4 flex items-center gap-3"
        >
          <span className="p-2 rounded-xl bg-[#6555D9]/15 text-[#6555D9] dark:text-[#A599FF]">
            <FileSpreadsheet className="h-4 w-4" />
          </span>
          <div>
            <div className="text-xs font-bold text-[var(--text-primary)]">
              Daily Owner Company Report
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">
              Grouped by Owner • Running &amp; Idle vehicles
            </div>
          </div>
        </Link>
        <Link
          href="/reports/monthly"
          className="corporate-card kpi-card-hover p-4 flex items-center gap-3"
        >
          <span className="p-2 rounded-xl bg-[#12A89A]/15 text-[#0E8378] dark:text-[#4AE0D2]">
            <CalendarRange className="h-4 w-4" />
          </span>
          <div>
            <div className="text-xs font-bold text-[var(--text-primary)]">
              Monthly Owner Company Report
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">
              Month / Year totals &amp; CSV/Excel export
            </div>
          </div>
        </Link>
        <Link
          href="/reports/vehicles"
          className="corporate-card kpi-card-hover p-4 flex items-center gap-3"
        >
          <span className="p-2 rounded-xl bg-sky-500/15 text-sky-600 dark:text-sky-400">
            <CarFront className="h-4 w-4" />
          </span>
          <div>
            <div className="text-xs font-bold text-[var(--text-primary)]">
              Vehicle-wise Fleet Report
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">
              Daily &amp; monthly trip counts per lorry
            </div>
          </div>
        </Link>
      </div>

      {/* Report Controls */}
      <div
        data-gsap="fade-up"
        className="no-print corporate-card p-4 space-y-3"
      >
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: "trips", label: "Trip Report" },
              { id: "load_tokens", label: "Load Token Report" },
              { id: "out_tokens", label: "OUT Token Report" },
              { id: "payments", label: "CASH / CREDIT Report" },
              { id: "vehicle_wise", label: "Vehicle-wise Report" },
              { id: "customer_wise", label: "Customer-wise Report" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setReportType(tab.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                reportType === tab.id
                  ? "fg-btn-primary"
                  : "bg-[var(--bg-surface-muted)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-[var(--border-subtle)]">
          <select
            value={period}
            onChange={(e) => setPeriod(e.target.value as PeriodType)}
            className="corporate-input px-3 py-2 text-xs sm:text-sm"
            aria-label="Report Period"
          >
            <option value="daily">Daily Report (IST)</option>
            <option value="weekly">Weekly Report (Last 7 Days)</option>
            <option value="monthly">Monthly Report (Current Month)</option>
            <option value="custom">Custom IST Date Range</option>
          </select>

          <select
            value={paymentType}
            onChange={(e) => setPaymentType(e.target.value as "ALL" | "CASH" | "CREDIT")}
            className="corporate-input px-3 py-2 text-xs sm:text-sm"
            aria-label="Filter Payment Type"
          >
            <option value="ALL">All Payments (CASH &amp; CREDIT)</option>
            <option value="CASH">CASH Only</option>
            <option value="CREDIT">CREDIT Only</option>
          </select>

          {(period === "daily" || period === "custom") && (
            <input
              type="date"
              value={fromDate}
              onChange={(e) => {
                setFromDate(e.target.value);
                if (period === "daily") setToDate(e.target.value);
              }}
              className="corporate-input px-3 py-2 text-xs sm:text-sm"
              aria-label="From Date"
            />
          )}

          {period === "custom" && (
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="corporate-input px-3 py-2 text-xs sm:text-sm"
              aria-label="To Date"
            />
          )}
        </div>
      </div>

      {/* Print Header (visible on print) */}
      <div className="hidden print:block border-b-2 border-slate-900 pb-3 mb-4">
        <h2 className="text-lg font-extrabold tracking-wider uppercase">
          KMR LOGISTICS — UTHUKOTTAI
        </h2>
        <p className="text-xs text-slate-700">
          {reportType.replace(/_/g, " ").toUpperCase()} • {data?.periodLabel} • Printed:{" "}
          {formatISTDateTime(new Date())} IST
        </p>
      </div>

      {/* Summary Strip */}
      {data && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {[
            { label: "Total Trips", value: data.summary.totalTrips },
            { label: "Unique Vehicles", value: data.summary.uniqueVehicles },
            { label: "Load Tokens", value: data.summary.loadTokens },
            { label: "OUT Tokens", value: data.summary.outTokens },
            { label: "Cash Received", value: formatINR(data.summary.cashReceived) },
            { label: "Credit Pending", value: formatINR(data.summary.creditPending) },
          ].map((stat) => (
            <div key={stat.label} className="corporate-card p-3.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                {stat.label}
              </div>
              <div className="text-lg font-bold font-mono mt-1 tabular-nums">{stat.value}</div>
            </div>
          ))}
        </div>
      )}

      {/* Report Table */}
      <div className="corporate-card overflow-hidden">
        <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex items-center justify-between text-xs text-[var(--text-muted)]">
          <span className="font-semibold text-[var(--text-primary)]">
            {data?.periodLabel || "Loading…"}
          </span>
          <span>{data?.rows.length ?? 0} records</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              {reportType === "load_tokens" || reportType === "out_tokens" ? (
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]/60 text-[11px] font-semibold uppercase text-[var(--text-muted)]">
                  <th className="py-2.5 px-4">Token No.</th>
                  <th className="py-2.5 px-4">Vehicle</th>
                  <th className="py-2.5 px-4">Trip Ref</th>
                  <th className="py-2.5 px-4">Driver / Owner</th>
                  <th className="py-2.5 px-4">Payment</th>
                  <th className="py-2.5 px-4 text-right">Created (IST)</th>
                </tr>
              ) : reportType === "vehicle_wise" ? (
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]/60 text-[11px] font-semibold uppercase text-[var(--text-muted)]">
                  <th className="py-2.5 px-4">Vehicle Number</th>
                  <th className="py-2.5 px-4">Driver</th>
                  <th className="py-2.5 px-4">Belongs To</th>
                  <th className="py-2.5 px-4 text-center">Period Trips</th>
                  <th className="py-2.5 px-4 text-center">Total Trips</th>
                  <th className="py-2.5 px-4 text-right">Cash Paid</th>
                  <th className="py-2.5 px-4 text-right">Credit Pending</th>
                </tr>
              ) : reportType === "customer_wise" ? (
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]/60 text-[11px] font-semibold uppercase text-[var(--text-muted)]">
                  <th className="py-2.5 px-4">Customer / Owner</th>
                  <th className="py-2.5 px-4 text-center">Vehicles</th>
                  <th className="py-2.5 px-4 text-center">Total Trips</th>
                  <th className="py-2.5 px-4 text-center">CASH Trips</th>
                  <th className="py-2.5 px-4 text-center">CREDIT Trips</th>
                  <th className="py-2.5 px-4 text-right">Cash Paid</th>
                  <th className="py-2.5 px-4 text-right">Credit Pending</th>
                </tr>
              ) : (
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]/60 text-[11px] font-semibold uppercase text-[var(--text-muted)]">
                  <th className="py-2.5 px-4">Serial</th>
                  <th className="py-2.5 px-4">Vehicle</th>
                  <th className="py-2.5 px-4">Driver &amp; Owner</th>
                  <th className="py-2.5 px-4">Load / OUT</th>
                  <th className="py-2.5 px-4">Payment</th>
                  <th className="py-2.5 px-4 text-right">Amount</th>
                  <th className="py-2.5 px-4 text-right">Entry (IST)</th>
                </tr>
              )}
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)] text-xs">
              {loading && !data ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-[var(--text-muted)]">
                    Generating report…
                  </td>
                </tr>
              ) : !data || data.rows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-[var(--text-muted)]">
                    No records found for this period and filter.
                  </td>
                </tr>
              ) : (
                data.rows.map((r, idx) => {
                  if (reportType === "load_tokens" || reportType === "out_tokens") {
                    return (
                      <tr key={idx}>
                        <td className="py-2.5 px-4 font-mono font-bold">{String(r.tokenNumber)}</td>
                        <td className="py-2.5 px-4 font-mono font-bold">
                          {String(r.vehicleNumberFormatted)}
                        </td>
                        <td className="py-2.5 px-4 font-mono">
                          #{String(r.tripSerial)} (T{Number(r.tripNumber)})
                        </td>
                        <td className="py-2.5 px-4">
                          {String(r.belongsTo)} • {String(r.driverName)}
                        </td>
                        <td className="py-2.5 px-4">{String(r.paymentType)}</td>
                        <td className="py-2.5 px-4 text-right font-mono text-[11px] text-[var(--text-muted)]">
                          {formatISTDateTime(String(r.createdAt))}
                        </td>
                      </tr>
                    );
                  }
                  if (reportType === "vehicle_wise") {
                    return (
                      <tr key={idx}>
                        <td className="py-2.5 px-4 font-mono font-bold">
                          {String(r.vehicleNumberFormatted)}
                        </td>
                        <td className="py-2.5 px-4">{String(r.driverName)}</td>
                        <td className="py-2.5 px-4">{String(r.belongsTo)}</td>
                        <td className="py-2.5 px-4 text-center font-mono font-bold">
                          {Number(r.periodTrips)}
                        </td>
                        <td className="py-2.5 px-4 text-center font-mono">
                          {Number(r.lifetimeTrips)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono text-emerald-600 dark:text-emerald-400">
                          {formatINR(Number(r.cashReceived))}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono text-amber-600 dark:text-amber-400">
                          {formatINR(Number(r.creditPending))}
                        </td>
                      </tr>
                    );
                  }
                  if (reportType === "customer_wise") {
                    return (
                      <tr key={idx}>
                        <td className="py-2.5 px-4 font-semibold">{String(r.customerName)}</td>
                        <td className="py-2.5 px-4 text-center font-mono">
                          {Number(r.vehiclesCount)}
                        </td>
                        <td className="py-2.5 px-4 text-center font-mono font-bold">
                          {Number(r.tripCount)}
                        </td>
                        <td className="py-2.5 px-4 text-center font-mono">{Number(r.cashTrips)}</td>
                        <td className="py-2.5 px-4 text-center font-mono">
                          {Number(r.creditTrips)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono text-emerald-600 dark:text-emerald-400">
                          {formatINR(Number(r.cashReceived))}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono text-amber-600 dark:text-amber-400">
                          {formatINR(Number(r.creditPending))}
                        </td>
                      </tr>
                    );
                  }
                  return (
                    <tr key={idx}>
                      <td className="py-2.5 px-4 font-mono font-semibold">
                        #{String(r.serialDisplay)} (T{Number(r.tripNumber)})
                      </td>
                      <td className="py-2.5 px-4 font-mono font-bold">
                        {String(r.vehicleNumberFormatted)}
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="font-medium">{String(r.belongsTo)}</div>
                        <div className="text-[11px] text-[var(--text-muted)]">
                          {String(r.driverName)}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 font-mono text-[11px]">
                        {r.loadTokenNumber ? String(r.loadTokenNumber) : "—"} /{" "}
                        {r.outTokenNumber ? String(r.outTokenNumber) : "—"}
                      </td>
                      <td className="py-2.5 px-4">
                        {String(r.paymentType)} ({String(r.paymentStatus)})
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono">
                        {formatINR(Number(r.amount))}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-[11px] text-[var(--text-muted)]">
                        {formatISTDateTime(String(r.entryAt))}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
