"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  ShieldCheck,
  Search,
  Plus,
  Edit3,
  Trash2,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  X,
  AlertTriangle,
  Loader2,
  CheckCircle2,
  Route,
  Ticket,
  CarFront,
  Building2,
  Wallet,
  Users,
  Printer,
} from "lucide-react";
import { formatINR, formatISTDateTime } from "@/lib/ist";
import { usePageReveal } from "@/lib/gsap-utils";
import {
  CombinedBillPrintPortal,
  useCombinedBillPrint,
} from "./TokenPrintModal";
import { FleetVehicleInput } from "./FleetVehicleInput";
import { VehiclePlateBadge } from "./VehiclePlateBadge";

type AdminTab = "trips" | "tokens" | "vehicles" | "customers" | "payments" | "users";

interface OverviewCounts {
  trips: number;
  tokens: number;
  vehicles: number;
  customers: number;
  payments: number;
  users: number;
}

interface TripRecord {
  id: string;
  serialDisplay: string;
  tripNumber: number;
  vehicleNumberFormatted: string;
  driverName: string;
  contactDetails: string;
  belongsTo: string;
  paymentType: "CASH" | "CREDIT";
  amount: number;
  status: "ENTERED" | "LOADED" | "EXITED";
  entryAt: string;
}

interface TokenRecord {
  id: string;
  tripId: string;
  tokenType: "LOAD" | "OUT";
  tokenNumber: string;
  vehicleNumberFormatted: string;
  paymentType: "CASH" | "CREDIT";
  printCount: number;
  createdAt: string;
  tripSerialDisplay: string;
  tripNumber: number;
}

