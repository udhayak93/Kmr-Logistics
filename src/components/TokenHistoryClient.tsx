"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Search,
  Printer,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
} from "lucide-react";
import { usePageReveal } from "@/lib/gsap-utils";
import { formatISTDateTime } from "@/lib/ist";
import { TokenPrintModal, PrintableTokenData } from "./TokenPrintModal";
import { VehiclePlateBadge } from "./VehiclePlateBadge";

interface TokenHistoryItem extends PrintableTokenData {
  tripId: string;
  vehicleId: string;
  tripSerialDisplay: string;
  tripNumber: number;
  driverName: string;
  belongsTo: string;
  printCount: number;
  lastPrintedAt: string | null;
}

export function TokenHistoryClient() {
  const revealRef = usePageReveal([]);

  const [q, setQ] = useState("");
  const [tokenType, setTokenType] = useState<"ALL" | "LOAD" | "OUT">("ALL");
  const [paymentType, setPaymentType] = useState<"ALL" | "CASH" | "CREDIT">("ALL");
  const [dateFilter, setDateFilter] = useState<string>("");
  const [page, setPage] = useState(1);

  const [items, setItems] = useState<TokenHistoryItem[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [printToken, setPrintToken] = useState<PrintableTokenData | null>(null);

  const fetchTokens = useCallback(async () => {
    setLoading(true);
    try {
      const sp = new URLSearchParams({
        page: String(page),
        pageSize: "20",
        tokenType,
        paymentType,
      });
      if (q.trim()) sp.set("q", q.trim());
      if (dateFilter) sp.set("date", dateFilter);

      const res = await fetch(`/api/tokens?${sp.toString()}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setItems(data.items || []);
        setTotal(data.pagination?.total ?? 0);
        setTotalPages(data.pagination?.totalPages ?? 1);
      }
    } finally {
      setLoading(false);
    }
  }, [page, tokenType, paymentType, q, dateFilter]);

  useEffect(() => {
    const t = setTimeout(fetchTokens, 180);
    return () => clearTimeout(t);
  }, [fetchTokens]);

  return (
    <div ref={revealRef} className="space-y-6">
      <div
        data-gsap="page-header"
        className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
      >
        <div>
          <h1 className="text-xl sm:text-2xl font-black tracking-tight text-[var(--text-primary)]">
            Token History
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">
            Complete audit log of Load and OUT tokens. Reprinting preserves original serials and timestamps.
          </p>
        </div>

        <div className="text-xs font-mono text-[var(--text-muted)]">
          Total Tokens: <strong className="text-[var(--text-primary)]">{total}</strong>
        </div>
      </div>

      {/* Filters */}
      <div
        data-gsap="fade-up"
        className="corporate-card p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3"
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
            placeholder="Search token serial, vehicle number, driver…"
            className="w-full corporate-input pl-9 pr-3 py-2 text-xs sm:text-sm"
          />
        </div>

        <select
          value={tokenType}
          onChange={(e) => {
            setPage(1);
            setTokenType(e.target.value as "ALL" | "LOAD" | "OUT");
          }}
          className="corporate-input px-3 py-2 text-xs sm:text-sm"
          aria-label="Filter by Token Type"
        >
          <option value="ALL">All Token Types</option>
          <option value="LOAD">LOAD Tokens Only</option>
          <option value="OUT">OUT Tokens Only</option>
        </select>

        <select
          value={paymentType}
          onChange={(e) => {
            setPage(1);
            setPaymentType(e.target.value as "ALL" | "CASH" | "CREDIT");
          }}
          className="corporate-input px-3 py-2 text-xs sm:text-sm"
          aria-label="Filter by Payment Type"
        >
          <option value="ALL">All Payment Types</option>
          <option value="CASH">CASH Only</option>
          <option value="CREDIT">CREDIT Only</option>
        </select>

        <div className="flex items-center gap-2">
          <input
            type="date"
            value={dateFilter}
            onChange={(e) => {
              setPage(1);
              setDateFilter(e.target.value);
            }}
            className="flex-1 corporate-input px-3 py-2 text-xs sm:text-sm"
            aria-label="Filter by IST Date"
          />
          {dateFilter && (
            <button
              type="button"
              onClick={() => {
                setPage(1);
                setDateFilter("");
              }}
              className="px-2.5 py-2 text-xs rounded-lg border border-[var(--border-strong)] hover:bg-[var(--bg-surface-muted)]"
            >
              All
            </button>
          )}
          <button
            type="button"
            onClick={fetchTokens}
            className="p-2 rounded-lg border border-[var(--border-strong)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)]"
            title="Refresh"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* Table */}
      <div data-gsap="fade-up" className="corporate-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]/60 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                <th className="py-3 px-4">Token Serial</th>
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4">Vehicle Number</th>
                <th className="py-3 px-4">Trip Ref</th>
                <th className="py-3 px-4">Payment</th>
                <th className="py-3 px-4">Created (IST)</th>
                <th className="py-3 px-4 text-center">Prints</th>
                <th className="py-3 px-4 text-right">Reprint</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)] text-xs">
              {loading && items.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-[var(--text-muted)]">
                    Loading token history…
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-[var(--text-muted)]">
                    No tokens match the selected filters.
                  </td>
                </tr>
              ) : (
                items.map((tk) => (
                  <tr
                    key={tk.id}
                    className="hover:bg-[var(--bg-surface-muted)]/40 transition-colors"
                  >
                    <td className="py-3 px-4 font-mono font-bold text-[var(--text-primary)] whitespace-nowrap">
                      {tk.tokenNumber}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded text-[11px] font-bold tracking-wider ${
                          tk.tokenType === "LOAD"
                            ? "bg-amber-500/10 text-amber-700 dark:text-amber-300"
                            : "bg-sky-500/10 text-sky-700 dark:text-sky-300"
                        }`}
                      >
                        {tk.tokenType}
                      </span>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <VehiclePlateBadge number={tk.vehicleNumberFormatted} />
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className="font-mono text-[var(--text-secondary)]">
                        #{tk.tripSerialDisplay}
                      </span>
                      <span className="ml-1.5 text-[11px] text-[var(--text-muted)]">
                        (Trip {tk.tripNumber})
                      </span>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                          tk.paymentType === "CASH"
                            ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                            : "bg-amber-500/10 text-amber-700 dark:text-amber-400"
                        }`}
                      >
                        {tk.paymentType}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-[var(--text-muted)] whitespace-nowrap tabular-nums">
                      {formatISTDateTime(tk.createdAt)}
                    </td>
                    <td className="py-3 px-4 text-center font-mono text-[var(--text-secondary)] tabular-nums">
                      {tk.printCount}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setPrintToken(tk)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] transition-colors"
                      >
                        <Printer className="h-3.5 w-3.5" />
                        <span>Reprint</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="px-4 py-3 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs text-[var(--text-muted)]">
          <span>
            Page {page} of {totalPages}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="p-1.5 rounded-lg border border-[var(--border-strong)] disabled:opacity-40 hover:bg-[var(--bg-surface-muted)]"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="p-1.5 rounded-lg border border-[var(--border-strong)] disabled:opacity-40 hover:bg-[var(--bg-surface-muted)]"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      <TokenPrintModal
        token={printToken}
        isReprint={true}
        onClose={() => setPrintToken(null)}
        onPrinted={(updated) => {
          setItems((prev) =>
            prev.map((item) =>
              item.id === updated.id
                ? { ...item, printCount: updated.printCount ?? item.printCount + 1 }
                : item
            )
          );
        }}
      />
    </div>
  );
}
