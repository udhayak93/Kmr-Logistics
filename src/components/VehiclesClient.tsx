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
  CheckCircle2,
} from "lucide-react";
import { useRegistrationStates } from "@/lib/use-registration-states";
import { VEHICLE_TYPES } from "@/lib/trip-helpers";
import { formatINR, formatISTDateTime } from "@/lib/ist";
import { usePageReveal } from "@/lib/gsap-utils";
import {
  CombinedBillPrintPortal,
  PrintableTokenData,
  useCombinedBillPrint,
} from "./TokenPrintModal";
import { FleetVehicleInput } from "./FleetVehicleInput";
import { VehiclePlateBadge } from "./VehiclePlateBadge";

interface OwnerOption {
  id: string;
  ownerCode: string;
  name: string;
  ownerName: string;
  contactPhone: string;
  isActive: boolean;
}

interface DriverOption {
  id: string;
  driverCode: string;
  name: string;
  mobile: string;
  assignedVehicleId: string | null;
  assignedVehicleNumber: string | null;
  isActive: boolean;
}

interface VehicleItem {
  id: string;
  stateCode: string;
  rtoCode: string;
  seriesCode: string;
  lastFour: string;
  vehicleNumberFormatted: string;
  vehicleType: string;
  capacityTons: string;
  notes: string;
  isActive: boolean;
  customerId: string | null;
  ownerCode: string;
  ownerCompanyName: string;
  ownerName: string;
  ownerMobile: string;
  belongsTo: string;
  currentDriverId: string | null;
  driverCode: string;
  driverName: string;
  contactDetails: string;
  totalTrips: number;
  lastVisitAt: string | null;
}