interface VehicleRecord {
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

interface CustomerRecord {
  id: string;
  name: string;
  contactPhone: string;
  companyType: "COMPANY" | "OWNER";
  address: string;
  notes: string;
  vehicleCount: number;
  tripCount: number;
}

interface PaymentRecord {
  id: string;
  tripId: string;
  serialDisplay: string;
  tripNumber: number;
  vehicleNumberFormatted: string;
  belongsTo: string;
  paymentType: "CASH" | "CREDIT";
  amount: number;
  paidAmount: number;
  status: "PAID" | "PENDING" | "PARTIAL";
  referenceNo: string;
  notes: string;
  entryAt: string;
}

interface UserRecord {
  id: string;
  name: string;
  email: string;
  role: "admin" | "operator" | "viewer";
  createdAt: string;
}

export function AdminPanelClient({ currentUserId }: { currentUserId: string }) {
  const revealRef = usePageReveal([]);

  const [tab, setTab] = useState<AdminTab>("trips");
  const [counts, setCounts] = useState<OverviewCounts>({
    trips: 0,
    tokens: 0,
    vehicles: 0,
    customers: 0,
    payments: 0,
    users: 0,
  });

  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const [trips, setTrips] = useState<TripRecord[]>([]);
  const [tokens, setTokens] = useState<TokenRecord[]>([]);
  const [vehicles, setVehicles] = useState<VehicleRecord[]>([]);
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [users, setUsers] = useState<UserRecord[]>([]);

  // Generic Create/Edit modal state
  const [modalMode, setModalMode] = useState<{
    tab: AdminTab;
    action: "create" | "edit";
    id?: string;
  } | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Generic Delete confirm modal
  const [deleteTarget, setDeleteTarget] = useState<{
    tab: AdminTab;
    id: string;
    label: string;
    warning: string;
    requiresCascade?: boolean;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadCounts = useCallback(async () => {
    const res = await fetch("/api/admin/overview", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      if (data.counts) setCounts(data.counts);
    }
  }, []);

  const loadTabData = useCallback(async () => {
    setLoading(true);
    try {
      const sp = new URLSearchParams({ page: String(page), pageSize: "15" });
      if (q.trim()) sp.set("q", q.trim());

      if (tab === "trips") {
        const res = await fetch(`/api/trips?${sp.toString()}`, { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          setTrips(data.items || []);
          setTotalPages(data.pagination?.totalPages ?? 1);
        }
      } else if (tab === "tokens") {
        const res = await fetch(`/api/tokens?${sp.toString()}`, { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          setTokens(data.items || []);
          setTotalPages(data.pagination?.totalPages ?? 1);
        }
      } else if (tab === "vehicles") {
        const res = await fetch(`/api/vehicles?${sp.toString()}`, { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          setVehicles(data.items || []);
          setTotalPages(data.pagination?.totalPages ?? 1);
        }
      } else if (tab === "customers") {
        const res = await fetch(`/api/customers?${sp.toString()}`, { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          setCustomers(data.items || []);
          setTotalPages(data.pagination?.totalPages ?? 1);
        }
      } else if (tab === "payments") {
        const res = await fetch(`/api/payments?${sp.toString()}`, { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          setPayments(data.items || []);
          setTotalPages(data.pagination?.totalPages ?? 1);
        }
      } else if (tab === "users") {
        const res = await fetch("/api/users", { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          const all: UserRecord[] = data.users || [];
          const term = q.trim().toLowerCase();
          setUsers(
            term
              ? all.filter(
                  (u) =>
                    u.name.toLowerCase().includes(term) ||
                    u.email.toLowerCase().includes(term) ||
                    u.role.toLowerCase().includes(term)
                )
              : all
          );
          setTotalPages(1);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [tab, page, q]);

  const { printData, printingKey, printByTripId } = useCombinedBillPrint(() => {
    void loadCounts();
    void loadTabData();
  });

  useEffect(() => {
    const t = setTimeout(() => {
      void loadCounts();
      void loadTabData();
    }, 150);
    return () => clearTimeout(t);
  }, [loadCounts, loadTabData]);

  const switchTab = (next: AdminTab) => {
    setTab(next);
    setPage(1);
    setQ("");
    setBanner(null);
  };

  const openCreateModal = () => {
    setModalError(null);
    if (tab === "trips") {
      setForm({
        vehicleId: "",
        stateCode: "TN",
        rtoCode: "",
        seriesCode: "",
        lastFour: "",
        startingLocation: "KMR Hub, Uthukottai",
        destination: "",
        driverName: "",
        contactDetails: "",
        belongsTo: "",
        paymentType: "CASH",
        amount: "0",
        issueToken: "NONE",
      });
    } else if (tab === "tokens") {
      setForm({ tripId: "", tokenType: "LOAD" });
    } else if (tab === "vehicles") {
      setForm({
        stateCode: "TN",
        rtoCode: "",
        seriesCode: "",
        lastFour: "",
        customerId: customers[0]?.id || "",
        vehicleType: "Lorry",
        driverName: "",
        contactDetails: "",
        belongsTo: customers[0]?.name || "",
      });
    } else if (tab === "customers") {
      setForm({ name: "", ownerName: "", companyType: "COMPANY", contactPhone: "", address: "", notes: "" });
    } else if (tab === "payments") {
      setForm({
        tripId: "",
        paymentType: "CASH",
        amount: "0",
        paidAmount: "0",
        referenceNo: "",
        notes: "",
      });
    } else if (tab === "users") {
      setForm({ name: "", email: "", password: "", role: "staff" });
    }
    setModalMode({ tab, action: "create" });
  };

  const openEditTrip = (tr: TripRecord) => {
    setModalError(null);
    setForm({
      driverName: tr.driverName,
      contactDetails: tr.contactDetails,
      belongsTo: tr.belongsTo,
      paymentType: tr.paymentType,
      amount: String(tr.amount),
      status: tr.status,
    });
    setModalMode({ tab: "trips", action: "edit", id: tr.id });
  };

  const openEditToken = (tk: TokenRecord) => {
    setModalError(null);
    setForm({
      vehicleNumberFormatted: tk.vehicleNumberFormatted,
      paymentType: tk.paymentType,
    });
    setModalMode({ tab: "tokens", action: "edit", id: tk.id });
  };

  const openEditVehicle = (v: VehicleRecord) => {
    setModalError(null);
    setForm({
      stateCode: v.stateCode,
      rtoCode: v.rtoCode,
      seriesCode: v.seriesCode,
      lastFour: v.lastFour,
      driverName: v.driverName,
      contactDetails: v.contactDetails,
      belongsTo: v.belongsTo,
    });
    setModalMode({ tab: "vehicles", action: "edit", id: v.id });
  };

  const openEditCustomer = (c: CustomerRecord) => {
    setModalError(null);
    setForm({
      name: c.name,
      companyType: c.companyType,
      contactPhone: c.contactPhone || "",
      address: c.address || "",
      notes: c.notes || "",
    });
    setModalMode({ tab: "customers", action: "edit", id: c.id });
  };

  const openEditPayment = (p: PaymentRecord) => {
    setModalError(null);
    setForm({
      paymentType: p.paymentType,
      amount: String(p.amount),
      paidAmount: String(p.paidAmount),
      referenceNo: p.referenceNo || "",
      notes: p.notes || "",
    });
    setModalMode({ tab: "payments", action: "edit", id: p.id });
  };

  const openEditUser = (u: UserRecord) => {
    setModalError(null);
    setForm({
      name: u.name,
      role: u.role,
      newPassword: "",
    });
    setModalMode({ tab: "users", action: "edit", id: u.id });
  };

  const handleSaveModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalMode) return;
    setSaving(true);
    setModalError(null);

    try {
      let url = "";
      let method = modalMode.action === "create" ? "POST" : "PATCH";
      const payload: Record<string, unknown> = { ...form };

      if (modalMode.tab === "trips") {
        if (modalMode.action === "create") {
          url = "/api/trips";
          payload.amount = Number(form.amount || 0);
        } else {
          url = `/api/admin/trips/${modalMode.id}`;
          payload.amount = Number(form.amount || 0);
        }
      } else if (modalMode.tab === "tokens") {
        if (modalMode.action === "create") {
          url = "/api/tokens";
        } else {
          url = `/api/admin/tokens/${modalMode.id}`;
        }
      } else if (modalMode.tab === "vehicles") {
        url =
          modalMode.action === "create"
            ? "/api/vehicles"
            : `/api/vehicles/${modalMode.id}`;
      } else if (modalMode.tab === "customers") {
        url =
          modalMode.action === "create"
            ? "/api/customers"
            : `/api/customers/${modalMode.id}`;
      } else if (modalMode.tab === "payments") {
        if (modalMode.action === "create") {
          url = "/api/admin/payments";
          payload.amount = Number(form.amount || 0);
          payload.paidAmount = Number(form.paidAmount || 0);
        } else {
          url = `/api/payments/${modalMode.id}`;
          payload.amount = Number(form.amount || 0);
          payload.paidAmount = Number(form.paidAmount || 0);
          payload.markPaid = false;
        }
      } else if (modalMode.tab === "users") {
        if (modalMode.action === "create") {
          url = "/api/users";
        } else {
          url = `/api/admin/users/${modalMode.id}`;
          method = "PATCH";
        }
      }

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Operation failed");
      }

      setModalMode(null);
      setBanner({
        type: "ok",
        text: `${modalMode.tab.slice(0, -1).toUpperCase()} record ${
          modalMode.action === "create" ? "created" : "updated"
        } successfully.`,
      });
      await Promise.all([loadCounts(), loadTabData()]);
    } catch (err) {
      setModalError(err instanceof Error ? err.message : "Failed to save record");
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async (forceCascade = false) => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      let url = `/api/admin/${deleteTarget.tab}/${deleteTarget.id}`;
      if (forceCascade && deleteTarget.tab === "vehicles") {
        url += "?cascade=true";
      }
      const res = await fetch(url, { method: "DELETE" });
      const data = await res.json();

      if (res.status === 409 && data.requiresCascade) {
        setDeleteTarget({
          ...deleteTarget,
          requiresCascade: true,
          warning: data.error,
        });
        setDeleting(false);
        return;
      }

      if (!res.ok) {
        throw new Error(data.error || "Failed to delete record");
      }

      setDeleteTarget(null);
      setBanner({ type: "ok", text: `Deleted ${deleteTarget.label} permanently.` });
      await Promise.all([loadCounts(), loadTabData()]);
    } catch (err) {
      setBanner({
        type: "err",
        text: err instanceof Error ? err.message : "Delete failed",
      });
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const tabsConfig: Array<{
    id: AdminTab;
    label: string;
    count: number;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: "trips", label: "Trips", count: counts.trips, icon: Route },
    { id: "tokens", label: "Tokens", count: counts.tokens, icon: Ticket },
    { id: "vehicles", label: "Vehicles", count: counts.vehicles, icon: CarFront },
    { id: "customers", label: "Customers", count: counts.customers, icon: Building2 },
    { id: "payments", label: "Payments", count: counts.payments, icon: Wallet },
    { id: "users", label: "Staff Users", count: counts.users, icon: Users },
  ];

  return (
    <div ref={revealRef} className="space-y-6">
      {/* Header */}
      <div
        data-gsap="page-header"
        className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
      >
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#6555D9]/15 border border-[#6555D9]/35 text-[#6555D9] dark:text-[#A599FF]">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-black tracking-tight text-[var(--text-primary)]">
                Admin Panel
              </h1>
              <span className="rounded-full border border-[#12A89A]/35 bg-[#12A89A]/10 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-[#0E8378] dark:text-[#4AE0D2]">
                FULL CRUD ACCESS
              </span>
            </div>
            <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">
              Central administrator control to create, inspect, modify, and remove any database record.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              void loadCounts();
              void loadTabData();
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="fg-btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New {tab === "users" ? "Staff User" : tab.slice(0, -1)}</span>
          </button>
        </div>
      </div>

      {/* Overview Cards / Tab Switcher */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {tabsConfig.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              data-gsap="kpi-card"
              onClick={() => switchTab(t.id)}
              className={`text-left corporate-card kpi-card-hover p-3.5 transition-all relative overflow-hidden ${
                active
                  ? "border-[#6555D9] ring-2 ring-[#6555D9]/25"
                  : "hover:border-[#6555D9]/40"
              }`}
            >
              {active && <div className="absolute top-0 left-0 right-0 h-1 fg-prism-bar" />}
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  {t.label}
                </span>
                <Icon
                  className={`h-4 w-4 ${
                    active ? "text-[#6555D9] dark:text-[#A599FF]" : "text-[var(--text-muted)]"
                  }`}
                />
              </div>
              <div className="mt-2 text-xl font-black font-mono tabular-nums text-[var(--text-primary)]">
                {t.count}
              </div>
            </button>
          );
        })}
      </div>

      {banner && (
        <div
          className={`corporate-card px-4 py-3 flex items-center justify-between gap-3 text-xs ${
            banner.type === "ok"
              ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
              : "border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300"
          }`}
        >
          <span className="flex items-center gap-2 font-medium">
            {banner.type === "ok" ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertTriangle className="h-4 w-4 shrink-0" />
            )}
            {banner.text}
          </span>
          <button type="button" onClick={() => setBanner(null)}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Search Bar */}
      <div className="corporate-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="h-4 w-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={q}
            onChange={(e) => {
              setPage(1);
              setQ(e.target.value);
            }}
            placeholder={`Search ${tab}...`}
            className="w-full corporate-input pl-9 pr-3 py-2 text-xs sm:text-sm"
          />
        </div>
        <span className="text-xs text-[var(--text-muted)]">
          Showing <strong className="text-[var(--text-primary)]">{tab.toUpperCase()}</strong>{" "}
          master records
        </span>
      </div>

      {/* Data Table */}
      <div className="corporate-card overflow-hidden">
        <div className="overflow-x-auto">
          {tab === "trips" && (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]/60 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  <th className="py-3 px-4">Serial</th>
                  <th className="py-3 px-4">Vehicle</th>
                  <th className="py-3 px-4">Driver / Owner</th>
                  <th className="py-3 px-4">Payment</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Entry (IST)</th>
                  <th className="py-3 px-4 text-right">CRUD</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {trips.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-[var(--text-muted)]">
                      {loading ? "Loading trips..." : "No trips found."}
                    </td>
                  </tr>
                ) : (
                  trips.map((tr) => (
                    <tr key={tr.id} className="hover:bg-[var(--bg-surface-muted)]/40">
                      <td className="py-3 px-4 font-mono font-bold whitespace-nowrap">
                        #{tr.serialDisplay}{" "}
                        <span className="text-[10px] text-[var(--text-muted)]">
                          (T{tr.tripNumber})
                        </span>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <VehiclePlateBadge number={tr.vehicleNumberFormatted} />
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold">{tr.belongsTo}</div>
                        <div className="text-[11px] text-[var(--text-muted)]">
                          {tr.driverName} • {tr.contactDetails}
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {tr.paymentType} •{" "}
                        <span className="font-mono">{formatINR(tr.amount)}</span>
                      </td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded bg-[var(--bg-surface-muted)] text-[10px] font-bold">
                          {tr.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono text-[11px] text-[var(--text-muted)] whitespace-nowrap">
                        {formatISTDateTime(tr.entryAt)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                        <button
                          type="button"
                          disabled={Boolean(printingKey)}
                          onClick={() => printByTripId(tr.id)}
                          className="fg-btn-primary inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold uppercase tracking-wider disabled:opacity-50"
                        >
                          <Printer className="h-3.5 w-3.5" />
                          <span>PRINT</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditTrip(tr)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--border-strong)] hover:bg-[var(--bg-surface-muted)]"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDeleteTarget({
                              tab: "trips",
                              id: tr.id,
                              label: `Trip #${tr.serialDisplay} (${tr.vehicleNumberFormatted})`,
                              warning:
                                "Deleting this trip permanently removes its linked tokens and payment record. Serial numbers are never reused.",
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-500/40 text-red-500 hover:bg-red-500/10"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Delete</span>
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {tab === "tokens" && (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]/60 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  <th className="py-3 px-4">Token No.</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Vehicle</th>
                  <th className="py-3 px-4">Trip Ref</th>
                  <th className="py-3 px-4">Payment</th>
                  <th className="py-3 px-4">Created (IST)</th>
                  <th className="py-3 px-4 text-right">CRUD</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {tokens.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-[var(--text-muted)]">
                      {loading ? "Loading tokens..." : "No tokens found."}
                    </td>
                  </tr>
                ) : (
                  tokens.map((tk) => (
                    <tr key={tk.id} className="hover:bg-[var(--bg-surface-muted)]/40">
                      <td className="py-3 px-4 font-mono font-bold">{tk.tokenNumber}</td>
                      <td className="py-3 px-4 font-bold">{tk.tokenType}</td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <VehiclePlateBadge number={tk.vehicleNumberFormatted} />
                      </td>
                      <td className="py-3 px-4 font-mono">
                        #{tk.tripSerialDisplay} (T{tk.tripNumber})
                      </td>
                      <td className="py-3 px-4">{tk.paymentType}</td>
                      <td className="py-3 px-4 font-mono text-[11px] text-[var(--text-muted)]">
                        {formatISTDateTime(tk.createdAt)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                        <button
                          type="button"
                          disabled={Boolean(printingKey)}
                          onClick={() => printByTripId(tk.tripId, tk.id)}
                          className="fg-btn-primary inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold uppercase tracking-wider disabled:opacity-50"
                        >
                          <Printer className="h-3.5 w-3.5" />
                          <span>PRINT</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditToken(tk)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--border-strong)] hover:bg-[var(--bg-surface-muted)]"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDeleteTarget({
                              tab: "tokens",
                              id: tk.id,
                              label: `Token ${tk.tokenNumber}`,
                              warning:
                                "Deleting this token updates the parent trip status. Token serial numbers are never reused.",
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-500/40 text-red-500 hover:bg-red-500/10"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Delete</span>
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {tab === "vehicles" && (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]/60 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  <th className="py-3 px-4">Vehicle Number</th>
                  <th className="py-3 px-4">Driver</th>
                  <th className="py-3 px-4">Contact</th>
                  <th className="py-3 px-4">Belongs To</th>
                  <th className="py-3 px-4 text-center">Trips</th>
                  <th className="py-3 px-4 text-right">CRUD</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {vehicles.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-[var(--text-muted)]">
                      {loading ? "Loading vehicles..." : "No vehicles found."}
                    </td>
                  </tr>
                ) : (
                  vehicles.map((v) => (
                    <tr key={v.id} className="hover:bg-[var(--bg-surface-muted)]/40">
                      <td className="py-3 px-4 whitespace-nowrap">
                        <VehiclePlateBadge number={v.vehicleNumberFormatted} />
                      </td>
                      <td className="py-3 px-4">{v.driverName}</td>
                      <td className="py-3 px-4 font-mono">{v.contactDetails}</td>
                      <td className="py-3 px-4">{v.belongsTo}</td>
                      <td className="py-3 px-4 text-center font-mono font-bold">
                        {v.totalTrips}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                        <button
                          type="button"
                          onClick={() => openEditVehicle(v)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--border-strong)] hover:bg-[var(--bg-surface-muted)]"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDeleteTarget({
                              tab: "vehicles",
                              id: v.id,
                              label: `Vehicle ${v.vehicleNumberFormatted}`,
                              warning:
                                "Removes this Vehicle Master record. If it has recorded trips, you will be asked to confirm cascade deletion.",
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-500/40 text-red-500 hover:bg-red-500/10"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Delete</span>
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {tab === "customers" && (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]/60 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  <th className="py-3 px-4">Name</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Phone</th>
                  <th className="py-3 px-4 text-center">Vehicles</th>
                  <th className="py-3 px-4 text-center">Trips</th>
                  <th className="py-3 px-4 text-right">CRUD</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {customers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-[var(--text-muted)]">
                      {loading ? "Loading customers..." : "No customers found."}
                    </td>
                  </tr>
                ) : (
                  customers.map((c) => (
                    <tr key={c.id} className="hover:bg-[var(--bg-surface-muted)]/40">
                      <td className="py-3 px-4 font-semibold">{c.name}</td>
                      <td className="py-3 px-4">{c.companyType}</td>
                      <td className="py-3 px-4 font-mono">{c.contactPhone || "—"}</td>
                      <td className="py-3 px-4 text-center font-mono">{c.vehicleCount}</td>
                      <td className="py-3 px-4 text-center font-mono">{c.tripCount}</td>
                      <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                        <button
                          type="button"
                          onClick={() => openEditCustomer(c)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--border-strong)] hover:bg-[var(--bg-surface-muted)]"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDeleteTarget({
                              tab: "customers",
                              id: c.id,
                              label: `Customer "${c.name}"`,
                              warning:
                                "Deletes this Customer Master record and unlinks it from historical vehicles/trips (trips themselves are preserved).",
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-500/40 text-red-500 hover:bg-red-500/10"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Delete</span>
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {tab === "payments" && (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]/60 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  <th className="py-3 px-4">Trip</th>
                  <th className="py-3 px-4">Vehicle</th>
                  <th className="py-3 px-4">Customer</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4 text-right">Paid</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">CRUD</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {payments.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-[var(--text-muted)]">
                      {loading ? "Loading payments..." : "No payment records found."}
                    </td>
                  </tr>
                ) : (
                  payments.map((p) => (
                    <tr key={p.id} className="hover:bg-[var(--bg-surface-muted)]/40">
                      <td className="py-3 px-4 font-mono font-bold">
                        #{p.serialDisplay} (T{p.tripNumber})
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <VehiclePlateBadge number={p.vehicleNumberFormatted} />
                      </td>
                      <td className="py-3 px-4">{p.belongsTo}</td>
                      <td className="py-3 px-4">{p.paymentType}</td>
                      <td className="py-3 px-4 text-right font-mono">{formatINR(p.amount)}</td>
                      <td className="py-3 px-4 text-right font-mono">
                        {formatINR(p.paidAmount)}
                      </td>
                      <td className="py-3 px-4 font-bold">{p.status}</td>
                      <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                        <button
                          type="button"
                          onClick={() => openEditPayment(p)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--border-strong)] hover:bg-[var(--bg-surface-muted)]"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDeleteTarget({
                              tab: "payments",
                              id: p.id,
                              label: `Payment for Trip #${p.serialDisplay}`,
                              warning:
                                "Removes this payment ledger entry. You can re-create a payment entry for the Trip ID later if needed.",
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-500/40 text-red-500 hover:bg-red-500/10"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Delete</span>
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {tab === "users" && (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]/60 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  <th className="py-3 px-4">Name</th>
                  <th className="py-3 px-4">Email</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4">Created (IST)</th>
                  <th className="py-3 px-4 text-right">CRUD</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {users.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-[var(--text-muted)]">
                      {loading ? "Loading users..." : "No staff users found."}
                    </td>
                  </tr>
                ) : (
                  users.map((u) => (
                    <tr key={u.id} className="hover:bg-[var(--bg-surface-muted)]/40">
                      <td className="py-3 px-4 font-semibold">
                        {u.name}{" "}
                        {u.id === currentUserId && (
                          <span className="ml-1 text-[10px] px-1.5 py-0.5 rounded bg-[#6555D9]/15 text-[#6555D9] dark:text-[#A599FF]">
                            YOU
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono">{u.email}</td>
                      <td className="py-3 px-4 uppercase font-bold">{u.role}</td>
                      <td className="py-3 px-4 font-mono text-[11px] text-[var(--text-muted)]">
                        {formatISTDateTime(u.createdAt)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                        <button
                          type="button"
                          onClick={() => openEditUser(u)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--border-strong)] hover:bg-[var(--bg-surface-muted)]"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          <span>Edit</span>
                        </button>
                        {u.id !== currentUserId && (
                          <button
                            type="button"
                            onClick={() =>
                              setDeleteTarget({
                                tab: "users",
                                id: u.id,
                                label: `Staff User "${u.email}"`,
                                warning:
                                  "Permanently revokes access and deletes this staff account and all active sessions.",
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-500/40 text-red-500 hover:bg-red-500/10"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Delete</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>

        {/* Pagination */}
        {tab !== "users" && (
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
        )}
      </div>

      {/* Create / Edit Modal */}
      {modalMode && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4">
          <div
            style={{ backgroundColor: "var(--bg-surface-solid)" }}
            className="w-full max-w-xl corporate-card overflow-hidden"
          >
            <div className="h-1 w-full fg-prism-bar" />
            <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-subtle)]">
              <h3 className="text-sm font-bold">
                {modalMode.action === "create" ? "Create" : "Edit"}{" "}
                {modalMode.tab.slice(0, -1).toUpperCase()}
              </h3>
              <button
                type="button"
                onClick={() => setModalMode(null)}
                className="p-1 rounded-lg text-[var(--text-muted)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveModal} className="p-5 space-y-3.5 text-xs">
              {modalError && (
                <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-red-500">
                  {modalError}
                </div>
              )}

              {(modalMode.tab === "vehicles" ||
                (modalMode.tab === "trips" && modalMode.action === "create")) && (
                <FleetVehicleInput
                  lookupEnabled={modalMode.tab === "trips" && modalMode.action === "create"}
                  strictRegisteredMode={modalMode.tab === "trips" && modalMode.action === "create"}
                  stateCode={form.stateCode || "TN"}
                  rtoCode={form.rtoCode || ""}
                  seriesCode={form.seriesCode || ""}
                  lastFour={form.lastFour || ""}
                  onChangeParts={(p) => setForm({ ...form, ...p })}
                  onSelectSuggestion={(v) =>
                    setForm({
                      ...form,
                      vehicleId: v.id,
                      stateCode: v.stateCode,
                      rtoCode: v.rtoCode,
                      seriesCode: v.seriesCode,
                      lastFour: v.lastFour,
                      driverName: v.driverName,
                      contactDetails: v.contactDetails,
                      belongsTo: v.ownerCompanyName || v.belongsTo,
                    })
                  }
                />
              )}

              {modalMode.tab === "trips" && modalMode.action === "create" && (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-semibold mb-1">Starting Location</label>
                    <input
                      type="text"
                      required
                      value={form.startingLocation || ""}
                      onChange={(e) => setForm({ ...form, startingLocation: e.target.value })}
                      className="w-full corporate-input px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Destination</label>
                    <input
                      type="text"
                      required
                      value={form.destination || ""}
                      onChange={(e) => setForm({ ...form, destination: e.target.value })}
                      className="w-full corporate-input px-3 py-2 text-sm"
                    />
                  </div>
                </div>
              )}

              {modalMode.tab === "vehicles" && (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-semibold mb-1">Registered Owner</label>
                    <select
                      required
                      value={form.customerId || ""}
                      onChange={(e) => {
                        const sel = customers.find((c) => c.id === e.target.value);
                        setForm({
                          ...form,
                          customerId: e.target.value,
                          belongsTo: sel?.name || form.belongsTo || "",
                        });
                      }}
                      className="w-full corporate-input px-2.5 py-2"
                    >
                      <option value="">-- Select Owner --</option>
                      {customers.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Vehicle Type</label>
                    <input
                      type="text"
                      required
                      value={form.vehicleType || "Lorry"}
                      onChange={(e) => setForm({ ...form, vehicleType: e.target.value })}
                      className="w-full corporate-input px-3 py-2"
                    />
                  </div>
                </div>
              )}

              {(modalMode.tab === "trips" || modalMode.tab === "vehicles") && (
                <>
                  <div>
                    <label className="block font-semibold mb-1">Driver Name</label>
                    <input
                      type="text"
                      required={modalMode.tab === "trips" && modalMode.action === "edit"}
                      value={form.driverName || ""}
                      onChange={(e) => setForm({ ...form, driverName: e.target.value })}
                      className="w-full corporate-input px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Contact Details</label>
                    <input
                      type="text"
                      required={modalMode.tab === "trips" && modalMode.action === "edit"}
                      value={form.contactDetails || ""}
                      onChange={(e) => setForm({ ...form, contactDetails: e.target.value })}
                      className="w-full corporate-input px-3 py-2 text-sm font-mono"
                    />
                  </div>
                  {modalMode.tab === "trips" && (
                    <div>
                      <label className="block font-semibold mb-1">Owner Company</label>
                      <input
                        type="text"
                        required
                        value={form.belongsTo || ""}
                        onChange={(e) => setForm({ ...form, belongsTo: e.target.value })}
                        className="w-full corporate-input px-3 py-2 text-sm"
                      />
                    </div>
                  )}
                </>
              )}

              {modalMode.tab === "trips" && (
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block font-semibold mb-1">Payment</label>
                    <select
                      value={form.paymentType || "CASH"}
                      onChange={(e) => setForm({ ...form, paymentType: e.target.value })}
                      className="w-full corporate-input px-2.5 py-2"
                    >
                      <option value="CASH">CASH</option>
                      <option value="CREDIT">CREDIT</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Amount (₹)</label>
                    <input
                      type="number"
                      min="0"
                      value={form.amount || "0"}
                      onChange={(e) => setForm({ ...form, amount: e.target.value })}
                      className="w-full corporate-input px-2.5 py-2 font-mono"
                    />
                  </div>
                  {modalMode.action === "create" ? (
                    <div>
                      <label className="block font-semibold mb-1">Issue Token</label>
                      <select
                        value={form.issueToken || "NONE"}
                        onChange={(e) => setForm({ ...form, issueToken: e.target.value })}
                        className="w-full corporate-input px-2.5 py-2"
                      >
                        <option value="NONE">None</option>
                        <option value="BOTH">Combined (LOAD + OUT)</option>
                        <option value="LOAD">LOAD</option>
                        <option value="OUT">OUT</option>
                      </select>
                    </div>
                  ) : (
                    <div>
                      <label className="block font-semibold mb-1">Status</label>
                      <select
                        value={form.status || "ENTERED"}
                        onChange={(e) => setForm({ ...form, status: e.target.value })}
                        className="w-full corporate-input px-2.5 py-2"
                      >
                        <option value="ENTERED">ENTERED</option>
                        <option value="LOADED">LOADED</option>
                        <option value="EXITED">EXITED</option>
                      </select>
                    </div>
                  )}
                </div>
              )}

              {modalMode.tab === "tokens" &&
                (modalMode.action === "create" ? (
                  <>
                    <div>
                      <label className="block font-semibold mb-1">Trip ID (UUID)</label>
                      <input
                        type="text"
                        required
                        value={form.tripId || ""}
                        onChange={(e) => setForm({ ...form, tripId: e.target.value })}
                        placeholder="Paste Trip UUID"
                        className="w-full corporate-input px-3 py-2 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Token Type</label>
                      <select
                        value={form.tokenType || "LOAD"}
                        onChange={(e) => setForm({ ...form, tokenType: e.target.value })}
                        className="w-full corporate-input px-3 py-2"
                      >
                        <option value="LOAD">LOAD</option>
                        <option value="OUT">OUT</option>
                      </select>
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <label className="block font-semibold mb-1">Vehicle Number</label>
                      <input
                        type="text"
                        required
                        value={form.vehicleNumberFormatted || ""}
                        onChange={(e) =>
                          setForm({ ...form, vehicleNumberFormatted: e.target.value })
                        }
                        className="w-full corporate-input px-3 py-2 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Payment Type</label>
                      <select
                        value={form.paymentType || "CASH"}
                        onChange={(e) => setForm({ ...form, paymentType: e.target.value })}
                        className="w-full corporate-input px-3 py-2"
                      >
                        <option value="CASH">CASH</option>
                        <option value="CREDIT">CREDIT</option>
                      </select>
                    </div>
                  </>
                ))}

              {modalMode.tab === "customers" && (
                <>
                  <div>
                    <label className="block font-semibold mb-1">Company / Owner Name</label>
                    <input
                      type="text"
                      required
                      value={form.name || ""}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      className="w-full corporate-input px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block font-semibold mb-1">Type</label>
                      <select
                        value={form.companyType || "COMPANY"}
                        onChange={(e) => setForm({ ...form, companyType: e.target.value })}
                        className="w-full corporate-input px-3 py-2"
                      >
                        <option value="COMPANY">COMPANY</option>
                        <option value="OWNER">OWNER</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Phone</label>
                      <input
                        type="text"
                        value={form.contactPhone || ""}
                        onChange={(e) => setForm({ ...form, contactPhone: e.target.value })}
                        className="w-full corporate-input px-3 py-2 font-mono"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Address</label>
                    <input
                      type="text"
                      value={form.address || ""}
                      onChange={(e) => setForm({ ...form, address: e.target.value })}
                      className="w-full corporate-input px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Notes</label>
                    <input
                      type="text"
                      value={form.notes || ""}
                      onChange={(e) => setForm({ ...form, notes: e.target.value })}
                      className="w-full corporate-input px-3 py-2"
                    />
                  </div>
                </>
              )}

              {modalMode.tab === "payments" && (
                <>
                  {modalMode.action === "create" && (
                    <div>
                      <label className="block font-semibold mb-1">Trip ID (UUID)</label>
                      <input
                        type="text"
                        required
                        value={form.tripId || ""}
                        onChange={(e) => setForm({ ...form, tripId: e.target.value })}
                        className="w-full corporate-input px-3 py-2 font-mono"
                      />
                    </div>
                  )}
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block font-semibold mb-1">Type</label>
                      <select
                        value={form.paymentType || "CASH"}
                        onChange={(e) => setForm({ ...form, paymentType: e.target.value })}
                        className="w-full corporate-input px-2.5 py-2"
                      >
                        <option value="CASH">CASH</option>
                        <option value="CREDIT">CREDIT</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Amount (₹)</label>
                      <input
                        type="number"
                        min="0"
                        value={form.amount || "0"}
                        onChange={(e) => setForm({ ...form, amount: e.target.value })}
                        className="w-full corporate-input px-2.5 py-2 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Paid (₹)</label>
                      <input
                        type="number"
                        min="0"
                        value={form.paidAmount || "0"}
                        onChange={(e) => setForm({ ...form, paidAmount: e.target.value })}
                        className="w-full corporate-input px-2.5 py-2 font-mono"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Reference No.</label>
                    <input
                      type="text"
                      value={form.referenceNo || ""}
                      onChange={(e) => setForm({ ...form, referenceNo: e.target.value })}
                      className="w-full corporate-input px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Notes</label>
                    <input
                      type="text"
                      value={form.notes || ""}
                      onChange={(e) => setForm({ ...form, notes: e.target.value })}
                      className="w-full corporate-input px-3 py-2"
                    />
                  </div>
                </>
              )}

              {modalMode.tab === "users" && (
                <>
                  <div>
                    <label className="block font-semibold mb-1">Full Name</label>
                    <input
                      type="text"
                      required
                      value={form.name || ""}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      className="w-full corporate-input px-3 py-2 text-sm"
                    />
                  </div>
                  {modalMode.action === "create" && (
                    <div>
                      <label className="block font-semibold mb-1">Email</label>
                      <input
                        type="email"
                        required
                        value={form.email || ""}
                        onChange={(e) => setForm({ ...form, email: e.target.value })}
                        className="w-full corporate-input px-3 py-2 text-sm"
                      />
                    </div>
                  )}
                  <div>
                    <label className="block font-semibold mb-1">Role</label>
                    <select
                      value={form.role || "staff"}
                      onChange={(e) => setForm({ ...form, role: e.target.value })}
                      className="w-full corporate-input px-3 py-2"
                    >
                      <option value="staff">STAFF</option>
                      <option value="admin">ADMIN</option>
                      <option value="viewer">VIEWER</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">
                      {modalMode.action === "create"
                        ? "Password (min 6 chars)"
                        : "Reset Password (optional, min 6 chars)"}
                    </label>
                    <input
                      type="password"
                      required={modalMode.action === "create"}
                      minLength={modalMode.action === "create" ? 6 : undefined}
                      value={
                        modalMode.action === "create"
                          ? form.password || ""
                          : form.newPassword || ""
                      }
                      onChange={(e) =>
                        setForm(
                          modalMode.action === "create"
                            ? { ...form, password: e.target.value }
                            : { ...form, newPassword: e.target.value }
                        )
                      }
                      className="w-full corporate-input px-3 py-2"
                    />
                  </div>
                </>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalMode(null)}
                  className="px-3.5 py-2 rounded-xl border border-[var(--border-strong)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="fg-btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-xl font-bold disabled:opacity-50"
                >
                  {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>Save</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4">
          <div
            style={{ backgroundColor: "var(--bg-surface-solid)" }}
            className="w-full max-w-md corporate-card overflow-hidden"
          >
            <div className="h-1 w-full bg-red-500" />
            <div className="p-5 space-y-4">
              <div className="flex items-start gap-3">
                <div className="p-2 rounded-xl bg-red-500/15 text-red-500 shrink-0">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[var(--text-primary)]">
                    Delete {deleteTarget.label}?
                  </h3>
                  <p className="text-xs text-[var(--text-muted)] mt-1 leading-relaxed">
                    {deleteTarget.warning}
                  </p>
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDeleteTarget(null)}
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold border border-[var(--border-strong)]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => confirmDelete(Boolean(deleteTarget.requiresCascade))}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-red-600 text-white hover:bg-red-500 disabled:opacity-50"
                >
                  {deleting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>
                    {deleteTarget.requiresCascade
                      ? "Confirm Cascade Delete"
                      : "Delete Permanently"}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <CombinedBillPrintPortal data={printData} />
    </div>
  );
}
