"use client";

import React, { useEffect, useRef, useState } from "react";
import { Search, CheckCircle2, Sparkles, History, Loader2, X } from "lucide-react";
import { STATE_PREFIXES, parseVehicleNumber } from "@/lib/vehicle";
import { animatePanelIn } from "@/lib/gsap-utils";
import { formatISTDate } from "@/lib/ist";
import { VehiclePlateBadge } from "./VehiclePlateBadge";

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
  onSelectSuggestion?: (vehicle: VehicleSuggestion) => void;
  selectedVehicle?: VehicleSuggestion | null;
  lookupEnabled?: boolean;
  compact?: boolean;
}

export function FleetVehicleInput({
  stateCode,
  rtoCode,
  seriesCode,
  lastFour,
  onChangeParts,
  onSelectSuggestion,
  selectedVehicle = null,
  lookupEnabled = true,
  compact = false,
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
  const [activeIndex, setActiveIndex] = useState(0);

  const activeSearchTerm = lookupEnabled
    ? quickQuery.trim() || (lastFour.length >= 2 ? lastFour : "")
    : "";

  useEffect(() => {
    if (!lookupEnabled) return;
    const clean = activeSearchTerm.replace(/[^A-Za-z0-9]/g, "");
    if (clean.length < 2) {
      const t = setTimeout(() => {
        setSuggestions([]);
        setDropdownOpen(false);
      }, 0);
      return () => clearTimeout(t);
    }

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
          const list: VehicleSuggestion[] = data.suggestions || [];
          setSuggestions(list);
          setActiveIndex(0);
          setDropdownOpen(list.length > 0);
        }
      } finally {
        setSearching(false);
      }
    }, 150);

    return () => clearTimeout(timer);
  }, [lookupEnabled, activeSearchTerm, lastFour, rtoCode, quickQuery, selectedVehicle]);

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
    onSelectSuggestion?.(v);
  };

  const handleSmartPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData("text");
    const parsed = parseVehicleNumber(pasted);
    if (parsed) {
      e.preventDefault();
      onChangeParts({
        stateCode: parsed.stateCode,
        rtoCode: parsed.rtoCode,
        seriesCode: parsed.seriesCode,
        lastFour: parsed.lastFour,
      });
      lastFourRef.current?.focus();
    }
  };

  const handleSuggestionKeys = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!dropdownOpen || suggestions.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % suggestions.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 + suggestions.length) % suggestions.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const target = suggestions[activeIndex];
      if (target) handleSelect(target);
    } else if (e.key === "Escape") {
      setDropdownOpen(false);
    }
  };

  const previewPlate = [stateCode, rtoCode, seriesCode, lastFour].filter(Boolean).join(" ");

  return (
    <div ref={containerRef} className="space-y-3 relative">
      {/* Top Section Header + Quick Lookup */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 flex-wrap">
          <label className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
            Vehicle Number
          </label>
          {lookupEnabled && (
            <span className="rounded-full border border-[#12A89A]/35 bg-[#12A89A]/10 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-[#0E8378] dark:text-[#4AE0D2]">
              FleetGate Lookup
            </span>
          )}
          {previewPlate && (
            <div className="hidden md:inline-flex">
              <VehiclePlateBadge number={previewPlate} />
            </div>
          )}
        </div>

        {lookupEnabled && (
          <div className="relative w-full sm:w-72">
            <Search className="h-3.5 w-3.5 text-[#6555D9] dark:text-[#7AB0FF] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={quickQuery}
              onPaste={handleSmartPaste}
              onKeyDown={handleSuggestionKeys}
              onChange={(e) => setQuickQuery(e.target.value.toUpperCase())}
              placeholder="Search last 4 digits (4567)"
              className="w-full rounded-xl border border-slate-300 dark:border-[#24324D] bg-slate-50/70 dark:bg-[#1B2640] pl-8 pr-8 py-1.5 text-xs font-mono font-semibold text-[var(--text-primary)] placeholder-slate-400 dark:placeholder-slate-500 focus:border-[#6555D9] focus:outline-none focus:ring-2 focus:ring-[#6555D9]/30"
              aria-label="Quick search existing vehicle by last 4 digits"
            />
            {searching ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#6555D9] dark:text-[#A599FF] absolute right-2.5 top-1/2 -translate-y-1/2" />
            ) : (
              quickQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setQuickQuery("");
                    setDropdownOpen(false);
                  }}
                  className="text-slate-400 hover:text-[var(--text-primary)] absolute right-2.5 top-1/2 -translate-y-1/2"
                  aria-label="Clear vehicle search"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )
            )}
          </div>
        )}
      </div>

      {/* FleetGate IND Segmented Plate Bar */}
      <div
        className={`rounded-2xl border border-slate-300/90 dark:border-[#24324D] bg-white/85 dark:bg-[#131C31]/90 ${
          compact ? "p-2.5" : "p-3.5"
        } shadow-inner transition-all focus-within:border-[#6555D9] focus-within:ring-2 focus-within:ring-[#6555D9]/25`}
      >
        <div className="flex items-stretch gap-2 sm:gap-2.5">
          {/* IND Plate Strip */}
          {!compact && (
            <div className="hidden sm:flex flex-col items-center justify-center w-11 rounded-xl bg-gradient-to-b from-[#3478E5] to-[#6555D9] text-white shadow-sm select-none shrink-0">
              <span className="h-2.5 w-2.5 rounded-full border border-white/80 mb-1 flex items-center justify-center">
                <span className="h-1 w-1 rounded-full bg-white" />
              </span>
              <span className="text-[10px] font-black tracking-widest">IND</span>
            </div>
          )}

          {/* 4 Plate Segments */}
          <div className="flex-1 grid grid-cols-12 gap-2 items-end">
            {/* State Dropdown */}
            <div className="col-span-4 sm:col-span-3">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                State
              </label>
              <select
                value={stateCode}
                onChange={(e) => {
                  onChangeParts({ stateCode: e.target.value, rtoCode, seriesCode, lastFour });
                  rtoRef.current?.focus();
                }}
                className="w-full rounded-xl border border-slate-300 dark:border-[#24324D] bg-slate-50/80 dark:bg-[#1B2640] px-2.5 py-2.5 text-sm font-mono font-extrabold text-[var(--text-primary)] focus:border-[#6555D9] focus:outline-none focus:ring-2 focus:ring-[#6555D9]/30"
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
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                RTO
              </label>
              <input
                ref={rtoRef}
                type="text"
                inputMode="numeric"
                maxLength={2}
                value={rtoCode}
                onPaste={handleSmartPaste}
                onChange={(e) => {
                  const val = e.target.value.toUpperCase().replace(/[^0-9A-Z]/g, "").slice(0, 2);
                  onChangeParts({ stateCode, rtoCode: val, seriesCode, lastFour });
                  if (val.length === 2) seriesRef.current?.focus();
                }}
                placeholder="20"
                className="w-full rounded-xl border border-slate-300 dark:border-[#24324D] bg-slate-50/80 dark:bg-[#1B2640] px-2 py-2.5 text-center text-sm sm:text-base font-mono font-extrabold uppercase tracking-wider text-[var(--text-primary)] placeholder-slate-400 dark:placeholder-slate-500 focus:border-[#6555D9] focus:outline-none focus:ring-2 focus:ring-[#6555D9]/30"
                aria-label="RTO District Code"
              />
            </div>

            {/* Series Code */}
            <div className="col-span-5 sm:col-span-3">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                Series
              </label>
              <input
                ref={seriesRef}
                type="text"
                maxLength={3}
                value={seriesCode}
                onPaste={handleSmartPaste}
                onKeyDown={(e) => {
                  if (e.key === "Backspace" && !seriesCode) {
                    rtoRef.current?.focus();
                  } else if (e.key === " " || e.key === "Enter") {
                    e.preventDefault();
                    lastFourRef.current?.focus();
                  }
                }}
                onChange={(e) => {
                  const val = e.target.value.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 3);
                  onChangeParts({ stateCode, rtoCode, seriesCode: val, lastFour });
                }}
                placeholder="AB"
                className="w-full rounded-xl border border-slate-300 dark:border-[#24324D] bg-slate-50/80 dark:bg-[#1B2640] px-2 py-2.5 text-center text-sm sm:text-base font-mono font-extrabold uppercase tracking-wider text-[var(--text-primary)] placeholder-slate-400 dark:placeholder-slate-500 focus:border-[#6555D9] focus:outline-none focus:ring-2 focus:ring-[#6555D9]/30"
                aria-label="Vehicle Series Letters"
              />
            </div>

            {/* Last 4 Digits (Instant Search Trigger) */}
            <div className="col-span-12 sm:col-span-4">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-[#0E8378] dark:text-[#4AE0D2] mb-1">
                {lookupEnabled ? "Last 4 Digits (Lookup)" : "Last 4 Digits"}
              </label>
              <input
                ref={lastFourRef}
                type="text"
                inputMode="numeric"
                maxLength={4}
                value={lastFour}
                onPaste={handleSmartPaste}
                onFocus={() => {
                  if (lookupEnabled && suggestions.length > 0) setDropdownOpen(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Backspace" && !lastFour) {
                    seriesRef.current?.focus();
                  } else {
                    handleSuggestionKeys(e);
                  }
                }}
                onChange={(e) => {
                  const val = e.target.value.replace(/[^0-9]/g, "").slice(0, 4);
                  onChangeParts({ stateCode, rtoCode, seriesCode, lastFour: val });
                }}
                placeholder="4567"
                className="w-full rounded-xl border border-[#6555D9]/55 bg-slate-50/90 dark:bg-[#1B2640] px-3 py-2.5 text-center text-base sm:text-lg font-mono font-black tracking-[0.22em] text-[var(--text-primary)] placeholder-slate-400 dark:placeholder-slate-500 focus:border-[#12A89A] focus:outline-none focus:ring-2 focus:ring-[#12A89A]/35"
                aria-label="Last 4 Digits of Vehicle Number"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Match / New Vehicle Status Banner */}
      {lookupEnabled && selectedVehicle ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2 text-xs">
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
      ) : lookupEnabled && lastFour.length === 4 && rtoCode.length >= 1 && !searching ? (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-[#6555D9]/35 bg-[#6555D9]/10 px-3.5 py-2 text-xs text-[#6555D9] dark:text-[#A599FF]">
          <span className="flex items-center gap-2 font-medium">
            <Sparkles className="h-4 w-4 shrink-0" />
            <span>
              New vehicle <strong className="font-mono">{previewPlate}</strong> will be registered
              automatically.
            </span>
          </span>
          <span className="font-black">Trip #1</span>
        </div>
      ) : null}

      {/* FleetGate Solid Glass Suggestion Dropdown */}
      {lookupEnabled && dropdownOpen && suggestions.length > 0 && (
        <div
          ref={dropdownRef}
          className="absolute left-0 right-0 z-50 mt-1 rounded-2xl border border-[#6555D9]/55 bg-[var(--bg-surface-solid)] shadow-2xl overflow-hidden"
        >
          <div className="h-1 w-full fg-prism-bar" />
          <div className="px-4 py-2 bg-slate-100/90 dark:bg-[#1B2640] border-b border-slate-200 dark:border-[#24324D] flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
            <span>
              {suggestions.length} matching vehicle{suggestions.length > 1 ? "s" : ""} found
            </span>
            <div className="flex items-center gap-3">
              <span className="hidden sm:inline font-normal normal-case">
                ↑↓ Navigate • Enter to select
              </span>
              <button
                type="button"
                onClick={() => setDropdownOpen(false)}
                className="hover:text-[var(--text-primary)]"
              >
                Close
              </button>
            </div>
          </div>

          <div className="max-h-72 overflow-y-auto divide-y divide-slate-200/80 dark:divide-[#24324D]">
            {suggestions.map((v, idx) => {
              const isHighlighted = idx === activeIndex;
              return (
                <button
                  key={v.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => handleSelect(v)}
                  className={`w-full text-left px-4 py-3 transition-colors flex items-center justify-between gap-3 ${
                    isHighlighted
                      ? "bg-[#6555D9]/15 dark:bg-[#6555D9]/25"
                      : "hover:bg-[#6555D9]/10"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <VehiclePlateBadge number={v.vehicleNumberFormatted} size="md" />
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#6555D9]/15 text-[#6555D9] dark:text-[#A599FF] border border-[#6555D9]/30">
                        {v.totalTrips} {v.totalTrips === 1 ? "Trip" : "Trips"}
                      </span>
                    </div>
                    <div className="mt-1.5 text-xs text-[var(--text-secondary)] truncate">
                      <span className="font-semibold text-[var(--text-primary)]">
                        {v.belongsTo}
                      </span>
                      <span className="mx-1.5 text-[var(--text-muted)]">•</span>
                      <span>Driver: {v.driverName}</span>
                      <span className="mx-1.5 text-[var(--text-muted)]">•</span>
                      <span className="font-mono">{v.contactDetails}</span>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-[11px] font-bold text-[#6555D9] dark:text-[#A599FF]">
                      Select →
                    </span>
                    {v.lastVisitAt && (
                      <div className="text-[10px] text-[var(--text-muted)]">
                        Last: {formatISTDate(v.lastVisitAt)}
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
