"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Search,
  FileDown,
  Printer,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
} from "lucide-react";
import { formatINR, formatISTDateTime, getISTDateString } from "@/lib/ist";
import { downloadCsv } from "@/lib/csv-export";
import { usePageReveal } from "@/lib/gsap-utils";
import { VehiclePlateBadge } from "./VehiclePlateBadge";
import { TokenPrintModal, PrintableTokenData } from "./TokenPrintModal";

interface TripHistoryItem {
  id: string;
  serialDisplay: string;
  vehicleId: string;
  tripNumber: number;
  tripDate: string;
  vehicleNumberFormatted: string;
  vehicleType: string;
  driverCodeSnapshot: string;
  driverName: string;
  contactDetails: string;
  ownerCodeSnapshot: string;
  belongsTo: string;
  ownerName: string;
  startingLocation: string;
  destination: string;
  cargoDetails: string;
  paymentType: "CASH" | "CREDIT";
  amount: number;
  status: string;
  entryAt: string;
  loadToken: PrintableTokenData | null;
  outToken: PrintableTokenData | null;
}

export function TripHistoryClient() {
  const revealRef = usePageReveal([]);
  const [q, setQ] = useState("");
  const [dateFilter, setDateFilter] = useState("");
  const [paymentType, setPaymentType] = useState<"ALL" | "CASH" | "CREDIT">("ALL");
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<TripHistoryItem[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [printToken, setPrintToken] = useState<PrintableTokenData | null>(null);

  const fetchTrips = useCallback(async () => {
    setLoading(true);
    try {
      const sp = new URLSearchParams({ page: String(page), pageSize: "25" });
      if (q.trim()) sp.set("q", q.trim());
      if (dateFilter) sp.set("date", dateFilter);
      if (paymentType !== "ALL") sp.set("paymentType", paymentType);

      const res = await fetch(`/api/trips?${sp.toString()}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setItems(data.items || []);
        setTotal(data.pagination?.total ?? 0);
        setTotalPages(data.pagination?.totalPages ?? 1);
      }
    } finally {
      setLoading(false);
    }
  }, [page, q, dateFilter, paymentType]);

  useEffect(() => {
    const t = setTimeout(fetchTrips, 180);
    return () => clearTimeout(t);
  }, [fetchTrips]);

  const handleExportCsv = () => {
    downloadCsv(
      `kmr-trip-history-${dateFilter || getISTDateString()}`,
      [
        "Serial",
        "Trip #",
        "Trip Date",
        "Vehicle Number",
        "Vehicle Type",
        "Owner Company",
        "Owner Name",
        "Driver Name",
        "Driver Mobile",
        "Starting Location",
        "Destination",
        "Cargo",
        "Payment Type",
        "Amount (INR)",
        "Status",
        "Entry Time (IST)",
      ],
      items.map((t) => [
        `#${t.serialDisplay}`,
        t.tripNumber,
        t.tripDate,
        t.vehicleNumberFormatted,
        t.vehicleType,
        t.belongsTo,
        t.ownerName,
        t.driverName,
        t.contactDetails,
        t.startingLocation || "—",
        t.destination || "—",
        t.cargoDetails || "—",
        t.paymentType,
        t.amount,
        t.status,
        formatISTDateTime(t.entryAt),
      ])
    );
  };

  return (
    <div ref={revealRef} className="space-y-6">
      <div
        data-gsap="page-header"
        className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
      >
        <div>
          <h1 className="text-xl sm:text-2xl font-black tracking-tight text-[var(--text-primary)]">
            Trip History
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">
            Complete immutable log of {total} trips with preserved historical Owner &amp; Driver records.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={fetchTrips}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-[var(--border-strong)] bg-[var(--bg-surface)]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={items.length === 0}
            className="fg-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold disabled:opacity-50"
          >
            <FileDown className="h-3.5 w-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      <div
        data-gsap="fade-up"
        className="corporate-card p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
      >
        <div className="relative lg:col-span-2">
          <Search className="h-4 w-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={q}
            onChange={(e) => {
              setPage(1);
              setQ(e.target.value);
            }}
            placeholder="Search Vehicle, Owner Company, Driver, Route, Serial…"
            className="w-full corporate-input pl-9 pr-3 py-2 text-xs sm:text-sm"
          />
        </div>

        <input
          type="date"
          value={dateFilter}
          onChange={(e) => {
            setPage(1);
            setDateFilter(e.target.value);
          }}
          className="corporate-input px-3 py-2 text-xs sm:text-sm font-mono"
          aria-label="Filter by Trip Date"
        />

        <select
          value={paymentType}
          onChange={(e) => {
            setPage(1);
            setPaymentType(e.target.value as "ALL" | "CASH" | "CREDIT");
          }}
          className="corporate-input px-3 py-2 text-xs sm:text-sm"
          aria-label="Filter Payment Type"
        >
          <option value="ALL">All Payment Types</option>
          <option value="CASH">CASH Only</option>
          <option value="CREDIT">CREDIT Only</option>
        </select>
      </div>

      <div data-gsap="fade-up" className="corporate-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]/60 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                <th className="py-3 px-4">Serial &amp; Date</th>
                <th className="py-3 px-4">Vehicle</th>
                <th className="py-3 px-4">Owner Company</th>
                <th className="py-3 px-4">Historical Driver</th>
                <th className="py-3 px-4">Route (From → To)</th>
                <th className="py-3 px-4">Tokens</th>
                <th className="py-3 px-4 text-right">Payment</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)] text-xs">
              {loading && items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-[var(--text-muted)]">
                    Loading trip history…
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-[var(--text-muted)]">
                    No trip records match the current filters.
                  </td>
                </tr>
              ) : (
                items.map((tr) => (
                  <tr key={tr.id} className="hover:bg-[var(--bg-surface-muted)]/40">
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-mono font-bold">
                        #{tr.serialDisplay}{" "}
                        <span className="text-[10px] text-[var(--text-muted)]">
                          (Trip {tr.tripNumber})
                        </span>
                      </div>
                      <div className="text-[11px] font-mono text-[var(--text-muted)]">
                        {tr.tripDate}
                      </div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <Link href={`/vehicles?id=${tr.vehicleId}`}>
                        <VehiclePlateBadge number={tr.vehicleNumberFormatted} />
                      </Link>
                      <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                        {tr.vehicleType}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[var(--text-primary)]">{tr.belongsTo}</div>
                      <div className="text-[11px] text-[var(--text-muted)]">{tr.ownerName}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium">{tr.driverName}</div>
                      <div className="text-[11px] font-mono text-[var(--text-muted)]">
                        {tr.contactDetails}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      {tr.startingLocation && tr.destination ? (
                        <div>
                          <div className="font-medium">
                            {tr.startingLocation} → {tr.destination}
                          </div>
                          {tr.cargoDetails && (
                            <div className="text-[11px] text-[var(--text-muted)]">
                              {tr.cargoDetails}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="text-[var(--text-muted)]">—</span>
                      )}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        {tr.loadToken && (
                          <button
                            type="button"
                            onClick={() => setPrintToken(tr.loadToken)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-mono border border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                          >
                            <Printer className="h-3 w-3" />
                            <span>{tr.loadToken.tokenNumber}</span>
                          </button>
                        )}
                        {tr.outToken && (
                          <button
                            type="button"
                            onClick={() => setPrintToken(tr.outToken)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-mono border border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300"
                          >
                            <Printer className="h-3 w-3" />
                            <span>{tr.outToken.tokenNumber}</span>
                          </button>
                        )}
                        {!tr.loadToken && !tr.outToken && (
                          <span className="text-[var(--text-muted)]">—</span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          tr.paymentType === "CASH"
                            ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                            : "bg-amber-500/10 text-amber-700 dark:text-amber-400"
                        }`}
                      >
                        {tr.paymentType}
                      </span>
                      {tr.amount > 0 && (
                        <div className="font-mono text-xs mt-0.5">{formatINR(tr.amount)}</div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="px-4 py-3 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs text-[var(--text-muted)]">
          <span>
            Page {page} of {totalPages}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="p-1.5 rounded-lg border border-[var(--border-strong)] disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="p-1.5 rounded-lg border border-[var(--border-strong)] disabled:opacity-40"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      <TokenPrintModal token={printToken} isReprint={true} onClose={() => setPrintToken(null)} />
    </div>
  );
}
