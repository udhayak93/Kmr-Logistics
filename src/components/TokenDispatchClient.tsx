"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Search,
  Truck,
  LogOut,
  Printer,
  PlusCircle,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { usePageReveal } from "@/lib/gsap-utils";
import { formatISTDateTime } from "@/lib/ist";
import {
  CombinedBillPrintPortal,
  PrintableTokenData,
  useCombinedBillPrint,
} from "./TokenPrintModal";
import { VehiclePlateBadge } from "./VehiclePlateBadge";

interface TripRow {
  id: string;
  serialDisplay: string;
  tripNumber: number;
  vehicleNumberFormatted: string;
  driverName: string;
  contactDetails: string;
  belongsTo: string;
  paymentType: "CASH" | "CREDIT";
  status: string;
  entryAt: string;
  loadToken: PrintableTokenData | null;
  outToken: PrintableTokenData | null;
}

interface TokenDispatchClientProps {
  tokenType: "LOAD" | "OUT";
}

export function TokenDispatchClient({ tokenType }: TokenDispatchClientProps) {
  const isLoad = tokenType === "LOAD";
  const revealRef = usePageReveal([tokenType]);

  const [query, setQuery] = useState("");
  const [filterMode, setFilterMode] = useState<"PENDING" | "ALL">("PENDING");
  const [trips, setTrips] = useState<TripRow[]>([]);
  const [loading, setLoading] = useState(true);

  const loadTrips = useCallback(async () => {
    setLoading(true);
    try {
      const sp = new URLSearchParams({ pageSize: "25" });
      if (query.trim()) sp.set("q", query.trim());
      if (filterMode === "PENDING") sp.set("missingToken", tokenType);

      const res = await fetch(`/api/trips?${sp.toString()}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setTrips(data.items || []);
      }
    } finally {
      setLoading(false);
    }
  }, [query, filterMode, tokenType]);

  const { printData, printingKey, printByTripId } = useCombinedBillPrint(() => {
    void loadTrips();
  });

  useEffect(() => {
    const t = setTimeout(loadTrips, 180);
    return () => clearTimeout(t);
  }, [loadTrips]);

  return (
    <div ref={revealRef} className="space-y-6">
      <div
        data-gsap="page-header"
        className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
      >
        <div className="flex items-start gap-3">
          <div
            className={`p-2.5 rounded-xl border ${
              isLoad
                ? "bg-amber-500/10 border-amber-500/30 text-amber-600 dark:text-amber-400"
                : "bg-sky-500/10 border-sky-500/30 text-sky-600 dark:text-sky-400"
            }`}
          >
            {isLoad ? <Truck className="h-5 w-5" /> : <LogOut className="h-5 w-5" />}
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--text-primary)]">
              {isLoad ? "Load Token — Hitachi Loading" : "OUT Token — Vehicle Exit"}
            </h1>
            <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">
              Click PRINT to issue &amp; print both Load Bill (top) and OUT Bill (bottom) together on one A4 Portrait page.
            </p>
          </div>
        </div>

        <Link
          href="/entry"
          className="fg-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold self-start sm:self-auto"
        >
          <PlusCircle className="h-3.5 w-3.5" />
          <span>New Vehicle Entry</span>
        </Link>
      </div>

      {/* Filters & Search */}
      <div
        data-gsap="fade-up"
        className="corporate-card p-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3"
      >
        <div className="relative flex-1 max-w-md">
          <Search className="h-4 w-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by vehicle last 4 digits, plate, serial, driver…"
            className="w-full corporate-input pl-9 pr-3 py-2 text-xs sm:text-sm"
          />
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg p-1 bg-[var(--bg-surface-muted)] border border-[var(--border-subtle)]">
            <button
              type="button"
              onClick={() => setFilterMode("PENDING")}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                filterMode === "PENDING"
                  ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              Awaiting {isLoad ? "Load" : "OUT"} Token
            </button>
            <button
              type="button"
              onClick={() => setFilterMode("ALL")}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                filterMode === "ALL"
                  ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              All Trips
            </button>
          </div>
          <button
            type="button"
            onClick={loadTrips}
            className="p-2 rounded-lg border border-[var(--border-strong)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)]"
            title="Refresh list"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* Trip Dispatch Table */}
      <div data-gsap="fade-up" className="corporate-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]/60 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                <th className="py-3 px-4">Entry Serial</th>
                <th className="py-3 px-4">Vehicle Number</th>
                <th className="py-3 px-4">Driver &amp; Belongs To</th>
                <th className="py-3 px-4">Payment</th>
                <th className="py-3 px-4">Linked Tokens</th>
                <th className="py-3 px-4">Entry Time (IST)</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)] text-xs">
              {loading && trips.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-[var(--text-muted)]">
                    Loading trips…
                  </td>
                </tr>
              ) : trips.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center">
                    <p className="text-sm font-medium text-[var(--text-primary)]">
                      {filterMode === "PENDING"
                        ? `No trips currently awaiting ${isLoad ? "Load" : "OUT"} Token`
                        : "No matching trips found"}
                    </p>
                    <p className="text-xs text-[var(--text-muted)] mt-1">
                      Create a new trip entry or switch to &ldquo;All Trips&rdquo; to print existing combined bills.
                    </p>
                  </td>
                </tr>
              ) : (
                trips.map((trip) => {
                  const issuing = printingKey === trip.id;

                  return (
                    <tr
                      key={trip.id}
                      className="hover:bg-[var(--bg-surface-muted)]/40 transition-colors"
                    >
                      <td className="py-3 px-4 font-mono font-semibold text-[var(--text-primary)] whitespace-nowrap">
                        #{trip.serialDisplay}
                        <span className="ml-1.5 text-[10px] font-sans px-1.5 py-0.5 rounded bg-[var(--bg-surface-muted)] text-[var(--text-muted)]">
                          Trip #{trip.tripNumber}
                        </span>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <VehiclePlateBadge number={trip.vehicleNumberFormatted} />
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-[var(--text-primary)]">{trip.belongsTo}</div>
                        <div className="text-[11px] text-[var(--text-muted)]">
                          {trip.driverName} • {trip.contactDetails}
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                            trip.paymentType === "CASH"
                              ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                              : "bg-amber-500/10 text-amber-700 dark:text-amber-400"
                          }`}
                        >
                          {trip.paymentType}
                        </span>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-1.5 font-mono text-[11px]">
                          <span
                            className={`px-2 py-0.5 rounded border ${
                              trip.loadToken
                                ? "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                                : "border-[var(--border-subtle)] text-[var(--text-muted)]"
                            }`}
                          >
                            {trip.loadToken ? trip.loadToken.tokenNumber : "No Load"}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded border ${
                              trip.outToken
                                ? "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300"
                                : "border-[var(--border-subtle)] text-[var(--text-muted)]"
                            }`}
                          >
                            {trip.outToken ? trip.outToken.tokenNumber : "No OUT"}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono text-[11px] text-[var(--text-muted)] whitespace-nowrap tabular-nums">
                        {formatISTDateTime(trip.entryAt)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          disabled={Boolean(printingKey)}
                          onClick={() => printByTripId(trip.id)}
                          className="fg-btn-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider disabled:opacity-50"
                        >
                          {issuing ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Printer className="h-3.5 w-3.5" />
                          )}
                          <span>PRINT</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <CombinedBillPrintPortal data={printData} />
    </div>
  );
}
