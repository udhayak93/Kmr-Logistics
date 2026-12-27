"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Save,
  Printer,
  CheckCircle2,
  AlertCircle,
  Clock,
  IndianRupee,
  UserCheck,
  Building2,
  MapPin,
  Navigation,
  Truck,
  Loader2,
  RotateCcw,
  PlusCircle,
} from "lucide-react";
import { FleetVehicleInput, VehicleSuggestion } from "./FleetVehicleInput";
import { TokenPrintModal, PrintableTokenData } from "./TokenPrintModal";
import { usePageReveal } from "@/lib/gsap-utils";
import { formatTokenIST, getISTDateString } from "@/lib/ist";

interface DriverOption {
  id: string;
  driverCode: string;
  name: string;
  mobile: string;
  isActive: boolean;
}

export function NewEntryClient() {
  const revealRef = usePageReveal([]);

  const [stateCode, setStateCode] = useState("TN");
  const [rtoCode, setRtoCode] = useState("");
  const [seriesCode, setSeriesCode] = useState("");
  const [lastFour, setLastFour] = useState("");

  const [selectedVehicle, setSelectedVehicle] = useState<VehicleSuggestion | null>(null);
  const [driversList, setDriversList] = useState<DriverOption[]>([]);
  const [selectedDriverId, setSelectedDriverId] = useState<string>("");

  const [tripDate, setTripDate] = useState(getISTDateString());
  const [startingLocation, setStartingLocation] = useState("KMR Hub, Uthukottai");
  const [destination, setDestination] = useState("");
  const [cargoDetails, setCargoDetails] = useState("");
  const [remarks, setRemarks] = useState("");
  const [paymentType, setPaymentType] = useState<"CASH" | "CREDIT">("CASH");
  const [amount, setAmount] = useState("0");

  const [defaultCash, setDefaultCash] = useState("0");
  const [defaultCredit, setDefaultCredit] = useState("0");
  const [defaultState, setDefaultState] = useState("TN");

  const [istNow, setIstNow] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successInfo, setSuccessInfo] = useState<{
    serialDisplay: string;
    tripNumber: number;
    vehicleNumberFormatted: string;
    ownerCompanyName: string;
    driverName: string;
    token?: PrintableTokenData | null;
  } | null>(null);
  const [printToken, setPrintToken] = useState<PrintableTokenData | null>(null);

  useEffect(() => {
    const tick = () => setIstNow(formatTokenIST(new Date()));
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    fetch("/api/settings")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.settings) {
          const s = data.settings;
          setDefaultState(s.defaultStatePrefix || "TN");
          setStateCode(s.defaultStatePrefix || "TN");
          const cashStr = String(s.defaultCashAmount ?? 0);
          const creditStr = String(s.defaultCreditAmount ?? 0);
          setDefaultCash(cashStr);
          setDefaultCredit(creditStr);
          setAmount(cashStr);
        }
      })
      .catch(() => {});

    fetch("/api/drivers?status=ACTIVE&pageSize=200")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.items) setDriversList(data.items);
      })
      .catch(() => {});
  }, []);

  const handlePartsChange = (parts: {
    stateCode: string;
    rtoCode: string;
    seriesCode: string;
    lastFour: string;
  }) => {
    setStateCode(parts.stateCode);
    setRtoCode(parts.rtoCode);
    setSeriesCode(parts.seriesCode);
    setLastFour(parts.lastFour);

    if (selectedVehicle) {
      const normalized = [parts.stateCode, parts.rtoCode, parts.seriesCode, parts.lastFour]
        .filter(Boolean)
        .join("");
      if (normalized !== selectedVehicle.vehicleNumberNormalized) {
        setSelectedVehicle(null);
        setSelectedDriverId("");
      }
    }
  };

  const handleSelectSuggestion = (v: VehicleSuggestion) => {
    setSelectedVehicle(v);
    setStateCode(v.stateCode);
    setRtoCode(v.rtoCode);
    setSeriesCode(v.seriesCode);
    setLastFour(v.lastFour);
    setSelectedDriverId(v.driverId || "");
    setError(null);
  };

  const handlePaymentTypeChange = (next: "CASH" | "CREDIT") => {
    setPaymentType(next);
    if (amount === defaultCash || amount === defaultCredit || amount === "0") {
      setAmount(next === "CASH" ? defaultCash : defaultCredit);
    }
  };

  const resetForm = (keepSelectedVehicle = false) => {
    if (!keepSelectedVehicle) {
      setStateCode(defaultState);
      setRtoCode("");
      setSeriesCode("");
      setLastFour("");
      setSelectedVehicle(null);
      setSelectedDriverId("");
    }
    setTripDate(getISTDateString());
    setStartingLocation("KMR Hub, Uthukottai");
    setDestination("");
    setCargoDetails("");
    setRemarks("");
    setPaymentType("CASH");
    setAmount(defaultCash);
    setError(null);
  };

  const activeTripDriver =
    driversList.find((d) => d.id === selectedDriverId) ||
    (selectedVehicle
      ? {
          id: selectedVehicle.driverId || "",
          driverCode: selectedVehicle.driverCode,
          name: selectedVehicle.driverName,
          mobile: selectedVehicle.driverMobile,
          isActive: true,
        }
      : null);

  const submitEntry = async (issueToken: "NONE" | "LOAD" | "OUT") => {
    if (submitting) return;
    setError(null);
    setSuccessInfo(null);

    if (!selectedVehicle) {
      setError("Vehicle not registered. Please select a registered vehicle from suggestions or register it first.");
      return;
    }
    if (!startingLocation.trim() || !destination.trim()) {
      setError("Starting Location and Destination are required.");
      return;
    }

    setSubmitting(true);
    const idempotencyKey =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random()}`;

    try {
      const res = await fetch("/api/trips", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          vehicleId: selectedVehicle.id,
          driverId: selectedDriverId || selectedVehicle.driverId || null,
          tripDate,
          startingLocation: startingLocation.trim(),
          destination: destination.trim(),
          cargoDetails: cargoDetails.trim(),
          remarks: remarks.trim(),
          paymentType,
          amount: Number(amount || 0),
          issueToken,
          idempotencyKey,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to save trip entry");
      }

      const issued = data.tokens?.[0] || null;
      const printable: PrintableTokenData | null = issued
        ? {
            id: issued.id,
            tokenNumber: issued.tokenNumber,
            tokenType: issued.tokenType,
            createdAt: issued.createdAt,
            paymentType: issued.paymentType,
            vehicleNumberFormatted: issued.vehicleNumberFormatted,
            printCount: issued.printCount,
          }
        : null;

      setSuccessInfo({
        serialDisplay: data.trip.serialDisplay,
        tripNumber: data.trip.tripNumber,
        vehicleNumberFormatted: data.trip.vehicleNumberFormatted,
        ownerCompanyName: data.trip.belongsTo,
        driverName: data.trip.driverName,
        token: printable,
      });

      // Update local trip count immediately so logging another trip today shows next trip number
      setSelectedVehicle((prev) =>
        prev
          ? {
              ...prev,
              totalTrips: data.trip.tripNumber,
            }
          : null
      );

      if (printable) {
        setPrintToken(printable);
      }

      // Reset route fields while preserving vehicle selection option or allowing clear
      resetForm(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save trip entry");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div ref={revealRef} className="max-w-5xl mx-auto space-y-6">
      <div
        data-gsap="page-header"
        className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
      >
        <div>
          <h1 className="text-xl sm:text-2xl font-black tracking-tight text-[var(--text-primary)]">
            Trip Entry
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">
            Search any registered Vehicle Number to automatically fetch Owner &amp; Driver details from the database.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/vehicles"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)]"
          >
            <PlusCircle className="h-3.5 w-3.5 text-[#6555D9]" />
            <span>Register New Vehicle</span>
          </Link>
          <div className="hidden sm:inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-mono text-[var(--text-secondary)]">
            <Clock className="h-3.5 w-3.5 text-amber-500" />
            <span>{istNow || "Asia/Kolkata (IST)"}</span>
          </div>
        </div>
      </div>

      {successInfo && (
        <div className="corporate-card p-4 border-emerald-500/40 bg-emerald-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-emerald-800 dark:text-emerald-200">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400 mt-0.5" />
            <div className="text-xs sm:text-sm">
              <p className="font-semibold">
                Trip Serial #{successInfo.serialDisplay} saved for{" "}
                <span className="font-mono">{successInfo.vehicleNumberFormatted}</span> (Trip #
                {successInfo.tripNumber})
              </p>
              <p className="text-xs mt-0.5 opacity-90">
                Owner: {successInfo.ownerCompanyName} • Driver: {successInfo.driverName}
                {successInfo.token
                  ? ` • Token: ${successInfo.token.tokenNumber}`
                  : ""}
              </p>
            </div>
          </div>
          {successInfo.token && (
            <button
              type="button"
              onClick={() => setPrintToken(successInfo.token!)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-700 text-white hover:bg-emerald-600 shrink-0"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Print {successInfo.token.tokenNumber}</span>
            </button>
          )}
        </div>
      )}

      {error && (
        <div className="corporate-card p-4 border-red-500/40 bg-red-500/10 flex items-start gap-2.5 text-xs sm:text-sm text-red-700 dark:text-red-300">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <div data-gsap="fade-up" className="corporate-card overflow-hidden">
        <div className="h-1 w-full fg-prism-bar" />
        <div className="p-5 sm:p-6 space-y-6">
          {/* Primary Vehicle Number Search & Autocomplete */}
          <FleetVehicleInput
            stateCode={stateCode}
            rtoCode={rtoCode}
            seriesCode={seriesCode}
            lastFour={lastFour}
            onChangeParts={handlePartsChange}
            onSelectSuggestion={handleSelectSuggestion}
            selectedVehicle={selectedVehicle}
            strictRegisteredMode={true}
          />

          {/* Auto-Fetched Database Details Card (Vehicle + Owner + Driver) */}
          {selectedVehicle && (
            <div className="rounded-2xl border border-[#6555D9]/30 bg-[var(--bg-surface-muted)]/60 p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xs font-black uppercase tracking-wider text-[#6555D9] dark:text-[#A599FF]">
                  Auto-Fetched Fleet Details (Database Verified)
                </h2>
                <span className="text-[11px] text-[var(--text-muted)]">
                  Completed Trips: <strong className="font-mono text-[var(--text-primary)]">{selectedVehicle.totalTrips}</strong>
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 text-xs">
                {/* Vehicle Card */}
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    <Truck className="h-3.5 w-3.5 text-sky-500" />
                    <span>Vehicle Information</span>
                  </div>
                  <div className="font-mono font-black text-base text-[var(--text-primary)]">
                    {selectedVehicle.vehicleNumberFormatted}
                  </div>
                  <div className="text-[var(--text-secondary)]">
                    Type: <strong>{selectedVehicle.vehicleType}</strong>
                  </div>
                </div>

                {/* Owner Card */}
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    <Building2 className="h-3.5 w-3.5 text-[#6555D9]" />
                    <span>Owner Master</span>
                  </div>
                  <div className="font-bold text-sm text-[var(--text-primary)]">
                    {selectedVehicle.ownerCompanyName}
                  </div>
                  <div className="text-[var(--text-secondary)] space-y-0.5">
                    <div>Owner: <strong>{selectedVehicle.ownerName}</strong></div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono">{selectedVehicle.ownerMobile || "—"}</span>
                      <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[var(--bg-surface-muted)]">
                        {selectedVehicle.ownerCode || selectedVehicle.customerId?.slice(0, 8)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Driver Card */}
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    <UserCheck className="h-3.5 w-3.5 text-[#12A89A]" />
                    <span>Assigned Driver</span>
                  </div>
                  <div className="font-bold text-sm text-[var(--text-primary)]">
                    {activeTripDriver?.name || "Unassigned"}
                  </div>
                  <div className="text-[var(--text-secondary)] flex items-center justify-between gap-2">
                    <span className="font-mono">{activeTripDriver?.mobile || "—"}</span>
                    {activeTripDriver?.driverCode && (
                      <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[var(--bg-surface-muted)]">
                        {activeTripDriver.driverCode}
                      </span>
                    )}
                  </div>
                  {driversList.length > 0 && (
                    <div className="pt-1">
                      <select
                        value={selectedDriverId}
                        onChange={(e) => setSelectedDriverId(e.target.value)}
                        aria-label="Trip Driver Selection"
                        className="w-full corporate-input px-2 py-1 text-[11px]"
                      >
                        <option value="">
                          Default Assigned ({selectedVehicle.driverName})
                        </option>
                        {driversList.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.driverCode} — {d.name} ({d.mobile})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Trip Entry Fields */}
          <div className="border-t border-[var(--border-subtle)] pt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                Trip Date (IST) <span className="text-red-500">*</span>
              </label>
              <input
                type="date"
                required
                value={tripDate}
                onChange={(e) => setTripDate(e.target.value)}
                className="w-full corporate-input px-3.5 py-2.5 text-sm font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                Starting Location <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <MapPin className="h-4 w-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={startingLocation}
                  onChange={(e) => setStartingLocation(e.target.value)}
                  placeholder="e.g., Uthukottai Quarry / Hub"
                  className="w-full corporate-input pl-9 pr-3.5 py-2.5 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                Destination <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <Navigation className="h-4 w-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                  placeholder="e.g., Chennai Port / Sriperumbudur"
                  className="w-full corporate-input pl-9 pr-3.5 py-2.5 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                Cargo / Material Details
              </label>
              <input
                type="text"
                value={cargoDetails}
                onChange={(e) => setCargoDetails(e.target.value)}
                placeholder="e.g., Blue Metal 20mm / M-Sand"
                className="w-full corporate-input px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                Trip Amount (INR)
              </label>
              <div className="relative">
                <IndianRupee className="h-4 w-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0"
                  className="w-full corporate-input pl-9 pr-3.5 py-2.5 text-sm font-mono tabular-nums"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                Remarks / Notes
              </label>
              <input
                type="text"
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="Optional trip remarks"
                className="w-full corporate-input px-3.5 py-2.5 text-sm"
              />
            </div>
          </div>

          {/* Payment Type Selector */}
          <div className="border-t border-[var(--border-subtle)] pt-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-2">
                Payment Type for This Trip <span className="text-red-500">*</span>
              </label>
              <div className="inline-flex rounded-lg p-1 bg-[var(--bg-surface-muted)] border border-[var(--border-subtle)]">
                <button
                  type="button"
                  onClick={() => handlePaymentTypeChange("CASH")}
                  className={`px-5 py-2 rounded-md text-xs font-bold tracking-wider transition-all ${
                    paymentType === "CASH"
                      ? "bg-emerald-600 text-white shadow-xs"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  CASH
                </button>
                <button
                  type="button"
                  onClick={() => handlePaymentTypeChange("CREDIT")}
                  className={`px-5 py-2 rounded-md text-xs font-bold tracking-wider transition-all ${
                    paymentType === "CREDIT"
                      ? "bg-amber-600 text-white shadow-xs"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  CREDIT
                </button>
              </div>
            </div>

            <div className="text-xs text-[var(--text-muted)]">
              Multiple trips for the same vehicle on the same date are supported automatically.
            </div>
          </div>

          {/* Action Buttons */}
          <div className="border-t border-[var(--border-subtle)] pt-5 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => resetForm(false)}
              disabled={submitting}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg text-xs font-medium border border-[var(--border-strong)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] transition-colors"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Clear</span>
            </button>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={submitting || !selectedVehicle}
                onClick={() => submitEntry("NONE")}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg text-xs font-semibold border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] transition-colors disabled:opacity-50"
              >
                {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                <span>Save Trip</span>
              </button>

              <button
                type="button"
                disabled={submitting || !selectedVehicle}
                onClick={() => submitEntry("LOAD")}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg text-xs font-semibold bg-amber-600 text-white hover:bg-amber-500 transition-colors shadow-xs disabled:opacity-50"
              >
                {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Printer className="h-3.5 w-3.5" />}
                <span>Save Trip &amp; LOAD Token</span>
              </button>

              <button
                type="button"
                disabled={submitting || !selectedVehicle}
                onClick={() => submitEntry("OUT")}
                className="fg-btn-primary inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold tracking-wide disabled:opacity-50"
              >
                {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Printer className="h-3.5 w-3.5" />}
                <span>Save Trip &amp; OUT Token</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <TokenPrintModal token={printToken} onClose={() => setPrintToken(null)} />
    </div>
  );
}
