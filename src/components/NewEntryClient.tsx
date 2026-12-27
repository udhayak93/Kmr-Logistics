"use client";

import React, { useEffect, useState } from "react";
import {
  Save,
  Printer,
  CheckCircle2,
  AlertCircle,
  Clock,
  IndianRupee,
  User,
  Phone,
  Building2,
  Loader2,
  RotateCcw,
} from "lucide-react";
import { FleetVehicleInput, VehicleSuggestion } from "./FleetVehicleInput";
import { TokenPrintModal, PrintableTokenData } from "./TokenPrintModal";
import { usePageReveal } from "@/lib/gsap-utils";
import { formatTokenIST } from "@/lib/ist";

export function NewEntryClient() {
  const revealRef = usePageReveal([]);

  const [stateCode, setStateCode] = useState("TN");
  const [rtoCode, setRtoCode] = useState("");
  const [seriesCode, setSeriesCode] = useState("");
  const [lastFour, setLastFour] = useState("");

  const [selectedVehicle, setSelectedVehicle] = useState<VehicleSuggestion | null>(null);
  const [driverName, setDriverName] = useState("");
  const [contactDetails, setContactDetails] = useState("");
  const [belongsTo, setBelongsTo] = useState("");
  const [paymentType, setPaymentType] = useState<"CASH" | "CREDIT">("CASH");
  const [amount, setAmount] = useState("0");
  const [updateVehicleMaster, setUpdateVehicleMaster] = useState(true);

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
    token?: PrintableTokenData | null;
  } | null>(null);
  const [printToken, setPrintToken] = useState<PrintableTokenData | null>(null);

  // Live IST clock for Entry Date & Time preview
  useEffect(() => {
    const tick = () => setIstNow(formatTokenIST(new Date()));
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, []);

  // Load corporate defaults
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
      }
    }
  };

  const handleSelectSuggestion = (v: VehicleSuggestion) => {
    setSelectedVehicle(v);
    setStateCode(v.stateCode);
    setRtoCode(v.rtoCode);
    setSeriesCode(v.seriesCode);
    setLastFour(v.lastFour);
    setDriverName(v.driverName);
    setContactDetails(v.contactDetails);
    setBelongsTo(v.belongsTo);
    setError(null);
  };

  const handlePaymentTypeChange = (next: "CASH" | "CREDIT") => {
    setPaymentType(next);
    if (amount === defaultCash || amount === defaultCredit || amount === "0") {
      setAmount(next === "CASH" ? defaultCash : defaultCredit);
    }
  };

  const resetForm = () => {
    setStateCode(defaultState);
    setRtoCode("");
    setSeriesCode("");
    setLastFour("");
    setSelectedVehicle(null);
    setDriverName("");
    setContactDetails("");
    setBelongsTo("");
    setPaymentType("CASH");
    setAmount(defaultCash);
    setError(null);
  };

  const submitEntry = async (issueToken: "NONE" | "LOAD" | "OUT") => {
    setError(null);
    setSuccessInfo(null);

    if (!rtoCode.trim() || lastFour.trim().length !== 4) {
      setError("Please enter a valid RTO code and 4-digit vehicle number.");
      return;
    }
    if (!driverName.trim() || !contactDetails.trim() || !belongsTo.trim()) {
      setError("Driver Name, Contact Details, and Belongs To are required.");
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
          stateCode,
          rtoCode,
          seriesCode,
          lastFour,
          driverName,
          contactDetails,
          belongsTo,
          paymentType,
          amount: Number(amount || 0),
          updateVehicleMaster,
          issueToken,
          idempotencyKey,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to save vehicle entry");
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
        token: printable,
      });

      if (printable) {
        setPrintToken(printable);
      }

      resetForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save entry");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div ref={revealRef} className="max-w-4xl mx-auto space-y-6">
      <div
        data-gsap="page-header"
        className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
      >
        <div>
          <h1 className="text-xl sm:text-2xl font-black tracking-tight text-[var(--text-primary)]">
            New Vehicle Entry
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">
            Register a new vehicle or search existing fleet by last 4 digits to auto-populate details.
          </p>
        </div>

        <div className="inline-flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-mono text-[var(--text-secondary)]">
          <Clock className="h-3.5 w-3.5 text-amber-500" />
          <span>{istNow || "Asia/Kolkata (IST)"}</span>
        </div>
      </div>

      {successInfo && (
        <div className="corporate-card p-4 border-emerald-500/40 bg-emerald-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-emerald-800 dark:text-emerald-200">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400 mt-0.5" />
            <div className="text-xs sm:text-sm">
              <p className="font-semibold">
                Entry #{successInfo.serialDisplay} saved for{" "}
                <span className="font-mono">{successInfo.vehicleNumberFormatted}</span> (Trip #
                {successInfo.tripNumber})
              </p>
              {successInfo.token && (
                <p className="text-xs mt-0.5 opacity-90">
                  Generated {successInfo.token.tokenType} Token:{" "}
                  <strong className="font-mono">{successInfo.token.tokenNumber}</strong>
                </p>
              )}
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
        {/* FleetGate-Style Segmented Vehicle Number + Instant Suggestions */}
        <FleetVehicleInput
          stateCode={stateCode}
          rtoCode={rtoCode}
          seriesCode={seriesCode}
          lastFour={lastFour}
          onChangeParts={handlePartsChange}
          onSelectSuggestion={handleSelectSuggestion}
          selectedVehicle={selectedVehicle}
        />

        <div className="border-t border-[var(--border-subtle)] pt-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Driver Name */}
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
              Driver Name <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <User className="h-4 w-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                required
                value={driverName}
                onChange={(e) => setDriverName(e.target.value)}
                placeholder="Enter driver full name"
                className="w-full corporate-input pl-9 pr-3.5 py-2.5 text-sm"
              />
            </div>
          </div>

          {/* Contact Details */}
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
              Contact Details <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <Phone className="h-4 w-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="tel"
                required
                value={contactDetails}
                onChange={(e) => setContactDetails(e.target.value)}
                placeholder="Mobile number (e.g. 9876543210)"
                className="w-full corporate-input pl-9 pr-3.5 py-2.5 text-sm font-mono"
              />
            </div>
          </div>

          {/* Belongs To */}
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
              Belongs To (Company Name / Owner Name) <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <Building2 className="h-4 w-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                required
                value={belongsTo}
                onChange={(e) => setBelongsTo(e.target.value)}
                placeholder="e.g., Sri Murugan Infra / Ramesh"
                className="w-full corporate-input pl-9 pr-3.5 py-2.5 text-sm"
              />
            </div>
          </div>

          {/* Trip Charge Amount (INR) */}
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
        </div>

        {/* Payment Type Selector (Always selectable for every trip) */}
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

          {selectedVehicle && (
            <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
              <input
                type="checkbox"
                checked={updateVehicleMaster}
                onChange={(e) => setUpdateVehicleMaster(e.target.checked)}
                className="rounded border-slate-300 text-sky-600 focus:ring-sky-500"
              />
              <span>Update saved Vehicle Master details if modified</span>
            </label>
          )}
        </div>

        {/* Action Buttons */}
        <div className="border-t border-[var(--border-subtle)] pt-5 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={resetForm}
            disabled={submitting}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg text-xs font-medium border border-[var(--border-strong)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] transition-colors"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Clear</span>
          </button>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={submitting}
              onClick={() => submitEntry("NONE")}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg text-xs font-semibold border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] transition-colors disabled:opacity-50"
            >
              {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              <span>Save Entry Only</span>
            </button>

            <button
              type="button"
              disabled={submitting}
              onClick={() => submitEntry("LOAD")}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg text-xs font-semibold bg-amber-600 text-white hover:bg-amber-500 transition-colors shadow-xs disabled:opacity-50"
            >
              {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Printer className="h-3.5 w-3.5" />}
              <span>Save &amp; Issue LOAD Token</span>
            </button>

            <button
              type="button"
              disabled={submitting}
              onClick={() => submitEntry("OUT")}
              className="fg-btn-primary inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold tracking-wide disabled:opacity-50"
            >
              {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Printer className="h-3.5 w-3.5" />}
              <span>Save &amp; Issue OUT Token</span>
            </button>
          </div>
        </div>
        </div>
      </div>

      <TokenPrintModal
        token={printToken}
        onClose={() => setPrintToken(null)}
      />
    </div>
  );
}
