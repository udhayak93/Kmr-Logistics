"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Search,
  Plus,
  Edit3,
  Building2,
  X,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
  Loader2,
  Eye,
} from "lucide-react";
import { formatINR, formatISTDateTime } from "@/lib/ist";
import { usePageReveal } from "@/lib/gsap-utils";

interface CustomerItem {
  id: string;
  name: string;
  contactPhone: string;
  companyType: string;
  address: string;
  notes: string;
  vehicleCount: number;
  tripCount: number;
  totalCashPaid: number;
  totalCreditPending: number;
}

interface CustomerDetail {
  customer: CustomerItem;
  summary: {
    vehicleCount: number;
    cashPaid: number;
    creditPending: number;
    creditSettled: number;
  };
  vehicles: Array<{
    id: string;
    vehicleNumberFormatted: string;
    driverName: string;
    totalTrips: number;
  }>;
  recentTrips: Array<{
    id: string;
    serialDisplay: string;
    vehicleNumberFormatted: string;
    tripNumber: number;
    paymentType: string;
    amount: number;
    entryAt: string;
  }>;
}

export function CustomersClient() {
  const revealRef = usePageReveal([]);
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<CustomerItem[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<CustomerItem | null>(null);
  const [name, setName] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [companyType, setCompanyType] = useState<"COMPANY" | "OWNER">("COMPANY");
  const [address, setAddress] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [detail, setDetail] = useState<CustomerDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const fetchCustomers = useCallback(async () => {
    setLoading(true);
    try {
      const sp = new URLSearchParams({ page: String(page), pageSize: "20" });
      if (q.trim()) sp.set("q", q.trim());
      const res = await fetch(`/api/customers?${sp.toString()}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setItems(data.items || []);
        setTotal(data.pagination?.total ?? 0);
        setTotalPages(data.pagination?.totalPages ?? 1);
      }
    } finally {
      setLoading(false);
    }
  }, [page, q]);

  useEffect(() => {
    const t = setTimeout(fetchCustomers, 180);
    return () => clearTimeout(t);
  }, [fetchCustomers]);

  const openDetail = async (id: string) => {
    setDetailLoading(true);
    try {
      const res = await fetch(`/api/customers/${id}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setDetail(data);
      }
    } finally {
      setDetailLoading(false);
    }
  };

  const openModal = (cust?: CustomerItem) => {
    if (cust) {
      setEditing(cust);
      setName(cust.name);
      setContactPhone(cust.contactPhone);
      setCompanyType(cust.companyType === "OWNER" ? "OWNER" : "COMPANY");
      setAddress(cust.address);
      setNotes(cust.notes);
    } else {
      setEditing(null);
      setName("");
      setContactPhone("");
      setCompanyType("COMPANY");
      setAddress("");
      setNotes("");
    }
    setFormError(null);
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    try {
      const url = editing ? `/api/customers/${editing.id}` : "/api/customers";
      const method = editing ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, contactPhone, companyType, address, notes }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save customer");
      setFormOpen(false);
      fetchCustomers();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to save customer");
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
            Customer Management
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">
            Company &amp; fleet owner accounts ({total}) linked to vehicle trips and credit ledgers.
          </p>
        </div>

        <button
          type="button"
          onClick={() => openModal()}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400 transition-colors self-start sm:self-auto"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Add Customer</span>
        </button>
      </div>

      <div data-gsap="fade-up" className="corporate-card p-4">
        <div className="relative max-w-md">
          <Search className="h-4 w-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={q}
            onChange={(e) => {
              setPage(1);
              setQ(e.target.value);
            }}
            placeholder="Search company or owner name, contact phone…"
            className="w-full corporate-input pl-9 pr-3 py-2 text-xs sm:text-sm"
          />
        </div>
      </div>

      <div data-gsap="fade-up" className="corporate-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]/60 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                <th className="py-3 px-4">Company / Owner</th>
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4">Contact</th>
                <th className="py-3 px-4 text-center">Vehicles</th>
                <th className="py-3 px-4 text-center">Trips</th>
                <th className="py-3 px-4 text-right">Cash Paid</th>
                <th className="py-3 px-4 text-right">Credit Pending</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)] text-xs">
              {loading && items.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-[var(--text-muted)]">
                    Loading customers…
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-[var(--text-muted)]">
                    No customers found. Customers are created automatically from New Vehicle Entries too.
                  </td>
                </tr>
              ) : (
                items.map((c) => (
                  <tr
                    key={c.id}
                    className="hover:bg-[var(--bg-surface-muted)]/40 transition-colors"
                  >
                    <td className="py-3 px-4 font-semibold text-[var(--text-primary)]">{c.name}</td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded bg-[var(--bg-surface-muted)] text-[10px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                        {c.companyType}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-[var(--text-secondary)]">
                      {c.contactPhone || "—"}
                    </td>
                    <td className="py-3 px-4 text-center font-mono">{c.vehicleCount}</td>
                    <td className="py-3 px-4 text-center font-mono font-bold">{c.tripCount}</td>
                    <td className="py-3 px-4 text-right font-mono text-emerald-600 dark:text-emerald-400 tabular-nums">
                      {formatINR(c.totalCashPaid)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-amber-600 dark:text-amber-400 tabular-nums">
                      {formatINR(c.totalCreditPending)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                      <button
                        type="button"
                        onClick={() => openDetail(c.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-[var(--border-strong)] hover:bg-[var(--bg-surface-muted)]"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>View</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openModal(c)}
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

      {/* Add/Edit Customer Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-md corporate-card overflow-hidden bg-[var(--bg-surface)]">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-subtle)]">
              <h3 className="text-sm font-semibold">
                {editing ? "Edit Customer" : "Add Customer"}
              </h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="p-1 rounded-lg text-[var(--text-muted)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-5 space-y-4">
              {formError && (
                <div className="flex items-start gap-2 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-300">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold mb-1">Company / Owner Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full corporate-input px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Account Type</label>
                  <select
                    value={companyType}
                    onChange={(e) => setCompanyType(e.target.value as "COMPANY" | "OWNER")}
                    className="w-full corporate-input px-3 py-2 text-sm"
                  >
                    <option value="COMPANY">Company</option>
                    <option value="OWNER">Owner</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Phone</label>
                  <input
                    type="text"
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    className="w-full corporate-input px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Address</label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full corporate-input px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full corporate-input px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="px-3.5 py-2 rounded-lg text-xs border border-[var(--border-strong)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-slate-900 text-white dark:bg-sky-500 dark:text-slate-950"
                >
                  {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>Save</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Customer Detail Drawer */}
      {(detailLoading || detail) && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/60 backdrop-blur-xs">
          <div className="w-full max-w-2xl bg-[var(--bg-surface)] h-full shadow-2xl border-l border-[var(--border-subtle)] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border-subtle)]">
              <div className="flex items-center gap-3">
                <Building2 className="h-5 w-5 text-sky-500" />
                <div>
                  <h3 className="text-base font-bold">{detail?.customer.name || "Loading…"}</h3>
                  {detail && (
                    <p className="text-xs text-[var(--text-muted)]">
                      {detail.customer.companyType} • {detail.customer.contactPhone || "No phone"}
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDetail(null)}
                className="p-2 rounded-lg text-[var(--text-muted)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {detailLoading || !detail ? (
              <div className="flex-1 flex items-center justify-center text-xs text-[var(--text-muted)]">
                Loading customer ledger…
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto p-6 space-y-6">
                <div className="grid grid-cols-3 gap-3">
                  <div className="corporate-card p-3.5">
                    <div className="text-[11px] uppercase font-semibold text-[var(--text-muted)]">
                      Cash Received
                    </div>
                    <div className="text-lg font-bold font-mono text-emerald-600 dark:text-emerald-400 mt-1">
                      {formatINR(detail.summary.cashPaid)}
                    </div>
                  </div>
                  <div className="corporate-card p-3.5">
                    <div className="text-[11px] uppercase font-semibold text-[var(--text-muted)]">
                      Credit Settled
                    </div>
                    <div className="text-lg font-bold font-mono text-sky-600 dark:text-sky-400 mt-1">
                      {formatINR(detail.summary.creditSettled)}
                    </div>
                  </div>
                  <div className="corporate-card p-3.5">
                    <div className="text-[11px] uppercase font-semibold text-[var(--text-muted)]">
                      Credit Pending
                    </div>
                    <div className="text-lg font-bold font-mono text-amber-600 dark:text-amber-400 mt-1">
                      {formatINR(detail.summary.creditPending)}
                    </div>
                  </div>
                </div>

                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-2.5">
                    Registered Vehicles ({detail.vehicles.length})
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {detail.vehicles.map((v) => (
                      <div key={v.id} className="corporate-card p-3 flex items-center justify-between">
                        <div>
                          <div className="font-mono font-bold text-sm">{v.vehicleNumberFormatted}</div>
                          <div className="text-[11px] text-[var(--text-muted)]">{v.driverName}</div>
                        </div>
                        <span className="text-xs font-mono font-semibold px-2 py-0.5 rounded bg-[var(--bg-surface-muted)]">
                          {v.totalTrips} Trips
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-2.5">
                    Recent Trips ({detail.recentTrips.length})
                  </h4>
                  <div className="corporate-card overflow-hidden">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[var(--bg-surface-muted)]/60 text-[10px] uppercase text-[var(--text-muted)]">
                        <tr>
                          <th className="py-2 px-3">Serial</th>
                          <th className="py-2 px-3">Vehicle</th>
                          <th className="py-2 px-3">Payment</th>
                          <th className="py-2 px-3 text-right">Date (IST)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border-subtle)]">
                        {detail.recentTrips.map((tr) => (
                          <tr key={tr.id}>
                            <td className="py-2 px-3 font-mono">
                              #{tr.serialDisplay} (T{tr.tripNumber})
                            </td>
                            <td className="py-2 px-3 font-mono font-bold">
                              {tr.vehicleNumberFormatted}
                            </td>
                            <td className="py-2 px-3">
                              {tr.paymentType} • {formatINR(tr.amount)}
                            </td>
                            <td className="py-2 px-3 text-right font-mono text-[11px] text-[var(--text-muted)]">
                              {formatISTDateTime(tr.entryAt)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