interface VehicleDetailData {
  vehicle: VehicleItem & { driverMobile?: string; driverLicenseNumber?: string };
  summary: {
    totalTrips: number;
    totalCashPaid: number;
    totalCreditPending: number;
    totalBilled: number;
  };
  history: Array<{
    id: string;
    serialDisplay: string;
    tripDate: string;
    tripNumber: number;
    driverName: string;
    contactDetails: string;
    belongsTo: string;
    ownerName: string | null;
    startingLocation: string | null;
    destination: string | null;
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
  const { states: activeStates } = useRegistrationStates(false);

  const [owners, setOwners] = useState<OwnerOption[]>([]);
  const [drivers, setDrivers] = useState<DriverOption[]>([]);

  const [q, setQ] = useState("");
  const [stateFilter, setStateFilter] = useState("ALL");
  const [ownerFilter, setOwnerFilter] = useState("ALL");
  const [sortBy, setSortBy] = useState<"lastVisitAt" | "totalTrips" | "vehicleNumberFormatted">(
    "lastVisitAt"
  );
  const [page, setPage] = useState(1);

  const [items, setItems] = useState<VehicleItem[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<string | null>(null);

  // Create / Edit modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState<VehicleItem | null>(null);
  const [stateCode, setStateCode] = useState("TN");
  const [rtoCode, setRtoCode] = useState("");
  const [seriesCode, setSeriesCode] = useState("");
  const [lastFour, setLastFour] = useState("");
  const [customerId, setCustomerId] = useState("");
  const [vehicleType, setVehicleType] = useState("Lorry");
  const [capacityTons, setCapacityTons] = useState("");
  const [notes, setNotes] = useState("");
  const [selectedDriverId, setSelectedDriverId] = useState("");
  const [inlineDriverName, setInlineDriverName] = useState("");
  const [inlineDriverMobile, setInlineDriverMobile] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // History drawer
  const [historyData, setHistoryData] = useState<VehicleDetailData | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);

  const loadReferenceMasters = useCallback(async () => {
    const [ownersRes, driversRes] = await Promise.all([
      fetch("/api/owners?activeOnly=true&pageSize=200", { cache: "no-store" }),
      fetch("/api/drivers?status=ACTIVE&pageSize=200", { cache: "no-store" }),
    ]);
    if (ownersRes.ok) {
      const d = await ownersRes.json();
      setOwners(d.items || []);
    }
    if (driversRes.ok) {
      const d = await driversRes.json();
      setDrivers(d.items || []);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadReferenceMasters();
    }, 0);
    return () => clearTimeout(t);
  }, [loadReferenceMasters]);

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
      if (ownerFilter !== "ALL") sp.set("customerId", ownerFilter);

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
  }, [page, q, stateFilter, ownerFilter, sortBy]);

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

  const { printData, printingKey, printByTripId } = useCombinedBillPrint(() => {
    if (historyData?.vehicle.id) {
      void openHistory(historyData.vehicle.id);
    }
  });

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
    setStateCode(activeStates[0]?.code || "TN");
    setRtoCode("");
    setSeriesCode("");
    setLastFour("");
    setCustomerId(owners[0]?.id || "");
    setVehicleType("Lorry");
    setCapacityTons("");
    setNotes("");
    setSelectedDriverId("");
    setInlineDriverName("");
    setInlineDriverMobile("");
    setFormError(null);
    setFormOpen(true);
  };

  const openEditModal = (v: VehicleItem) => {
    setEditingVehicle(v);
    setStateCode(v.stateCode);
    setRtoCode(v.rtoCode);
    setSeriesCode(v.seriesCode);
    setLastFour(v.lastFour);
    setCustomerId(v.customerId || "");
    setVehicleType(v.vehicleType || "Lorry");
    setCapacityTons(v.capacityTons || "");
    setNotes(v.notes || "");
    setSelectedDriverId(v.currentDriverId || "");
    setInlineDriverName("");
    setInlineDriverMobile("");
    setFormError(null);
    setFormOpen(true);
  };

  const handleSaveVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!customerId) {
      setFormError("Please select an existing Owner / Transport Company from Owner Master.");
      return;
    }

    setSaving(true);
    try {
      const url = editingVehicle ? `/api/vehicles/${editingVehicle.id}` : "/api/vehicles";
      const method = editingVehicle ? "PATCH" : "POST";
      const payload = editingVehicle
        ? {
            stateCode,
            rtoCode,
            seriesCode,
            lastFour,
            customerId,
            vehicleType,
            capacityTons,
            notes,
            currentDriverId: selectedDriverId || null,
          }
        : {
            stateCode,
            rtoCode,
            seriesCode,
            lastFour,
            customerId,
            vehicleType,
            capacityTons,
            notes,
            driverId: selectedDriverId || null,
            driverName: !selectedDriverId ? inlineDriverName.trim() : undefined,
            contactDetails: !selectedDriverId ? inlineDriverMobile.trim() : undefined,
          };

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to save vehicle");
      }
      setFormOpen(false);
      setBanner(
        editingVehicle
          ? `Updated ${data.vehicle.vehicleNumberFormatted} successfully.`
          : `Registered ${data.vehicle.vehicleNumberFormatted} under selected Owner.`
      );
      await Promise.all([fetchVehicles(), loadReferenceMasters()]);
      if (historyData && editingVehicle && historyData.vehicle.id === editingVehicle.id) {
        void openHistory(editingVehicle.id);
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
          <h1 className="text-xl sm:text-2xl font-black tracking-tight text-[var(--text-primary)]">
            Vehicle Registration &amp; Fleet
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">
            Register vehicles under existing Owners ({total} vehicles), assign drivers, and inspect trip logs.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="fg-btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold self-start sm:self-auto"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Register Vehicle</span>
        </button>
      </div>

      {banner && (
        <div className="corporate-card px-4 py-3 border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs flex items-center justify-between">
          <span className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {banner}
          </span>
          <button type="button" onClick={() => setBanner(null)}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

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
            placeholder="Search plate, last 4 digits, type, driver, owner…"
            className="w-full corporate-input pl-9 pr-3 py-2 text-xs sm:text-sm"
          />
        </div>

        <select
          value={ownerFilter}
          onChange={(e) => {
            setPage(1);
            setOwnerFilter(e.target.value);
          }}
          className="corporate-input px-3 py-2 text-xs sm:text-sm"
          aria-label="Filter by Owner Company"
        >
          <option value="ALL">All Owner Companies</option>
          {owners.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name} ({o.ownerCode})
            </option>
          ))}
        </select>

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
          {activeStates.map((s) => (
            <option key={s.code} value={s.code}>
              {s.name} ({s.code})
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
                <th className="py-3 px-4">Vehicle Number &amp; Type</th>
                <th className="py-3 px-4">Owner Company / Name</th>
                <th className="py-3 px-4">Assigned Driver</th>
                <th className="py-3 px-4 text-center">Total Trips</th>
                <th className="py-3 px-4">Last Visit (IST)</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)] text-xs">
              {loading && items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-[var(--text-muted)]">
                    Loading registered vehicles…
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-[var(--text-muted)]">
                    No vehicles found matching your filters.
                  </td>
                </tr>
              ) : (
                items.map((v) => (
                  <tr
                    key={v.id}
                    className="hover:bg-[var(--bg-surface-muted)]/40 transition-colors"
                  >
                    <td className="py-3 px-4 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openHistory(v.id)}
                        className="text-left group"
                      >
                        <VehiclePlateBadge number={v.vehicleNumberFormatted} />
                        <div className="text-[11px] text-[var(--text-muted)] mt-1">
                          {v.vehicleType || "Lorry"}
                          {v.capacityTons ? ` • ${v.capacityTons}` : ""}
                        </div>
                      </button>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[var(--text-primary)]">
                        {v.ownerCompanyName}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)]">
                        {v.ownerCode ? `${v.ownerCode} • ` : ""}
                        {v.ownerName}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-[var(--text-primary)]">{v.driverName}</div>
                      <div className="text-[11px] font-mono text-[var(--text-muted)]">
                        {v.driverCode ? `${v.driverCode} • ` : ""}
                        {v.contactDetails}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#6555D9]/15 text-[#6555D9] dark:text-[#A599FF] border border-[#6555D9]/30 tabular-nums">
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
                        <span>Trip History</span>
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4 overflow-y-auto">
          <div
            style={{ backgroundColor: "var(--bg-surface-solid)" }}
            className="w-full max-w-xl corporate-card overflow-hidden my-auto"
          >
            <div className="h-1 w-full fg-prism-bar" />
            <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-subtle)]">
              <h3 className="text-sm font-bold text-[var(--text-primary)]">
                {editingVehicle
                  ? `Edit ${editingVehicle.vehicleNumberFormatted}`
                  : "Register Vehicle Under Existing Owner"}
              </h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="p-1 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-surface-muted)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveVehicle} className="p-5 space-y-4 text-xs">
              {formError && (
                <div className="flex items-start gap-2 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-red-600 dark:text-red-300">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              <FleetVehicleInput
                lookupEnabled={false}
                stateCode={stateCode}
                rtoCode={rtoCode}
                seriesCode={seriesCode}
                lastFour={lastFour}
                onChangeParts={(p) => {
                  setStateCode(p.stateCode);
                  setRtoCode(p.rtoCode);
                  setSeriesCode(p.seriesCode);
                  setLastFour(p.lastFour);
                }}
              />

              <div>
                <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                  Select Registered Owner / Transport Company <span className="text-red-500">*</span>
                </label>
                <select
                  required
                  value={customerId}
                  onChange={(e) => setCustomerId(e.target.value)}
                  className="w-full corporate-input px-3 py-2 text-sm"
                >
                  <option value="">-- Select Owner Master --</option>
                  {owners.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.ownerCode ? `${o.ownerCode} — ` : ""}
                      {o.name} (Owner: {o.ownerName || o.name})
                    </option>
                  ))}
                </select>
                {owners.length === 0 && (
                  <p className="text-[11px] text-amber-500 mt-1">
                    No active Owners found. Ask an Administrator to create an Owner in Owner Master first.
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                    Vehicle Type <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={vehicleType}
                    onChange={(e) => setVehicleType(e.target.value)}
                    className="w-full corporate-input px-3 py-2 text-sm"
                  >
                    {VEHICLE_TYPES.map((vt) => (
                      <option key={vt} value={vt}>
                        {vt}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                    Capacity / Specs (Optional)
                  </label>
                  <input
                    type="text"
                    value={capacityTons}
                    onChange={(e) => setCapacityTons(e.target.value)}
                    placeholder="e.g., 25 Tons / 6-Axle"
                    className="w-full corporate-input px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                  Assign Registered Driver
                </label>
                <select
                  value={selectedDriverId}
                  onChange={(e) => setSelectedDriverId(e.target.value)}
                  className="w-full corporate-input px-3 py-2 text-sm"
                >
                  <option value="">
                    {editingVehicle ? "Unassigned / Keep Unassigned" : "-- Register New Driver Below or Assign Later --"}
                  </option>
                  {drivers.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.driverCode} — {d.name} ({d.mobile})
                      {d.assignedVehicleNumber && d.id !== editingVehicle?.currentDriverId
                        ? ` [Currently: ${d.assignedVehicleNumber}]`
                        : ""}
                    </option>
                  ))}
                </select>
              </div>

              {!editingVehicle && !selectedDriverId && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]/40 p-3">
                  <div>
                    <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                      Driver Name (Optional Quick-Add)
                    </label>
                    <input
                      type="text"
                      value={inlineDriverName}
                      onChange={(e) => setInlineDriverName(e.target.value)}
                      placeholder="Driver full name"
                      className="w-full corporate-input px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                      Driver Mobile
                    </label>
                    <input
                      type="tel"
                      value={inlineDriverMobile}
                      onChange={(e) => setInlineDriverMobile(e.target.value)}
                      placeholder="10-digit mobile"
                      className="w-full corporate-input px-3 py-2 text-sm font-mono"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                  Vehicle Notes (Optional)
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional chassis / body details"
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
                  className="fg-btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold disabled:opacity-50"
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
          <div
            style={{ backgroundColor: "var(--bg-surface-solid)" }}
            className="w-full max-w-2xl h-full shadow-2xl border-l border-[var(--border-subtle)] flex flex-col"
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border-subtle)]">
              <div className="flex items-center gap-3">
                <Truck className="h-5 w-5 text-amber-500" />
                <div>
                  <h3 className="text-base font-bold font-mono text-[var(--text-primary)]">
                    {historyData?.vehicle.vehicleNumberFormatted || "Loading…"}
                  </h3>
                  {historyData && (
                    <p className="text-xs text-[var(--text-muted)]">
                      {historyData.vehicle.ownerCompanyName} ({historyData.vehicle.vehicleType}) • Current Driver:{" "}
                      {historyData.vehicle.driverName}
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
                    Complete Trip Timeline ({historyData.history.length}) — Historical Driver Preserved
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
                            {tr.tripDate && (
                              <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-[var(--bg-surface-muted)]">
                                {tr.tripDate}
                              </span>
                            )}
                          </div>
                          <span className="font-mono text-[11px] text-[var(--text-muted)]">
                            {formatISTDateTime(tr.entryAt)}
                          </span>
                        </div>

                        {tr.startingLocation && tr.destination && (
                          <div className="text-xs font-semibold text-[var(--text-primary)]">
                            {tr.startingLocation} → {tr.destination}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="text-[var(--text-secondary)]">
                            Driver (Trip Record):{" "}
                            <strong className="text-[var(--text-primary)]">{tr.driverName}</strong>{" "}
                            ({tr.contactDetails}) • Owner: {tr.belongsTo}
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

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <div className="flex items-center gap-1.5 font-mono text-[11px]">
                            {tr.loadToken && (
                              <span className="px-2 py-0.5 rounded border border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300">
                                {tr.loadToken.tokenNumber} (LOAD)
                              </span>
                            )}
                            {tr.outToken && (
                              <span className="px-2 py-0.5 rounded border border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300">
                                {tr.outToken.tokenNumber} (OUT)
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            disabled={Boolean(printingKey)}
                            onClick={() => printByTripId(tr.id)}
                            className="fg-btn-primary inline-flex items-center gap-1 px-3 py-1 rounded-lg text-[11px] font-bold uppercase tracking-wider disabled:opacity-50"
                          >
                            <Printer className="h-3 w-3" />
                            <span>PRINT</span>
                          </button>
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

      <CombinedBillPrintPortal data={printData} />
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
