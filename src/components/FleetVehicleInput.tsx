"use client";

import React, { useEffect, useRef, useState } from "react";
import { Search, CheckCircle2, Sparkles, Truck, History } from "lucide-react";
import { STATE_PREFIXES } from "@/lib/vehicle";
import { animatePanelIn } from "@/lib/gsap-utils";
import { formatISTDate } from "@/lib/ist";

export interface VehicleSuggestion {
  id: string;
  stateCode: string;
  rtoCode: string;
  seriesCode: string;
  lastFour: string;
  vehicleNumberFormatted: string;
  vehicleNumberNormalized: string;
  driverName: string;
  contactDetails: string;
  belongsTo: string;
  customerId: string | null;
  totalTrips: number;
  lastVisitAt: string | null;
}

interface FleetVehicleInputProps {
  stateCode: string;
  rtoCode: string;
  seriesCode: string;
  lastFour: string;
  onChangeParts: (parts: {
    stateCode: string;
    rtoCode: string;
    seriesCode: string;
    lastFour: string;
  }) => void;
  onSelectSuggestion: (vehicle: VehicleSuggestion) => void;
  selectedVehicle: VehicleSuggestion | null;
}

export function FleetVehicleInput({
  stateCode,
  rtoCode,
  seriesCode,
  lastFour,
  onChangeParts,
  onSelectSuggestion,
  selectedVehicle,
}: FleetVehicleInputProps) {
  const rtoRef = useRef<HTMLInputElement | null>(null);
  const seriesRef = useRef<HTMLInputElement | null>(null);
  const lastFourRef = useRef<HTMLInputElement | null>(null);
  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [quickQuery, setQuickQuery] = useState("");
  const [suggestions, setSuggestions] = useState<VehicleSuggestion[]>([]);
  const [searching, setSearching] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);

  const activeSearchTerm = quickQuery.trim() || (lastFour.length >= 2 ? lastFour : "");

  useEffect(() => {
    const clean = activeSearchTerm.replace(/[^A-Za-z0-9]/g, "");
    if (clean.length < 2) {
      const t = setTimeout(() => {
        setSuggestions([]);
        setDropdownOpen(false);
      }, 0);
      return () => clearTimeout(t);
    }

    // Do not reopen dropdown if user already selected a matching vehicle unless quickQuery changed
    if (
      selectedVehicle &&
      !quickQuery &&
      selectedVehicle.lastFour === lastFour &&
      selectedVehicle.rtoCode === rtoCode
    ) {
      return;
    }

    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(`/api/vehicles/suggest?q=${encodeURIComponent(clean)}`);
        if (res.ok) {
          const data = await res.json();
          setSuggestions(data.suggestions || []);
          setDropdownOpen((data.suggestions || []).length > 0);
        }
      } finally {
        setSearching(false);
      }
    }, 150);

    return () => clearTimeout(timer);
  }, [activeSearchTerm, lastFour, rtoCode, quickQuery, selectedVehicle]);

  useEffect(() => {
    if (dropdownOpen && dropdownRef.current) {
      animatePanelIn(dropdownRef.current);
    }
  }, [dropdownOpen, suggestions.length]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const handleSelect = (v: VehicleSuggestion) => {
    setQuickQuery("");
    setDropdownOpen(false);
    onSelectSuggestion(v);
  };

  return (
    <div ref={containerRef} className="space-y-3 relative">
      {/* Quick Search by Last 4 Digits */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <label className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
          Vehicle Number (FleetGate Instant Lookup)
        </label>
        <div className="relative w-full sm:w-64">
          <Search className="h-3.5 w-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={quickQuery}
            onChange={(e) => setQuickQuery(e.target.value.toUpperCase())}
            placeholder="Quick search last 4 digits (e.g. 4567)"
            className="w-full corporate-input pl-8 pr-3 py-1.5 text-xs font-mono"
            aria-label="Quick search existing vehicle by last 4 digits"
          />
          {searching && (
            <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] text-[var(--text-muted)]">
              …
            </span>
          )}
        </div>
      </div>

      {/* Segmented License Plate Input */}
      <div className="grid grid-cols-12 gap-2.5 items-end p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]/50">
        {/* State Dropdown */}
        <div className="col-span-4 sm:col-span-3">
          <label className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-1">
            State
          </label>
          <select
            value={stateCode}
            onChange={(e) => {
              onChangeParts({ stateCode: e.target.value, rtoCode, seriesCode, lastFour });
              rtoRef.current?.focus();
            }}
            className="w-full corporate-input px-2.5 py-2.5 text-sm font-mono font-bold"
            aria-label="State Registration Prefix"
          >
            {STATE_PREFIXES.map((s) => (
              <option key={s.code} value={s.code}>
                {s.code}
              </option>
            ))}
          </select>
        </div>

        {/* RTO Code */}
        <div className="col-span-3 sm:col-span-2">
          <label className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-1">
            RTO
          </label>
          <input
            ref={rtoRef}
            type="text"
            inputMode="numeric"
            maxLength={2}
            value={rtoCode}
            onChange={(e) => {
              const val = e.target.value.toUpperCase().replace(/[^0-9A-Z]/g, "").slice(0, 2);
              onChangeParts({ stateCode, rtoCode: val, seriesCode, lastFour });
              if (val.length === 2) seriesRef.current?.focus();
            }}
            placeholder="20"
            className="w-full corporate-input px-2.5 py-2.5 text-center text-sm sm:text-base font-mono font-bold uppercase tracking-wider"
            aria-label="RTO District Code"
          />
        </div>

        {/* Series Code */}
        <div className="col-span-5 sm:col-span-3">
          <label className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-1">
            Series
          </label>
          <input
            ref={seriesRef}
            type="text"
            maxLength={3}
            value={seriesCode}
            onKeyDown={(e) => {
              if (e.key === "Backspace" && !seriesCode) {
                rtoRef.current?.focus();
              }
            }}
            onChange={(e) => {
              const val = e.target.value.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 3);
              onChangeParts({ stateCode, rtoCode, seriesCode: val, lastFour });
            }}
            placeholder="AB"
            className="w-full corporate-input px-2.5 py-2.5 text-center text-sm sm:text-base font-mono font-bold uppercase tracking-wider"
            aria-label="Vehicle Series Letters"
          />
        </div>

        {/* Last 4 Digits (Instant Search Trigger) */}
        <div className="col-span-12 sm:col-span-4">
          <label className="block text-[10px] font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-400 mb-1">
            Last 4 Digits (Lookup)
          </label>
          <input
            ref={lastFourRef}
            type="text"
            inputMode="numeric"
            maxLength={4}
            value={lastFour}
            onFocus={() => {
              if (suggestions.length > 0) setDropdownOpen(true);
            }}
            onKeyDown={(e) => {
              if (e.key === "Backspace" && !lastFour) {
                seriesRef.current?.focus();
              }
            }}
            onChange={(e) => {
              const val = e.target.value.replace(/[^0-9]/g, "").slice(0, 4);
              onChangeParts({ stateCode, rtoCode, seriesCode, lastFour: val });
            }}
            placeholder="4567"
            className="w-full corporate-input px-3 py-2.5 text-center text-base sm:text-lg font-mono font-black tracking-[0.2em] border-[#6555D9]/55 focus:border-[#6555D9]"
            aria-label="Last 4 Digits of Vehicle Number"
          />
        </div>
      </div>

      {/* Status Banner */}
      {selectedVehicle ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-xs">
          <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300 font-medium">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>
              Matched <strong className="font-mono">{selectedVehicle.vehicleNumberFormatted}</strong>{" "}
              • Saved Driver &amp; Owner populated
            </span>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 text-white px-2.5 py-0.5 text-[11px] font-bold">
            <History className="h-3 w-3" />
            Next Visit: Trip #{selectedVehicle.totalTrips + 1}
          </span>
        </div>
      ) : lastFour.length === 4 && rtoCode.length >= 1 && !searching ? (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-sky-500/30 bg-sky-500/10 px-3.5 py-2 text-xs text-sky-700 dark:text-sky-300">
          <span className="flex items-center gap-2 font-medium">
            <Sparkles className="h-4 w-4 shrink-0" />
            <span>
              New vehicle{" "}
              <strong className="font-mono">
                {[stateCode, rtoCode, seriesCode, lastFour].filter(Boolean).join(" ")}
              </strong>{" "}
              will be registered automatically.
            </span>
          </span>
          <span className="font-bold">Trip #1</span>
        </div>
      ) : null}

      {/* Instant Suggestion Dropdown */}
      {dropdownOpen && suggestions.length > 0 && (
        <div
          ref={dropdownRef}
          className="absolute left-0 right-0 z-30 mt-1 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-xl overflow-hidden"
        >
          <div className="px-3.5 py-2 bg-[var(--bg-surface-muted)] border-b border-[var(--border-subtle)] flex items-center justify-between text-[11px] font-semibold text-[var(--text-muted)]">
            <span>
              {suggestions.length} matching vehicle{suggestions.length > 1 ? "s" : ""} found
            </span>
            <button
              type="button"
              onClick={() => setDropdownOpen(false)}
              className="hover:text-[var(--text-primary)]"
            >
              Close
            </button>
          </div>
          <div className="max-h-64 overflow-y-auto divide-y divide-[var(--border-subtle)]">
            {suggestions.map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => handleSelect(v)}
                className="w-full text-left px-4 py-3 hover:bg-sky-500/10 transition-colors flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2.5">
                    <Truck className="h-4 w-4 text-amber-500 shrink-0" />
                    <span className="font-mono text-sm font-extrabold text-[var(--text-primary)] tracking-wide">
                      {v.vehicleNumberFormatted}
                    </span>
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#6555D9]/15 text-[#6555D9] dark:text-[#A599FF] border border-[#6555D9]/30">
                      {v.totalTrips} {v.totalTrips === 1 ? "Trip" : "Trips"}
                    </span>
                  </div>
                  <div className="mt-1 text-xs text-[var(--text-secondary)] truncate">
                    <span className="font-medium">{v.belongsTo}</span>
                    <span className="mx-1.5 text-[var(--text-muted)]">•</span>
                    <span>Driver: {v.driverName}</span>
                    <span className="mx-1.5 text-[var(--text-muted)]">•</span>
                    <span className="font-mono">{v.contactDetails}</span>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <span className="text-[11px] font-semibold text-sky-600 dark:text-sky-400">
                    Select →
                  </span>
                  {v.lastVisitAt && (
                    <div className="text-[10px] text-[var(--text-muted)]">
                      Last: {formatISTDate(v.lastVisitAt)}
                    </div>
                  )}
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
