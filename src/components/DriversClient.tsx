"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Search,
  Plus,
  Edit3,
  X,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
  Loader2,
  CheckCircle2,
  UserCheck,
  Power,
} from "lucide-react";
import { usePageReveal } from "@/lib/gsap-utils";
import { VehiclePlateBadge } from "./VehiclePlateBadge";

interface DriverItem {
  id: string;
  driverCode: string;
  name: string;
  mobile: string;
  licenseNumber: string;
  assignedVehicleId: string | null;
  assignedVehicleNumber: string | null;
  assignedVehicleType: string | null;
  assignedOwnerCompany: string | null;
  tripCount: number;
  isActive: boolean;
  notes: string;
}

interface VehicleOption {
  id: string;
  vehicleNumberFormatted: string;
  vehicleType: string;
  ownerCompanyName: string;
}

export function DriversClient() {
  const revealRef = usePageReveal([]);
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "INACTIVE">("ALL");
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<DriverItem[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const [vehiclesList, setVehiclesList] = useState<VehicleOption[]>([]);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<DriverItem | null>(null);
  const [name, setName] = useState("");
  const [mobile, setMobile] = useState("");
  const [licenseNumber, setLicenseNumber] = useState("");
  const [assignedVehicleId, setAssignedVehicleId] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const loadVehicles = useCallback(async () => {
    const res = await fetch("/api/vehicles?pageSize=200&sortBy=vehicleNumberFormatted&sortDir=asc", {
      cache: "no-store",
    });
    if (res.ok) {
      const data = await res.json();
      setVehiclesList(data.items || []);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadVehicles();
    }, 0);
    return () => clearTimeout(t);
  }, [loadVehicles]);

  const fetchDrivers = useCallback(async () => {
    setLoading(true);
    try {
      const sp = new URLSearchParams({
        page: String(page),
        pageSize: "20",
        status: statusFilter,
      });
      if (q.trim()) sp.set("q", q.trim());
      const res = await fetch(`/api/drivers?${sp.toString()}`, { cache: "no-store" });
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
    const t = setTimeout(fetchDrivers, 180);
    return () => clearTimeout(t);
  }, [fetchDrivers]);

  const openModal = (drv?: DriverItem) => {
    if (drv) {
      setEditing(drv);
      setName(drv.name);
      setMobile(drv.mobile);
      setLicenseNumber(drv.licenseNumber || "");
      setAssignedVehicleId(drv.assignedVehicleId || "");
      setNotes(drv.notes || "");
    } else {
      setEditing(null);
      setName("");
      setMobile("");
      setLicenseNumber("");
      setAssignedVehicleId("");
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
      const url = editing ? `/api/drivers/${editing.id}` : "/api/drivers";
      const method = editing ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          mobile,
          licenseNumber,
          assignedVehicleId: assignedVehicleId || null,
          notes,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save driver");

      setFormOpen(false);
      setBanner({
        type: "ok",
        text: editing
          ? `Updated driver ${data.driver.name} (${data.driver.driverCode}). Historical trip records remain unchanged.`
          : `Registered driver ${data.driver.name} (${data.driver.driverCode}).`,
      });
      await Promise.all([fetchDrivers(), loadVehicles()]);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to save driver");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (drv: DriverItem) => {
    setBanner(null);
    try {
      const res = await fetch(`/api/drivers/${drv.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !drv.isActive }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update driver status");
      setBanner({
        type: "ok",
        text: `${drv.name} marked ${!drv.isActive ? "Active" : "Inactive"}.`,
      });
      fetchDrivers();
    } catch (err) {
      setBanner({
        type: "err",
        text: err instanceof Error ? err.message : "Failed to update status",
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
          <h1 className="text-xl sm:text-2xl font-black tracking-tight text-[var(--text-primary)]">
            Driver Management
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">
            Register drivers ({total}), assign vehicles, and change assignments without altering past trip history.
          </p>
        </div>
        <button
          type="button"
          onClick={() => openModal()}
          className="fg-btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold self-start sm:self-auto"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Add Driver</span>
        </button>
      </div>

      {banner && (
        <div
          className={`corporate-card px-4 py-3 text-xs flex items-center justify-between ${
            banner.type === "ok"
              ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
              : "border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300"
          }`}
        >
          <span className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {banner.text}
          </span>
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
            placeholder="Search Driver ID (DRV-...), Name, Mobile, Licence, Vehicle Number…"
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
          aria-label="Filter Driver Status"
        >
          <option value="ALL">All Drivers</option>
          <option value="ACTIVE">Active Drivers</option>
          <option value="INACTIVE">Inactive Drivers</option>
        </select>
      </div>

      <div data-gsap="fade-up" className="corporate-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]/60 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                <th className="py-3 px-4">Driver ID</th>
                <th className="py-3 px-4">Driver Name &amp; Mobile</th>
                <th className="py-3 px-4">Licence No.</th>
                <th className="py-3 px-4">Assigned Vehicle</th>
                <th className="py-3 px-4 text-center">Trips</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)] text-xs">
              {loading && items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-[var(--text-muted)]">
                    Loading drivers…
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-[var(--text-muted)]">
                    No drivers registered yet. Click &ldquo;Add Driver&rdquo; to create one.
                  </td>
                </tr>
              ) : (
                items.map((d) => (
                  <tr key={d.id} className="hover:bg-[var(--bg-surface-muted)]/40">
                    <td className="py-3 px-4 font-mono font-bold text-[#12A89A] whitespace-nowrap">
                      {d.driverCode}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-bold text-[var(--text-primary)]">{d.name}</div>
                      <div className="text-[11px] font-mono text-[var(--text-muted)]">
                        {d.mobile}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono text-[var(--text-secondary)]">
                      {d.licenseNumber || "—"}
                    </td>
                    <td className="py-3 px-4">
                      {d.assignedVehicleNumber ? (
                        <div>
                          <VehiclePlateBadge number={d.assignedVehicleNumber} />
                          <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                            {d.assignedOwnerCompany}
                          </div>
                        </div>
                      ) : (
                        <span className="text-[var(--text-muted)]">Unassigned</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-center font-mono font-bold">{d.tripCount}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          d.isActive
                            ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                            : "bg-slate-500/15 text-slate-600 dark:text-slate-400"
                        }`}
                      >
                        {d.isActive ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                      <button
                        type="button"
                        onClick={() => openModal(d)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-[var(--border-strong)] hover:bg-[var(--bg-surface-muted)]"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>Edit / Assign</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleActive(d)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border ${
                          d.isActive
                            ? "border-amber-500/40 text-amber-600 dark:text-amber-400 hover:bg-amber-500/10"
                            : "border-emerald-500/40 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10"
                        }`}
                      >
                        <Power className="h-3.5 w-3.5" />
                        <span>{d.isActive ? "Deactivate" : "Activate"}</span>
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

      {/* Add/Edit Driver Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4">
          <div
            style={{ backgroundColor: "var(--bg-surface-solid)" }}
            className="w-full max-w-md corporate-card overflow-hidden"
          >
            <div className="h-1 w-full fg-prism-bar" />
            <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-subtle)]">
              <div className="flex items-center gap-2">
                <UserCheck className="h-4 w-4 text-[#12A89A]" />
                <h3 className="text-sm font-bold">
                  {editing ? `Edit Driver (${editing.driverCode})` : "Register New Driver"}
                </h3>
              </div>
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

              <div>
                <label className="block font-semibold mb-1">
                  Driver Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Full Name"
                  className="w-full corporate-input px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">
                    Mobile Number <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="tel"
                    required
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value)}
                    placeholder="9876543210"
                    className="w-full corporate-input px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Licence Number (Optional)</label>
                  <input
                    type="text"
                    value={licenseNumber}
                    onChange={(e) => setLicenseNumber(e.target.value.toUpperCase())}
                    placeholder="e.g., TN2020180001234"
                    className="w-full corporate-input px-3 py-2 text-sm font-mono uppercase"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Assigned Vehicle Number</label>
                <select
                  value={assignedVehicleId}
                  onChange={(e) => setAssignedVehicleId(e.target.value)}
                  className="w-full corporate-input px-3 py-2 text-sm"
                >
                  <option value="">-- Unassigned --</option>
                  {vehiclesList.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.vehicleNumberFormatted} — {v.ownerCompanyName} ({v.vehicleType})
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-[var(--text-muted)] mt-1">
                  Changing a driver assignment updates future trips automatically without altering historical trips.
                </p>
              </div>

              <div>
                <label className="block font-semibold mb-1">Notes</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional shift or licence remarks"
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
                  <span>{editing ? "Save Changes" : "Register Driver"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
