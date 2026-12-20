"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Search,
  Plus,
  Edit3,
  History,
  X,
  ChevronLeft,
  ChevronRight,
  Truck,
  Printer,
  AlertCircle,
  Loader2,
} from "lucide-react";
import { STATE_PREFIXES } from "@/lib/vehicle";
import { formatINR, formatISTDateTime } from "@/lib/ist";
import { usePageReveal } from "@/lib/gsap-utils";
import { TokenPrintModal, PrintableTokenData } from "./TokenPrintModal";

interface VehicleItem {
  id: string;
  stateCode: string;
  rtoCode: string;
  seriesCode: string;
  lastFour: string;
  vehicleNumberFormatted: string;
  driverName: string;
  contactDetails: string;
  belongsTo: string;
  totalTrips: number;
  lastVisitAt: string | null;
}

interface VehicleDetailData {
  vehicle: VehicleItem;
  summary: {
    totalTrips: number;
    totalCashPaid: number;
    totalCreditPending: number;
    totalBilled: number;
  };
  history: Array<{
    id: string;
    serialDisplay: string;
    tripNumber: number;
    driverName: string;
    contactDetails: string;
    belongsTo: string;
    paymentType: "CASH" | "CREDIT";
    amount: number;
    status: string;
    entryAt: string;
    loadToken: PrintableTokenData | null;
    outToken: PrintableTokenData | null;
  }>;
}

