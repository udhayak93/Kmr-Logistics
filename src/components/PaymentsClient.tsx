"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Search,
  IndianRupee,
  ClockAlert,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  X,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { formatINR, formatISTDateTime } from "@/lib/ist";
import { usePageReveal } from "@/lib/gsap-utils";
import { VehiclePlateBadge } from "./VehiclePlateBadge";

interface PaymentItem {
  id: string;
  tripId: string;
  vehicleId: string;
  customerId: string | null;
  paymentType: "CASH" | "CREDIT";
  amount: number;
  paidAmount: number;
  pendingAmount: number;
  status: "PAID" | "PENDING" | "PARTIAL";
  paidAt: string | null;
  referenceNo: string;
  notes: string;
  serialDisplay: string;
  tripNumber: number;
  vehicleNumberFormatted: string;
  driverName: string;
  belongsTo: string;
  entryAt: string;
}

interface BreakdownCustomer {
  customerId: string;
  customerName: string;
  tripCount: number;
  cashPaid: number;
  creditPending: number;
}

interface BreakdownVehicle {
  vehicleId: string;
  vehicleNumberFormatted: string;
  belongsTo: string;
  tripCount: number;
  cashPaid: number;
  creditPending: number;
}

function PaymentsInner() {
  const searchParams = useSearchParams();
  const revealRef = usePageReveal([]);

  const [tab, setTab] = useState<"LEDGER" | "VEHICLES" | "CUSTOMERS">("LEDGER");
  const [q, setQ] = useState("");
  const [paymentType, setPaymentType] = useState<"ALL" | "CASH" | "CREDIT">("ALL");
  const [status, setStatus] = useState<"ALL" | "PAID" | "PENDING" | "PARTIAL">(
    (searchParams.get("status") as "PENDING") || "ALL"
  );
  const [vehicleIdFilter, setVehicleIdFilter] = useState("");
  const [customerIdFilter, setCustomerIdFilter] = useState("");
  const [page, setPage] = useState(1);

  const [summary, setSummary] = useState({
    totalCashReceived: 0,
    totalCreditCollected: 0,
    totalCreditPending: 0,
    cashCount: 0,
    creditCount: 0,
    pendingCreditCount: 0,
  });
  const [items, setItems] = useState<PaymentItem[]>([]);
  const [customerBreakdown, setCustomerBreakdown] = useState<BreakdownCustomer[]>([]);
  const [vehicleBreakdown, setVehicleBreakdown] = useState<BreakdownVehicle[]>([]);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);

  // Settle / Edit modal
  const [editing, setEditing] = useState<PaymentItem | null>(null);
  const [editAmount, setEditAmount] = useState("0");
  const [editPaidAmount, setEditPaidAmount] = useState("0");
  const [editType, setEditType] = useState<"CASH" | "CREDIT">("CREDIT");
  const [editRef, setEditRef] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const fetchPayments = useCallback(async () => {
    setLoading(true);
    try {
      const sp = new URLSearchParams({
        page: String(page),
        pageSize: "20",
        paymentType,
        status,
      });
      if (q.trim()) sp.set("q", q.trim());
      if (vehicleIdFilter) sp.set("vehicleId", vehicleIdFilter);
      if (customerIdFilter) sp.set("customerId", customerIdFilter);

      const res = await fetch(`/api/payments?${sp.toString()}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setSummary(data.summary);
        setItems(data.items || []);
        setCustomerBreakdown(data.customerBreakdown || []);
        setVehicleBreakdown(data.vehicleBreakdown || []);
        setTotalPages(data.pagination?.totalPages ?? 1);
      }
    } finally {
      setLoading(false);
    }
  }, [page, paymentType, status, q, vehicleIdFilter, customerIdFilter]);

  useEffect(() => {
    const t = setTimeout(fetchPayments, 180);
    return () => clearTimeout(t);
  }, [fetchPayments]);

  const openEdit = (p: PaymentItem) => {
    setEditing(p);
    setEditAmount(String(p.amount));
    setEditPaidAmount(String(p.paidAmount));
    setEditType(p.paymentType);
    setEditRef(p.referenceNo || "");
    setEditNotes(p.notes || "");
  };

  const handleSavePayment = async (markPaid: boolean) => {
    if (!editing) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/payments/${editing.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: Number(editAmount || 0),
          paidAmount: markPaid ? Number(editAmount || 0) : Number(editPaidAmount || 0),
          paymentType: editType,
          referenceNo: editRef,
          notes: editNotes,
          markPaid,
        }),
      });
      if (res.ok) {
        setEditing(null);
        fetchPayments();
      }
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
          <h1 className="text-xl sm:text-2xl font-black tracking-tight text-[var(--text-primary)]">
            Payments &amp; Ledger
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">
            One unique payment record per trip. Track CASH collections and settle pending CREDIT balances.
          </p>
        </div>

        <button
          type="button"
          onClick={fetchPayments}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-[var(--border-strong)] bg-[var(--bg-surface)] self-start sm:self-auto"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div data-gsap="kpi-card" className="corporate-card kpi-card-hover p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Total CASH Received
            </span>
            <span className="p-2 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <IndianRupee className="h-4 w-4" />
            </span>
          </div>
          <div className="text-2xl font-bold font-mono text-emerald-600 dark:text-emerald-400 mt-2 tabular-nums">
            {formatINR(summary.totalCashReceived)}
          </div>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            Across {summary.cashCount} CASH trips
          </p>
        </div>

        <div data-gsap="kpi-card" className="corporate-card kpi-card-hover p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Total CREDIT Pending
            </span>
            <span className="p-2 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
              <ClockAlert className="h-4 w-4" />
            </span>
          </div>
          <div className="text-2xl font-bold font-mono text-amber-600 dark:text-amber-400 mt-2 tabular-nums">
            {formatINR(summary.totalCreditPending)}
          </div>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            {summary.pendingCreditCount} pending credit trips
          </p>
        </div>

        <div data-gsap="kpi-card" className="corporate-card kpi-card-hover p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              CREDIT Settled
            </span>
            <span className="p-2 rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-400">
              <CheckCircle2 className="h-4 w-4" />
            </span>
          </div>
          <div className="text-2xl font-bold font-mono text-[var(--text-primary)] mt-2 tabular-nums">
            {formatINR(summary.totalCreditCollected)}
          </div>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            Out of {summary.creditCount} total CREDIT trips
          </p>
        </div>
      </div>

      {/* View Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg p-1 bg-[var(--bg-surface-muted)] border border-[var(--border-subtle)]">
          {(
            [
              { id: "LEDGER", label: "Trip Payment Ledger" },
              { id: "VEHICLES", label: "Vehicle-wise Summary" },
              { id: "CUSTOMERS", label: "Customer-wise Summary" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                tab === t.id
                  ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {(vehicleIdFilter || customerIdFilter) && (
          <button
            type="button"
            onClick={() => {
              setVehicleIdFilter("");
              setCustomerIdFilter("");
            }}
            className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline"
          >
            Clear Vehicle/Customer Filter ×
          </button>
        )}
      </div>

      {tab === "LEDGER" && (
        <>
          <div
            data-gsap="fade-up"
            className="corporate-card p-4 grid grid-cols-1 sm:grid-cols-3 gap-3"
          >
            <div className="relative">
              <Search className="h-4 w-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={q}
                onChange={(e) => {
                  setPage(1);
                  setQ(e.target.value);
                }}
                placeholder="Search plate, serial, customer, ref…"
                className="w-full corporate-input pl-9 pr-3 py-2 text-xs sm:text-sm"
              />
            </div>

            <select
              value={paymentType}
              onChange={(e) => {
                setPage(1);
                setPaymentType(e.target.value as "ALL" | "CASH" | "CREDIT");
              }}
              className="corporate-input px-3 py-2 text-xs sm:text-sm"
            >
              <option value="ALL">All Types (CASH &amp; CREDIT)</option>
              <option value="CASH">CASH Only</option>
              <option value="CREDIT">CREDIT Only</option>
            </select>

            <select
              value={status}
              onChange={(e) => {
                setPage(1);
                setStatus(e.target.value as "ALL" | "PAID" | "PENDING" | "PARTIAL");
              }}
              className="corporate-input px-3 py-2 text-xs sm:text-sm"
            >
              <option value="ALL">All Statuses</option>
              <option value="PENDING">Pending Only</option>
              <option value="PARTIAL">Partial Only</option>
              <option value="PAID">Paid Only</option>
            </select>
          </div>

          <div data-gsap="fade-up" className="corporate-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]/60 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    <th className="py-3 px-4">Serial</th>
                    <th className="py-3 px-4">Vehicle</th>
                    <th className="py-3 px-4">Customer / Driver</th>
                    <th className="py-3 px-4">Type</th>
                    <th className="py-3 px-4 text-right">Amount</th>
                    <th className="py-3 px-4 text-right">Paid</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Date (IST)</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)] text-xs">
                  {loading && items.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-12 text-center text-[var(--text-muted)]">
                        Loading payment records…
                      </td>
                    </tr>
                  ) : items.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-12 text-center text-[var(--text-muted)]">
                        No payment records found.
                      </td>
                    </tr>
                  ) : (
                    items.map((p) => (
                      <tr
                        key={p.id}
                        className="hover:bg-[var(--bg-surface-muted)]/40 transition-colors"
                      >
                        <td className="py-3 px-4 font-mono font-semibold whitespace-nowrap">
                          #{p.serialDisplay}
                          <span className="ml-1 text-[10px] text-[var(--text-muted)]">
                            (T{p.tripNumber})
                          </span>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <VehiclePlateBadge number={p.vehicleNumberFormatted} />
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-[var(--text-primary)]">{p.belongsTo}</div>
                          <div className="text-[11px] text-[var(--text-muted)]">{p.driverName}</div>
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                              p.paymentType === "CASH"
                                ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                                : "bg-amber-500/10 text-amber-700 dark:text-amber-400"
                            }`}
                          >
                            {p.paymentType}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums">
                          {formatINR(p.amount)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">
                          {formatINR(p.paidAmount)}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                              p.status === "PAID"
                                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                : p.status === "PARTIAL"
                                  ? "bg-sky-500/15 text-sky-700 dark:text-sky-300"
                                  : "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                            }`}
                          >
                            {p.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-mono text-[11px] text-[var(--text-muted)] whitespace-nowrap">
                          {formatISTDateTime(p.paidAt || p.entryAt)}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => openEdit(p)}
                            className="px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-[var(--border-strong)] hover:bg-[var(--bg-surface-muted)]"
                          >
                            {p.status === "PAID" ? "Details" : "Settle"}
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
        </>
      )}

      {tab === "VEHICLES" && (
        <div className="corporate-card overflow-hidden">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]/60 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                <th className="py-3 px-4">Vehicle Number</th>
                <th className="py-3 px-4">Belongs To</th>
                <th className="py-3 px-4 text-center">Trips</th>
                <th className="py-3 px-4 text-right">Cash Paid</th>
                <th className="py-3 px-4 text-right">Credit Pending</th>
                <th className="py-3 px-4 text-right">Ledger</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)] text-xs">
              {vehicleBreakdown.map((v) => (
                <tr key={v.vehicleId} className="hover:bg-[var(--bg-surface-muted)]/40">
                  <td className="py-3 px-4 font-mono font-bold text-sm">
                    {v.vehicleNumberFormatted}
                  </td>
                  <td className="py-3 px-4">{v.belongsTo}</td>
                  <td className="py-3 px-4 text-center font-mono">{v.tripCount}</td>
                  <td className="py-3 px-4 text-right font-mono text-emerald-600 dark:text-emerald-400">
                    {formatINR(v.cashPaid)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-amber-600 dark:text-amber-400">
                    {formatINR(v.creditPending)}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => {
                        setVehicleIdFilter(v.vehicleId);
                        setCustomerIdFilter("");
                        setPage(1);
                        setTab("LEDGER");
                      }}
                      className="text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline"
                    >
                      View Trips →
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "CUSTOMERS" && (
        <div className="corporate-card overflow-hidden">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]/60 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                <th className="py-3 px-4">Customer / Owner</th>
                <th className="py-3 px-4 text-center">Trips</th>
                <th className="py-3 px-4 text-right">Cash Paid</th>
                <th className="py-3 px-4 text-right">Credit Pending</th>
                <th className="py-3 px-4 text-right">Ledger</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)] text-xs">
              {customerBreakdown.map((c) => (
                <tr key={c.customerId} className="hover:bg-[var(--bg-surface-muted)]/40">
                  <td className="py-3 px-4 font-semibold">{c.customerName}</td>
                  <td className="py-3 px-4 text-center font-mono">{c.tripCount}</td>
                  <td className="py-3 px-4 text-right font-mono text-emerald-600 dark:text-emerald-400">
                    {formatINR(c.cashPaid)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-amber-600 dark:text-amber-400">
                    {formatINR(c.creditPending)}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => {
                        setCustomerIdFilter(c.customerId);
                        setVehicleIdFilter("");
                        setPage(1);
                        setTab("LEDGER");
                      }}
                      className="text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline"
                    >
                      View Trips →
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Settle / Update Payment Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-md corporate-card overflow-hidden bg-[var(--bg-surface)]">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-subtle)]">
              <div>
                <h3 className="text-sm font-semibold">
                  Trip #{editing.serialDisplay} • {editing.vehicleNumberFormatted}
                </h3>
                <p className="text-xs text-[var(--text-muted)]">{editing.belongsTo}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="p-1 rounded-lg text-[var(--text-muted)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Payment Type</label>
                  <select
                    value={editType}
                    onChange={(e) => setEditType(e.target.value as "CASH" | "CREDIT")}
                    className="w-full corporate-input px-3 py-2 text-sm"
                  >
                    <option value="CASH">CASH</option>
                    <option value="CREDIT">CREDIT</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Trip Amount (₹)</label>
                  <input
                    type="number"
                    min="0"
                    value={editAmount}
                    onChange={(e) => setEditAmount(e.target.value)}
                    className="w-full corporate-input px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Paid Amount (₹)</label>
                <input
                  type="number"
                  min="0"
                  value={editPaidAmount}
                  onChange={(e) => setEditPaidAmount(e.target.value)}
                  className="w-full corporate-input px-3 py-2 text-sm font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Reference / Receipt No.</label>
                <input
                  type="text"
                  value={editRef}
                  onChange={(e) => setEditRef(e.target.value)}
                  placeholder="Optional UPI / Cash receipt ref"
                  className="w-full corporate-input px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Notes</label>
                <input
                  type="text"
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="Optional settlement note"
                  className="w-full corporate-input px-3 py-2 text-sm"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => handleSavePayment(false)}
                  disabled={saving}
                  className="px-3.5 py-2 rounded-lg text-xs font-semibold border border-[var(--border-strong)]"
                >
                  Save Update
                </button>
                <button
                  type="button"
                  onClick={() => handleSavePayment(true)}
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-500"
                >
                  {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>Mark Fully Paid</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function PaymentsClient() {
  return (
    <Suspense fallback={<div className="text-xs text-[var(--text-muted)]">Loading payments…</div>}>
      <PaymentsInner />
    </Suspense>
  );
}
