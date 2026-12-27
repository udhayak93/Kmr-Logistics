"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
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
  Power,
  Shield,
} from "lucide-react";
import { formatINR, formatISTDateTime } from "@/lib/ist";
import { usePageReveal } from "@/lib/gsap-utils";
import { VehiclePlateBadge } from "./VehiclePlateBadge";

interface OwnerItem {
  id: string;
  ownerCode: string;
  name: string;
  ownerName: string;
  contactPhone: string;
  alternatePhone: string;
  companyType: string;
  gstNumber: string;
  address: string;
  notes: string;
  isActive: boolean;
  vehicleCount: number;
  tripCount: number;
  totalCashPaid: number;
  totalCreditPending: number;
}

interface OwnerDetail {
  customer: OwnerItem;
  summary: {
    vehicleCount: number;
    totalTrips: number;
    cashPaid: number;
    creditPending: number;
    creditSettled: number;
  };
  vehicles: Array<{
    id: string;
    vehicleNumberFormatted: string;
    vehicleType: string;
    driverName: string;
    totalTrips: number;
    isActive: boolean;
  }>;
  recentTrips: Array<{
    id: string;
    serialDisplay: string;
    tripDate: string;
    vehicleNumberFormatted: string;
    startingLocation: string;
    destination: string;
    driverName: string;
    tripNumber: number;
    paymentType: string;
    amount: number;
    entryAt: string;
  }>;
}