function VehiclesInner() {
  const searchParams = useSearchParams();
  const initialId = searchParams.get("id");
  const revealRef = usePageReveal([]);

  const [q, setQ] = useState("");
  const [stateFilter, setStateFilter] = useState("ALL");
  const [sortBy, setSortBy] = useState<"lastVisitAt" | "totalTrips" | "vehicleNumberFormatted">(
    "lastVisitAt"
  );
  const [page, setPage] = useState(1);

  const [items, setItems] = useState<VehicleItem[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);

  // Create / Edit modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState<VehicleItem | null>(null);
  const [stateCode, setStateCode] = useState("TN");
  const [rtoCode, setRtoCode] = useState("");
  const [seriesCode, setSeriesCode] = useState("");
  const [lastFour, setLastFour] = useState("");
  const [driverName, setDriverName] = useState("");
  const [contactDetails, setContactDetails] = useState("");
  const [belongsTo, setBelongsTo] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // History drawer
  const [historyData, setHistoryData] = useState<VehicleDetailData | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [printToken, setPrintToken] = useState<PrintableTokenData | null>(null);

  const fetchVehicles = useCallback(async () => {
    setLoading(true);
    try {
      const sp = new URLSearchParams({
        page: String(page),
        pageSize: "20",
        sortBy,
        sortDir: sortBy === "vehicleNumberFormatted" ? "asc" : "desc",
      });
      if (q.trim()) sp.set("q", q.trim());
      if (stateFilter !== "ALL") sp.set("state", stateFilter);

      const res = await fetch(`/api/vehicles?${sp.toString()}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setItems(data.items || []);
        setTotal(data.pagination?.total ?? 0);
        setTotalPages(data.pagination?.totalPages ?? 1);
      }
    } finally {
      setLoading(false);
    }
  }, [page, q, stateFilter, sortBy]);

  useEffect(() => {
    const t = setTimeout(fetchVehicles, 180);
    return () => clearTimeout(t);
  }, [fetchVehicles]);

  const openHistory = useCallback(async (id: string) => {
    setHistoryLoading(true);
    try {
      const res = await fetch(`/api/vehicles/${id}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setHistoryData(data);
      }
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialId) {
      const t = setTimeout(() => {
        void openHistory(initialId);
      }, 0);
      return () => clearTimeout(t);
    }
  }, [initialId, openHistory]);

  const openCreateModal = () => {
    setEditingVehicle(null);
    setStateCode("TN");
    setRtoCode("");
    setSeriesCode("");
    setLastFour("");
    setDriverName("");
    setContactDetails("");
    setBelongsTo("");
    setFormError(null);
    setFormOpen(true);
  };

  const openEditModal = (v: VehicleItem) => {
    setEditingVehicle(v);
    setStateCode(v.stateCode);
    setRtoCode(v.rtoCode);
    setSeriesCode(v.seriesCode);
    setLastFour(v.lastFour);
    setDriverName(v.driverName);
    setContactDetails(v.contactDetails);
    setBelongsTo(v.belongsTo);
    setFormError(null);
    setFormOpen(true);
  };

  const handleSaveVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      const url = editingVehicle ? `/api/vehicles/${editingVehicle.id}` : "/api/vehicles";
      const method = editingVehicle ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          stateCode,
          rtoCode,
          seriesCode,
          lastFour,
          driverName,
          contactDetails,
          belongsTo,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to save vehicle");
      }
      setFormOpen(false);
      fetchVehicles();
      if (historyData && editingVehicle && historyData.vehicle.id === editingVehicle.id) {
        openHistory(editingVehicle.id);
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to save vehicle");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div ref={revealRef} className="space-y-6">
      <div
        data-gsap="page-header"
        className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
      >
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            Vehicle Management
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">
            Master vehicle registry ({total} vehicles) with deduplicated plates and complete trip logs.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400 transition-colors self-start sm:self-auto"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Register Vehicle</span>
        </button>
      </div>

      {/* Filters */}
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
            placeholder="Search plate, last 4 digits, driver, contact, owner…"
            className="w-full corporate-input pl-9 pr-3 py-2 text-xs sm:text-sm"
          />
        </div>

        <select
          value={stateFilter}
          onChange={(e) => {
            setPage(1);
            setStateFilter(e.target.value);
          }}
          className="corporate-input px-3 py-2 text-xs sm:text-sm"
          aria-label="Filter by State"
        >
          <option value="ALL">All States</option>
          {STATE_PREFIXES.map((s) => (
            <option key={s.code} value={s.code}>
              {s.name}
            </option>
          ))}
        </select>

        <select
          value={sortBy}
          onChange={(e) =>
            setSortBy(
              e.target.value as "lastVisitAt" | "totalTrips" | "vehicleNumberFormatted"
            )
          }
          className="corporate-input px-3 py-2 text-xs sm:text-sm"
          aria-label="Sort Vehicles"
        >
          <option value="lastVisitAt">Sort: Latest Visit</option>
          <option value="totalTrips">Sort: Highest Trips</option>
          <option value="vehicleNumberFormatted">Sort: Vehicle Number (A–Z)</option>
        </select>
      </div>

      {/* Table */}
      <div data-gsap="fade-up" className="corporate-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]/60 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                <th className="py-3 px-4">Vehicle Number</th>
                <th className="py-3 px-4">Driver Name</th>
                <th className="py-3 px-4">Contact</th>
                <th className="py-3 px-4">Belongs To</th>
                <th className="py-3 px-4 text-center">Total Trips</th>
                <th className="py-3 px-4">Last Visit (IST)</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)] text-xs">
              {loading && items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-[var(--text-muted)]">
                    Loading vehicles…
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-[var(--text-muted)]">
                    No vehicles found. Register one or create a New Vehicle Entry.
                  </td>
                </tr>
              ) : (
                items.map((v) => (
                  <tr
                    key={v.id}
                    className="hover:bg-[var(--bg-surface-muted)]/40 transition-colors"
                  >
                    <td className="py-3 px-4 font-mono font-bold text-sm text-[var(--text-primary)] whitespace-nowrap">
                      {v.vehicleNumberFormatted}
                    </td>
                    <td className="py-3 px-4 font-medium text-[var(--text-primary)]">
                      {v.driverName}
                    </td>
                    <td className="py-3 px-4 font-mono text-[var(--text-secondary)] whitespace-nowrap">
                      {v.contactDetails}
                    </td>
                    <td className="py-3 px-4 text-[var(--text-secondary)]">{v.belongsTo}</td>
                    <td className="py-3 px-4 text-center">
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-900 text-white dark:bg-sky-500/20 dark:text-sky-300 tabular-nums">
                        {v.totalTrips}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-[var(--text-muted)] whitespace-nowrap">
                      {v.lastVisitAt ? formatISTDateTime(v.lastVisitAt) : "Not visited yet"}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                      <button
                        type="button"
                        onClick={() => openHistory(v.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-[var(--border-strong)] hover:bg-[var(--bg-surface-muted)]"
                      >
                        <History className="h-3.5 w-3.5" />
                        <span>History</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(v)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-[var(--border-strong)] hover:bg-[var(--bg-surface-muted)]"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>Edit</span>
                      </button>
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

      {/* Register / Edit Vehicle Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-lg corporate-card overflow-hidden bg-[var(--bg-surface)]">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-subtle)]">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                {editingVehicle ? `Edit ${editingVehicle.vehicleNumberFormatted}` : "Register New Vehicle"}
              </h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="p-1 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-surface-muted)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveVehicle} className="p-5 space-y-4">
              {formError && (
                <div className="flex items-start gap-2 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-300">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="grid grid-cols-12 gap-2">
                <div className="col-span-3">
                  <label className="block text-[10px] font-semibold uppercase text-[var(--text-muted)] mb-1">
                    State
                  </label>
                  <select
                    value={stateCode}
                    onChange={(e) => setStateCode(e.target.value)}
                    className="w-full corporate-input px-2 py-2 text-xs font-mono font-bold"
                  >
                    {STATE_PREFIXES.map((s) => (
                      <option key={s.code} value={s.code}>
                        {s.code}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-span-3">
                  <label className="block text-[10px] font-semibold uppercase text-[var(--text-muted)] mb-1">
                    RTO
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={2}
                    value={rtoCode}
                    onChange={(e) => setRtoCode(e.target.value.toUpperCase())}
                    placeholder="20"
                    className="w-full corporate-input px-2 py-2 text-center text-xs font-mono font-bold"
                  />
                </div>
                <div className="col-span-3">
                  <label className="block text-[10px] font-semibold uppercase text-[var(--text-muted)] mb-1">
                    Series
                  </label>
                  <input
                    type="text"
                    maxLength={3}
                    value={seriesCode}
                    onChange={(e) => setSeriesCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, ""))}
                    placeholder="AB"
                    className="w-full corporate-input px-2 py-2 text-center text-xs font-mono font-bold"
                  />
                </div>
                <div className="col-span-3">
                  <label className="block text-[10px] font-semibold uppercase text-[var(--text-muted)] mb-1">
                    Last 4
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={4}
                    value={lastFour}
                    onChange={(e) => setLastFour(e.target.value.replace(/[^0-9]/g, ""))}
                    placeholder="4567"
                    className="w-full corporate-input px-2 py-2 text-center text-xs font-mono font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                  Driver Name
                </label>
                <input
                  type="text"
                  required
                  value={driverName}
                  onChange={(e) => setDriverName(e.target.value)}
                  className="w-full corporate-input px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                  Contact Details
                </label>
                <input
                  type="text"
                  required
                  value={contactDetails}
                  onChange={(e) => setContactDetails(e.target.value)}
                  className="w-full corporate-input px-3 py-2 text-sm font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                  Belongs To (Company / Owner)
                </label>
                <input
                  type="text"
                  required
                  value={belongsTo}
                  onChange={(e) => setBelongsTo(e.target.value)}
                  className="w-full corporate-input px-3 py-2 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="px-3.5 py-2 rounded-lg text-xs font-medium border border-[var(--border-strong)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-slate-900 text-white dark:bg-sky-500 dark:text-slate-950 disabled:opacity-50"
                >
                  {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>{editingVehicle ? "Save Changes" : "Register Vehicle"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Vehicle Trip History Slide-Over Drawer */}
      {(historyLoading || historyData) && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/60 backdrop-blur-xs">
          <div className="w-full max-w-2xl bg-[var(--bg-surface)] h-full shadow-2xl border-l border-[var(--border-subtle)] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border-subtle)]">
              <div className="flex items-center gap-3">
                <Truck className="h-5 w-5 text-amber-500" />
                <div>
                  <h3 className="text-base font-bold font-mono text-[var(--text-primary)]">
                    {historyData?.vehicle.vehicleNumberFormatted || "Loading…"}
                  </h3>
                  {historyData && (
                    <p className="text-xs text-[var(--text-muted)]">
                      {historyData.vehicle.belongsTo} • Driver: {historyData.vehicle.driverName}
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setHistoryData(null)}
                className="p-2 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-surface-muted)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {historyLoading || !historyData ? (
              <div className="flex-1 flex items-center justify-center text-xs text-[var(--text-muted)]">
                Loading vehicle trip history…
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto p-6 space-y-5">
                <div className="grid grid-cols-3 gap-3">
                  <div className="corporate-card p-3.5">
                    <div className="text-[11px] uppercase font-semibold text-[var(--text-muted)]">
                      Total Trips
                    </div>
                    <div className="text-xl font-bold font-mono mt-1">
                      {historyData.summary.totalTrips}
                    </div>
                  </div>
                  <div className="corporate-card p-3.5">
                    <div className="text-[11px] uppercase font-semibold text-[var(--text-muted)]">
                      Cash Paid
                    </div>
                    <div className="text-xl font-bold font-mono text-emerald-600 dark:text-emerald-400 mt-1">
                      {formatINR(historyData.summary.totalCashPaid)}
                    </div>
                  </div>
                  <div className="corporate-card p-3.5">
                    <div className="text-[11px] uppercase font-semibold text-[var(--text-muted)]">
                      Credit Pending
                    </div>
                    <div className="text-xl font-bold font-mono text-amber-600 dark:text-amber-400 mt-1">
                      {formatINR(historyData.summary.totalCreditPending)}
                    </div>
                  </div>
                </div>

                <div className="space-y-3">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Complete Trip Timeline ({historyData.history.length})
                  </h4>
                  {historyData.history.length === 0 ? (
                    <p className="text-xs text-[var(--text-muted)]">
                      No trips recorded for this vehicle yet.
                    </p>
                  ) : (
                    historyData.history.map((tr) => (
                      <div key={tr.id} className="corporate-card p-4 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 rounded bg-slate-900 text-white dark:bg-sky-500/20 dark:text-sky-300 text-xs font-bold">
                              Trip #{tr.tripNumber}
                            </span>
                            <span className="font-mono text-xs text-[var(--text-muted)]">
                              Serial #{tr.serialDisplay}
                            </span>
                          </div>
                          <span className="font-mono text-[11px] text-[var(--text-muted)]">
                            {formatISTDateTime(tr.entryAt)}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="text-[var(--text-secondary)]">
                            Driver: <strong className="text-[var(--text-primary)]">{tr.driverName}</strong>{" "}
                            ({tr.contactDetails})
                          </div>
                          <div className="flex items-center gap-2">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                                tr.paymentType === "CASH"
                                  ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                                  : "bg-amber-500/10 text-amber-700 dark:text-amber-400"
                              }`}
                            >
                              {tr.paymentType}
                            </span>
                            {tr.amount > 0 && (
                              <span className="font-mono font-semibold">{formatINR(tr.amount)}</span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 pt-1">
                          {tr.loadToken && (
                            <button
                              type="button"
                              onClick={() => setPrintToken(tr.loadToken)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-mono font-semibold border border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                            >
                              <Printer className="h-3 w-3" />
                              <span>{tr.loadToken.tokenNumber} (LOAD)</span>
                            </button>
                          )}
                          {tr.outToken && (
                            <button
                              type="button"
                              onClick={() => setPrintToken(tr.outToken)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-mono font-semibold border border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300"
                            >
                              <Printer className="h-3 w-3" />
                              <span>{tr.outToken.tokenNumber} (OUT)</span>
                            </button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <TokenPrintModal
        token={printToken}
        isReprint={true}
        onClose={() => setPrintToken(null)}
      />
    </div>
  );
}

export function VehiclesClient() {
  return (
    <Suspense fallback={<div className="text-xs text-[var(--text-muted)]">Loading vehicles…</div>}>
      <VehiclesInner />
    </Suspense>
  );
}
