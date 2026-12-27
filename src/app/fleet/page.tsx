"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Activity, CalendarDays, ClipboardList, Download, Gauge, Plus, RefreshCw, Truck, Users } from "lucide-react";

type Vehicle = {
  id: string; vehicle_number: string; driver_name: string; owner: string;
  trips: number; total_km: number; last_trip_at: string | null;
};
type Owner = { owner: string; total_vehicles: number; vehicles_run: number; trips: number; total_km: number };
type Trip = {
  id: string; serial_display: string; trip_number: number; vehicle_number: string;
  driver_name: string; owner: string; start_km: number | null; end_km: number | null;
  total_km: number | null; from_location: string | null; to_location: string | null; entry_at: string;
};
type Report = { period: string; summary: { trips: number; vehicles: number; totalKm: number }; owners: Owner[]; vehicles: Vehicle[]; trips: Trip[] };

const today = () => {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  return parts;
};
const number = (value: number) => new Intl.NumberFormat("en-IN").format(value || 0);

export default function FleetManagementPage() {
  const [report, setReport] = useState<Report | null>(null);
  const [period, setPeriod] = useState<"daily" | "monthly">("daily");
  const [date, setDate] = useState(today);
  const [month, setMonth] = useState(today().slice(0, 7));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [form, setForm] = useState({ vehicleId: "", date: today(), startKm: "", endKm: "", fromLocation: "", toLocation: "" });

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const query = period === "monthly" ? `month=${month}` : `date=${date}`;
      const [reportRes, vehicleRes] = await Promise.all([
        fetch(`/api/fleet?${query}`, { cache: "no-store" }),
        fetch("/api/vehicles?page=1&pageSize=100", { cache: "no-store" }),
      ]);
      const reportData = await reportRes.json();
      const vehicleData = await vehicleRes.json();
      if (!reportRes.ok) throw new Error(reportData.error || "Could not load reports");
      if (!vehicleRes.ok) throw new Error(vehicleData.error || "Could not load vehicles");
      setReport(reportData);
      setVehicles(vehicleData.items || []);
      setForm((current) => ({ ...current, vehicleId: current.vehicleId || vehicleData.items?.[0]?.id || "" }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load fleet dashboard");
    } finally { setLoading(false); }
  }, [period, date, month]);

  useEffect(() => { void load(); }, [load]);

  const owners = report?.owners || [];
  const tripCount = report?.summary.trips || 0;
  const runningCount = report?.summary.vehicles || 0;
  const totalKm = report?.summary.totalKm || 0;
  const availableVehicles = useMemo(() => vehicles, [vehicles]);

  async function saveTrip(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setNotice(""); setError("");
    try {
      const response = await fetch("/api/fleet", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Trip could not be saved");
      setNotice(`Trip ${data.trip.serialDisplay} saved successfully.`);
      setForm((current) => ({ ...current, startKm: current.endKm, endKm: "", fromLocation: current.toLocation, toLocation: "" }));
      await load();
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to save trip"); }
    finally { setSaving(false); }
  }

  function exportCsv() {
    if (!report) return;
    const rows = [
      ["Owner", "Vehicle", "Driver", "Trips", "KM"],
      ...report.vehicles.map((v) => [v.owner, v.vehicle_number, v.driver_name, String(v.trips), String(v.total_km)]),
    ];
    const csv = rows.map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a"); anchor.href = url; anchor.download = `kmr-fleet-${period === "monthly" ? month : date}.csv`; anchor.click(); URL.revokeObjectURL(url);
  }

  return (
    <main className="min-h-screen fg-glass-canvas px-4 py-6 text-[var(--text-primary)] md:px-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <header className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.25em] text-indigo-400">KMR LOGISTICS</p>
            <h1 className="mt-1 text-3xl font-black tracking-tight">Fleet Management</h1>
            <p className="mt-1 text-sm text-[var(--text-muted)]">Owner-wise vehicle activity, trip entries and kilometre reports.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <a href="/" className="rounded-xl border border-[var(--border-strong)] px-4 py-2 text-sm font-semibold">Main CRM</a>
            <button onClick={() => void load()} className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-strong)] px-4 py-2 text-sm font-semibold"><RefreshCw size={16}/> Refresh</button>
            <button onClick={exportCsv} className="inline-flex items-center gap-2 rounded-xl fg-btn-primary px-4 py-2 text-sm font-semibold"><Download size={16}/> Export CSV</button>
          </div>
        </header>

        <section className="grid gap-3 sm:grid-cols-3">
          {[
            { label: "Trips in period", value: number(tripCount), icon: ClipboardList },
            { label: "Vehicles operated", value: number(runningCount), icon: Truck },
            { label: "Total distance", value: `${number(totalKm)} km`, icon: Gauge },
          ].map((item) => <div key={item.label} className="corporate-card p-5"><div className="flex items-center justify-between text-sm text-[var(--text-muted)]"><span>{item.label}</span><item.icon size={19}/></div><p className="mt-3 text-3xl font-black tabular-nums">{item.value}</p></div>)}
        </section>

        <section className="corporate-card p-5">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div><h2 className="text-lg font-bold">Reports</h2><p className="text-sm text-[var(--text-muted)]">Daily and monthly owner / vehicle summary.</p></div>
            <div className="flex flex-wrap items-center gap-2">
              <select value={period} onChange={(e) => setPeriod(e.target.value as "daily" | "monthly")} className="corporate-input px-3 py-2 text-sm"><option value="daily">Daily</option><option value="monthly">Monthly</option></select>
              {period === "daily" ? <input aria-label="Report date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className="corporate-input px-3 py-2 text-sm"/> : <input aria-label="Report month" type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="corporate-input px-3 py-2 text-sm"/>}
            </div>
          </div>
          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[650px] text-left text-sm">
              <thead className="text-xs uppercase tracking-wider text-[var(--text-muted)]"><tr><th className="pb-3">Owner</th><th className="pb-3">Total Vehicles</th><th className="pb-3">Vehicles Run</th><th className="pb-3">Trips</th><th className="pb-3 text-right">KM</th></tr></thead>
              <tbody>{owners.map((owner) => <tr key={owner.owner} className="border-t border-[var(--border-subtle)]"><td className="py-3 font-semibold">{owner.owner}</td><td>{number(owner.total_vehicles)}</td><td>{number(owner.vehicles_run)}</td><td>{number(owner.trips)}</td><td className="text-right font-bold tabular-nums">{number(owner.total_km)}</td></tr>)}
                {owners.length === 0 && <tr><td colSpan={5} className="py-6 text-center text-[var(--text-muted)]">No owner / vehicle records found. Add vehicles in the main CRM first.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>

        <section className="grid gap-5 lg:grid-cols-[0.9fr_1.1fr]">
          <div className="corporate-card p-5">
            <div className="mb-4 flex items-center gap-2"><Plus size={19}/><h2 className="text-lg font-bold">Enter a Trip</h2></div>
            <form onSubmit={saveTrip} className="space-y-3">
              <label className="block text-sm font-medium">Vehicle<select required value={form.vehicleId} onChange={(e) => setForm({ ...form, vehicleId: e.target.value })} className="corporate-input mt-1 w-full px-3 py-2.5"><option value="">Select vehicle</option>{availableVehicles.map((v) => <option key={v.id} value={v.id}>{v.vehicle_number} — {v.owner}</option>)}</select></label>
              <label className="block text-sm font-medium">Trip date<input required type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} className="corporate-input mt-1 w-full px-3 py-2.5"/></label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block text-sm font-medium">Start KM<input required min="0" step="1" type="number" value={form.startKm} onChange={(e) => setForm({ ...form, startKm: e.target.value })} className="corporate-input mt-1 w-full px-3 py-2.5" placeholder="e.g. 12000"/></label>
                <label className="block text-sm font-medium">End KM<input required min="0" step="1" type="number" value={form.endKm} onChange={(e) => setForm({ ...form, endKm: e.target.value })} className="corporate-input mt-1 w-full px-3 py-2.5" placeholder="e.g. 12080"/></label>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="block text-sm font-medium">From<input required value={form.fromLocation} onChange={(e) => setForm({ ...form, fromLocation: e.target.value })} className="corporate-input mt-1 w-full px-3 py-2.5" placeholder="Starting place"/></label>
                <label className="block text-sm font-medium">To<input required value={form.toLocation} onChange={(e) => setForm({ ...form, toLocation: e.target.value })} className="corporate-input mt-1 w-full px-3 py-2.5" placeholder="Destination"/></label>
              </div>
              {form.startKm && form.endKm && Number(form.endKm) >= Number(form.startKm) && <p className="rounded-lg bg-emerald-500/10 px-3 py-2 text-sm font-bold text-emerald-400">Trip distance: {number(Number(form.endKm) - Number(form.startKm))} km</p>}
              <button disabled={saving || !vehicles.length} className="inline-flex w-full items-center justify-center gap-2 rounded-xl fg-btn-primary px-4 py-3 font-bold disabled:opacity-50">{saving ? "Saving..." : "Save Trip Entry"}</button>
            </form>
            {notice && <p role="status" className="mt-3 text-sm font-semibold text-emerald-400">{notice}</p>}
            {error && <p role="alert" className="mt-3 text-sm font-semibold text-rose-400">{error}</p>}
          </div>

          <div className="corporate-card p-5">
            <div className="mb-4 flex items-center justify-between"><div><h2 className="text-lg font-bold">Vehicle Activity</h2><p className="text-sm text-[var(--text-muted)]">{report?.period || "Loading report"}</p></div><Activity size={20}/></div>
            {loading ? <p className="py-8 text-center text-sm text-[var(--text-muted)]">Loading fleet data...</p> : <div className="max-h-[520px] overflow-auto">
              <table className="w-full min-w-[560px] text-left text-sm">
                <thead className="sticky top-0 bg-[var(--bg-surface-solid)] text-xs uppercase text-[var(--text-muted)]"><tr><th className="pb-3">Vehicle / Owner</th><th className="pb-3">Trips</th><th className="pb-3 text-right">KM</th></tr></thead>
                <tbody>{(report?.vehicles || []).map((v) => <tr key={v.id} className="border-t border-[var(--border-subtle)]"><td className="py-3"><div className="font-bold">{v.vehicle_number}</div><div className="text-xs text-[var(--text-muted)]">{v.owner} · {v.driver_name}</div></td><td>{number(v.trips)}</td><td className="text-right font-bold tabular-nums">{number(v.total_km)}</td></tr>)}</tbody>
              </table>
            </div>}
          </div>
        </section>

        <section className="corporate-card p-5">
          <div className="mb-4 flex items-center gap-2"><CalendarDays size={19}/><h2 className="text-lg font-bold">Trip History</h2></div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] text-left text-sm">
              <thead className="text-xs uppercase text-[var(--text-muted)]"><tr><th className="pb-3">Trip</th><th className="pb-3">Vehicle</th><th className="pb-3">Owner</th><th className="pb-3">Route</th><th className="pb-3">KM</th><th className="pb-3 text-right">Distance</th></tr></thead>
              <tbody>{(report?.trips || []).map((trip) => <tr key={trip.id} className="border-t border-[var(--border-subtle)]"><td className="py-3 font-semibold">#{trip.serial_display} / {trip.trip_number}</td><td>{trip.vehicle_number}</td><td>{trip.owner}</td><td>{trip.from_location || "—"} → {trip.to_location || "—"}</td><td>{trip.start_km ?? "—"} – {trip.end_km ?? "—"}</td><td className="text-right font-bold">{trip.total_km == null ? "—" : `${number(trip.total_km)} km`}</td></tr>)}
                {(!report?.trips || report.trips.length === 0) && <tr><td colSpan={6} className="py-6 text-center text-[var(--text-muted)]">No trips recorded for this period.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
        <footer className="flex items-center justify-between text-xs text-[var(--text-muted)]"><span>© KMR Logistics · Manual fleet register</span><span className="inline-flex items-center gap-1"><Users size={13}/> Operator entry enabled</span></footer>
      </div>
    </main>
  );
}