export function OwnersClient({ isAdmin }: { isAdmin: boolean }) {
  const revealRef = usePageReveal([]);
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "INACTIVE">("ALL");
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<OwnerItem[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<OwnerItem | null>(null);
  const [name, setName] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [alternatePhone, setAlternatePhone] = useState("");
  const [companyType, setCompanyType] = useState<"COMPANY" | "OWNER">("COMPANY");
  const [gstNumber, setGstNumber] = useState("");
  const [address, setAddress] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [detail, setDetail] = useState<OwnerDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const fetchOwners = useCallback(async () => {
    setLoading(true);
    try {
      const sp = new URLSearchParams({
        page: String(page),
        pageSize: "20",
        status: statusFilter,
      });
      if (q.trim()) sp.set("q", q.trim());
      const res = await fetch(`/api/owners?${sp.toString()}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setItems(data.items || []);
        setTotal(data.pagination?.total ?? 0);
        setTotalPages(data.pagination?.totalPages ?? 1);
      }
    } finally {
      setLoading(false);
    }
  }, [page, q, statusFilter]);

  useEffect(() => {
    const t = setTimeout(fetchOwners, 180);
    return () => clearTimeout(t);
  }, [fetchOwners]);

  const openDetail = async (id: string) => {
    setDetailLoading(true);
    try {
      const res = await fetch(`/api/owners/${id}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setDetail(data);
      }
    } finally {
      setDetailLoading(false);
    }
  };

  const openModal = (owner?: OwnerItem) => {
    if (!isAdmin) return;
    if (owner) {
      setEditing(owner);
      setName(owner.name);
      setOwnerName(owner.ownerName || owner.name);
      setContactPhone(owner.contactPhone);
      setAlternatePhone(owner.alternatePhone || "");
      setCompanyType(owner.companyType === "OWNER" ? "OWNER" : "COMPANY");
      setGstNumber(owner.gstNumber || "");
      setAddress(owner.address);
      setNotes(owner.notes);
    } else {
      setEditing(null);
      setName("");
      setOwnerName("");
      setContactPhone("");
      setAlternatePhone("");
      setCompanyType("COMPANY");
      setGstNumber("");
      setAddress("");
      setNotes("");
    }
    setFormError(null);
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    setSaving(true);
    setFormError(null);
    try {
      const url = editing ? `/api/owners/${editing.id}` : "/api/owners";
      const method = editing ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          ownerName: ownerName.trim() || name.trim(),
          contactPhone,
          alternatePhone,
          companyType,
          gstNumber,
          address,
          notes,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save owner");
      setFormOpen(false);
      setBanner({
        type: "ok",
        text: editing
          ? `Updated Owner "${data.owner.name}".`
          : `Registered new Owner "${data.owner.name}" (${data.owner.ownerCode}).`,
      });
      fetchOwners();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to save owner");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (owner: OwnerItem) => {
    if (!isAdmin) return;
    setBanner(null);
    try {
      const res = await fetch(`/api/owners/${owner.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !owner.isActive }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to change owner status");
      setBanner({
        type: "ok",
        text: `${owner.name} marked ${!owner.isActive ? "Active" : "Inactive"}.`,
      });
      fetchOwners();
    } catch (err) {
      setBanner({
        type: "err",
        text: err instanceof Error ? err.message : "Failed to update owner status",
      });
    }
  };

  return (
    <div ref={revealRef} className="space-y-6">
      <div
        data-gsap="page-header"
        className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
      >
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-[var(--text-primary)]">
              Owner Master
            </h1>
            <span className="rounded-full border border-[#6555D9]/35 bg-[#6555D9]/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#6555D9] dark:text-[#A599FF]">
              {isAdmin ? "ADMIN MANAGE" : "READ-ONLY DIRECTORY"}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">
            Transport companies &amp; fleet owners ({total}) used for vehicle registration and owner-wise trip reports.
          </p>
        </div>

        {isAdmin ? (
          <button
            type="button"
            onClick={() => openModal()}
            className="fg-btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold self-start sm:self-auto"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Owner / Company</span>
          </button>
        ) : (
          <div className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 py-2 text-xs text-[var(--text-muted)]">
            <Shield className="h-3.5 w-3.5 text-amber-500" />
            <span>Only Admin can create or edit Owners</span>
          </div>
        )}
      </div>

      {banner && (
        <div
          className={`corporate-card px-4 py-3 text-xs flex items-center justify-between ${
            banner.type === "ok"
              ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
              : "border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300"
          }`}
        >
          <span>{banner.text}</span>
          <button type="button" onClick={() => setBanner(null)}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <div
        data-gsap="fade-up"
        className="corporate-card p-4 grid grid-cols-1 sm:grid-cols-3 gap-3"
      >
        <div className="relative sm:col-span-2">
          <Search className="h-4 w-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={q}
            onChange={(e) => {
              setPage(1);
              setQ(e.target.value);
            }}
            placeholder="Search Owner ID (OWN-...), Company Name, Owner Name, Mobile…"
            className="w-full corporate-input pl-9 pr-3 py-2 text-xs sm:text-sm"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => {
            setPage(1);
            setStatusFilter(e.target.value as "ALL" | "ACTIVE" | "INACTIVE");
          }}
          className="corporate-input px-3 py-2 text-xs sm:text-sm"
          aria-label="Filter Owner Status"
        >
          <option value="ALL">All Owners</option>
          <option value="ACTIVE">Active Owners Only</option>
          <option value="INACTIVE">Inactive Owners Only</option>
        </select>
      </div>

      <div data-gsap="fade-up" className="corporate-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]/60 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                <th className="py-3 px-4">Owner ID</th>
                <th className="py-3 px-4">Company &amp; Owner Name</th>
                <th className="py-3 px-4">Mobile / Alt</th>
                <th className="py-3 px-4 text-center">Vehicles</th>
                <th className="py-3 px-4 text-center">Trips</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)] text-xs">
              {loading && items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-[var(--text-muted)]">
                    Loading Owner Master…
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-[var(--text-muted)]">
                    No Owners found matching your filters.
                  </td>
                </tr>
              ) : (
                items.map((c) => (
                  <tr
                    key={c.id}
                    className="hover:bg-[var(--bg-surface-muted)]/40 transition-colors"
                  >
                    <td className="py-3 px-4 font-mono font-bold text-[#6555D9] dark:text-[#A599FF] whitespace-nowrap">
                      {c.ownerCode || "OWN"}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-bold text-[var(--text-primary)]">{c.name}</div>
                      <div className="text-[11px] text-[var(--text-muted)]">
                        Owner: {c.ownerName || c.name}
                        {c.address ? ` • ${c.address}` : ""}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono text-[var(--text-secondary)]">
                      <div>{c.contactPhone || "—"}</div>
                      {c.alternatePhone && (
                        <div className="text-[10px] text-[var(--text-muted)]">
                          Alt: {c.alternatePhone}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-center font-mono font-bold">{c.vehicleCount}</td>
                    <td className="py-3 px-4 text-center font-mono font-bold">{c.tripCount}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          c.isActive
                            ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                            : "bg-slate-500/15 text-slate-600 dark:text-slate-400"
                        }`}
                      >
                        {c.isActive ? "Active" : "Inactive"}
                      </span>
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
                      {isAdmin && (
                        <>
                          <button
                            type="button"
                            onClick={() => openModal(c)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-[var(--border-strong)] hover:bg-[var(--bg-surface-muted)]"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleActive(c)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border ${
                              c.isActive
                                ? "border-amber-500/40 text-amber-600 dark:text-amber-400 hover:bg-amber-500/10"
                                : "border-emerald-500/40 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10"
                            }`}
                          >
                            <Power className="h-3.5 w-3.5" />
                            <span>{c.isActive ? "Deactivate" : "Activate"}</span>
                          </button>
                        </>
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

      {/* Add/Edit Owner Modal (Admin Only) */}
      {formOpen && isAdmin && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4">
          <div
            style={{ backgroundColor: "var(--bg-surface-solid)" }}
            className="w-full max-w-lg corporate-card overflow-hidden"
          >
            <div className="h-1 w-full fg-prism-bar" />
            <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-subtle)]">
              <h3 className="text-sm font-bold">
                {editing ? `Edit Owner (${editing.ownerCode})` : "Register New Owner / Transport Company"}
              </h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="p-1 rounded-lg text-[var(--text-muted)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-5 space-y-4 text-xs">
              {formError && (
                <div className="flex items-start gap-2 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-red-600 dark:text-red-300">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">
                    Owner Company Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g., Ramesh Transport"
                    className="w-full corporate-input px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">
                    Owner Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    placeholder="e.g., Ramesh Kumar"
                    className="w-full corporate-input px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">
                    Mobile Number <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="tel"
                    required
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    placeholder="9876543210"
                    className="w-full corporate-input px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Alternate Mobile (Optional)</label>
                  <input
                    type="tel"
                    value={alternatePhone}
                    onChange={(e) => setAlternatePhone(e.target.value)}
                    placeholder="Optional second contact"
                    className="w-full corporate-input px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Account Type</label>
                  <select
                    value={companyType}
                    onChange={(e) => setCompanyType(e.target.value as "COMPANY" | "OWNER")}
                    className="w-full corporate-input px-3 py-2 text-sm"
                  >
                    <option value="COMPANY">Transport Company</option>
                    <option value="OWNER">Individual Owner</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">GST / PAN (Optional)</label>
                  <input
                    type="text"
                    value={gstNumber}
                    onChange={(e) => setGstNumber(e.target.value.toUpperCase())}
                    placeholder="Optional GSTIN"
                    className="w-full corporate-input px-3 py-2 text-sm font-mono uppercase"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Address</label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="City / Hub Address"
                  className="w-full corporate-input px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Other Notes</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Billing terms or operational notes"
                  className="w-full corporate-input px-3 py-2 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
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
                  className="fg-btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold"
                >
                  {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>{editing ? "Update Owner" : "Save Owner"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Owner Details, Registered Vehicles & Owner-wise Trip Report Drawer */}
      {(detailLoading || detail) && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/60 backdrop-blur-xs">
          <div
            style={{ backgroundColor: "var(--bg-surface-solid)" }}
            className="w-full max-w-2xl h-full shadow-2xl border-l border-[var(--border-subtle)] flex flex-col"
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border-subtle)]">
              <div className="flex items-center gap-3">
                <Building2 className="h-5 w-5 text-[#6555D9]" />
                <div>
                  <h3 className="text-base font-bold">
                    {detail?.customer.name || "Loading…"}{" "}
                    {detail?.customer.ownerCode && (
                      <span className="text-xs font-mono text-[#6555D9]">
                        ({detail.customer.ownerCode})
                      </span>
                    )}
                  </h3>
                  {detail && (
                    <p className="text-xs text-[var(--text-muted)]">
                      Owner: {detail.customer.ownerName || detail.customer.name} •{" "}
                      {detail.customer.contactPhone || "No mobile"}
                      {detail.customer.address ? ` • ${detail.customer.address}` : ""}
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
                Loading Owner fleet &amp; trip report…
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto p-6 space-y-6">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="corporate-card p-3.5">
                    <div className="text-[10px] uppercase font-semibold text-[var(--text-muted)]">
                      Vehicles
                    </div>
                    <div className="text-lg font-bold font-mono mt-1">
                      {detail.summary.vehicleCount}
                    </div>
                  </div>
                  <div className="corporate-card p-3.5">
                    <div className="text-[10px] uppercase font-semibold text-[var(--text-muted)]">
                      Total Trips
                    </div>
                    <div className="text-lg font-bold font-mono mt-1">
                      {detail.summary.totalTrips}
                    </div>
                  </div>
                  <div className="corporate-card p-3.5">
                    <div className="text-[10px] uppercase font-semibold text-[var(--text-muted)]">
                      Cash Received
                    </div>
                    <div className="text-lg font-bold font-mono text-emerald-600 dark:text-emerald-400 mt-1">
                      {formatINR(detail.summary.cashPaid)}
                    </div>
                  </div>
                  <div className="corporate-card p-3.5">
                    <div className="text-[10px] uppercase font-semibold text-[var(--text-muted)]">
                      Credit Pending
                    </div>
                    <div className="text-lg font-bold font-mono text-amber-600 dark:text-amber-400 mt-1">
                      {formatINR(detail.summary.creditPending)}
                    </div>
                  </div>
                </div>

                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-2.5">
                    Registered Vehicles Under {detail.customer.name} ({detail.vehicles.length})
                  </h4>
                  {detail.vehicles.length === 0 ? (
                    <div className="corporate-card p-4 text-xs text-[var(--text-muted)]">
                      No vehicles registered under this Owner yet.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {detail.vehicles.map((v) => (
                        <Link
                          key={v.id}
                          href={`/vehicles?id=${v.id}`}
                          className="corporate-card p-3 flex items-center justify-between hover:border-[#6555D9]/50 transition-colors"
                        >
                          <div>
                            <VehiclePlateBadge number={v.vehicleNumberFormatted} />
                            <div className="text-[11px] text-[var(--text-muted)] mt-1">
                              {v.vehicleType || "Lorry"} • Driver: {v.driverName}
                            </div>
                          </div>
                          <span className="text-xs font-mono font-semibold px-2 py-0.5 rounded bg-[var(--bg-surface-muted)]">
                            {v.totalTrips} Trips
                          </span>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-2.5">
                    Owner-wise Trip History ({detail.recentTrips.length})
                  </h4>
                  <div className="corporate-card overflow-hidden">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[var(--bg-surface-muted)]/60 text-[10px] uppercase text-[var(--text-muted)]">
                        <tr>
                          <th className="py-2 px-3">Serial</th>
                          <th className="py-2 px-3">Vehicle &amp; Driver</th>
                          <th className="py-2 px-3">Route</th>
                          <th className="py-2 px-3 text-right">Date (IST)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border-subtle)]">
                        {detail.recentTrips.length === 0 ? (
                          <tr>
                            <td colSpan={4} className="py-6 text-center text-[var(--text-muted)]">
                              No trips recorded yet.
                            </td>
                          </tr>
                        ) : (
                          detail.recentTrips.map((tr) => (
                            <tr key={tr.id}>
                              <td className="py-2 px-3 font-mono whitespace-nowrap">
                                #{tr.serialDisplay} (T{tr.tripNumber})
                              </td>
                              <td className="py-2 px-3">
                                <div className="font-mono font-bold">
                                  {tr.vehicleNumberFormatted}
                                </div>
                                <div className="text-[11px] text-[var(--text-muted)]">
                                  {tr.driverName}
                                </div>
                              </td>
                              <td className="py-2 px-3 text-[11px]">
                                {tr.startingLocation && tr.destination
                                  ? `${tr.startingLocation} → ${tr.destination}`
                                  : `${tr.paymentType} • ${formatINR(tr.amount)}`}
                              </td>
                              <td className="py-2 px-3 text-right font-mono text-[11px] text-[var(--text-muted)] whitespace-nowrap">
                                {tr.tripDate || formatISTDateTime(tr.entryAt)}
                              </td>
                            </tr>
                          ))
                        )}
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
