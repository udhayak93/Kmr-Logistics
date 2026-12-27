"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  QrCode,
  ChevronDown,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  History,
  Loader2,
  PlusCircle,
} from "lucide-react";
import {
  parsePartialVehicleInput,
  parseVehicleNumber,
} from "@/lib/vehicle";
import { useRegistrationStates } from "@/lib/use-registration-states";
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
  vehicleType: string;
  isActive: boolean;
  customerId: string | null;
  ownerCode: string;
  ownerCompanyName: string;
  ownerName: string;
  ownerMobile: string;
  ownerIsActive: boolean;
  belongsTo: string;
  driverId: string | null;
  driverCode: string;
  driverName: string;
  driverMobile: string;
  driverLicenseNumber: string;
  contactDetails: string;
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
  strictRegisteredMode?: boolean;
}

function buildTextFromProps(
  stateCode: string,
  rtoCode: string,
  seriesCode: string,
  lastFour: string
): string {
  const tail = [rtoCode, seriesCode, lastFour].filter(Boolean).join(" ");
  return tail ? `${stateCode} ${tail}` : stateCode;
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
  strictRegisteredMode = false,
}: FleetVehicleInputProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const { states: activeStates } = useRegistrationStates(false);

  const stateOptions = React.useMemo(() => {
    if (activeStates.length === 0) {
      return stateCode ? [{ code: stateCode, name: stateCode }] : [];
    }
    const exists = activeStates.some((s) => s.code === stateCode);
    if (!exists && stateCode) {
      return [...activeStates, { code: stateCode, name: `${stateCode} (Historical)` }];
    }
    return activeStates;
  }, [activeStates, stateCode]);

  const [rawText, setRawText] = useState(() =>
    buildTextFromProps(stateCode, rtoCode, seriesCode, lastFour)
  );
  const [suggestions, setSuggestions] = useState<VehicleSuggestion[]>([]);
  const [searching, setSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  const propFormatted = buildTextFromProps(stateCode, rtoCode, seriesCode, lastFour);
  const [lastSelectedId, setLastSelectedId] = useState<string | null>(selectedVehicle?.id ?? null);
  const [hadParts, setHadParts] = useState(Boolean(rtoCode || seriesCode || lastFour));

  if ((selectedVehicle?.id ?? null) !== lastSelectedId) {
    setLastSelectedId(selectedVehicle?.id ?? null);
    if (selectedVehicle) {
      setRawText(selectedVehicle.vehicleNumberFormatted);
    }
  }

  const hasPartsNow = Boolean(rtoCode || seriesCode || lastFour);
  if (hadParts && !hasPartsNow) {
    setHadParts(false);
    setRawText(stateCode);
    setHasSearched(false);
  } else if (!hadParts && hasPartsNow) {
    setHadParts(true);
    if (rtoCode && lastFour.length === 4) {
      setRawText(propFormatted);
    }
  }

  useEffect(() => {
    if (!lookupEnabled) return;
    const clean = rawText.toUpperCase().replace(/[^A-Z0-9]/g, "");
    const isBareState = stateOptions.some((s) => s.code === clean);

    if (clean.length < 2 || isBareState) {
      const t = setTimeout(() => {
        setSuggestions([]);
        setDropdownOpen(false);
        setHasSearched(false);
      }, 0);
      return () => clearTimeout(t);
    }

    if (selectedVehicle && clean === selectedVehicle.vehicleNumberNormalized) {
      return;
    }

    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(
          `/api/vehicles/suggest?q=${encodeURIComponent(clean)}&state=${encodeURIComponent(
            stateCode
          )}`
        );
        if (res.ok) {
          const data = await res.json();
          const list: VehicleSuggestion[] = data.suggestions || [];
          setSuggestions(list);
          setActiveIndex(0);
          setHasSearched(true);
          setDropdownOpen(list.length > 0);
        }
      } finally {
        setSearching(false);
      }
    }, 150);

    return () => clearTimeout(timer);
  }, [lookupEnabled, rawText, stateCode, selectedVehicle, stateOptions]);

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

  const handleStateChange = (nextState: string) => {
    const cleaned = rawText.toUpperCase().trimStart();
    const matchedPrefix = stateOptions.find((s) => cleaned.startsWith(s.code))?.code;
    const rest = matchedPrefix ? cleaned.slice(matchedPrefix.length).trimStart() : cleaned;
    const nextText = rest ? `${nextState} ${rest}` : nextState;
    setRawText(nextText);
    const parsed = parsePartialVehicleInput(nextText, nextState);
    onChangeParts({
      stateCode: nextState,
      rtoCode: parsed.rtoCode,
      seriesCode: parsed.seriesCode,
      lastFour: parsed.lastFour,
    });
    inputRef.current?.focus();
  };

  const handleTextChange = (val: string) => {
    const upper = val.toUpperCase().replace(/[^A-Z0-9\s-]/g, "");
    setRawText(upper);

    const parsed = parsePartialVehicleInput(upper, stateCode);
    const matchedKnownState = stateOptions.find((s) => s.code === parsed.stateCode)?.code;
    onChangeParts({
      stateCode: matchedKnownState || stateCode,
      rtoCode: parsed.rtoCode,
      seriesCode: parsed.seriesCode,
      lastFour: parsed.lastFour,
    });
  };

  const handleBlur = () => {
    const full = parseVehicleNumber(rawText, stateCode);
    if (full) {
      setRawText(full.formatted);
      onChangeParts({
        stateCode: full.stateCode,
        rtoCode: full.rtoCode,
        seriesCode: full.seriesCode,
        lastFour: full.lastFour,
      });
    }
  };

  const handleSelect = (v: VehicleSuggestion) => {
    setRawText(v.vehicleNumberFormatted);
    setDropdownOpen(false);
    onSelectSuggestion?.(v);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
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

  const cleanInput = rawText.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const isBareState = stateOptions.some((s) => s.code === cleanInput);
  const isCompletePlate = rtoCode.length >= 1 && lastFour.length === 4;
  const fullFormatted = buildTextFromProps(stateCode, rtoCode, seriesCode, lastFour);
  const showUnregisteredWarning =
    strictRegisteredMode &&
    lookupEnabled &&
    !selectedVehicle &&
    !searching &&
    hasSearched &&
    !isBareState &&
    cleanInput.length >= 4 &&
    suggestions.length === 0;

  return (
    <div ref={containerRef} className="space-y-2.5 relative">
      <div className="flex items-center justify-between gap-2">
        <label className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
          Lorry / Vehicle Number <span className="text-red-500">*</span>
        </label>
        {lookupEnabled && (
          <span className="text-[11px] font-medium text-[var(--text-muted)]">
            Search full plate or last 4 digits (e.g. <span className="font-mono">4567</span>)
          </span>
        )}
      </div>

      {/* Single FleetGate Pill Input Box */}
      <div className="flex items-stretch rounded-xl border border-slate-300 dark:border-[#24324D] bg-white dark:bg-[#0D1322] overflow-hidden transition-all focus-within:border-[#6555D9] focus-within:ring-2 focus-within:ring-[#6555D9]/30 shadow-xs">
        <div className="relative flex items-center gap-1.5 pl-3.5 pr-2.5 py-2.5 bg-slate-100/90 dark:bg-[#162038] border-r border-slate-200 dark:border-[#24324D] shrink-0">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 select-none">
            STATE
          </span>
          <div className="relative flex items-center">
            <span className="inline-flex items-center gap-1 text-sm font-black tracking-wide text-[#6555D9] dark:text-[#A599FF] pointer-events-none select-none">
              <span>{stateCode}</span>
              <ChevronDown className="h-3.5 w-3.5" />
            </span>
            <select
              value={stateCode}
              onChange={(e) => handleStateChange(e.target.value)}
              aria-label="State Registration Prefix"
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            >
              {stateOptions.map((s) => (
                <option
                  key={s.code}
                  value={s.code}
                  className="bg-white dark:bg-[#131C31] text-slate-900 dark:text-white"
                >
                  {s.code} — {s.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="relative flex-1 flex items-center">
          <input
            ref={inputRef}
            type="text"
            value={rawText}
            onChange={(e) => handleTextChange(e.target.value)}
            onBlur={handleBlur}
            onFocus={() => {
              if (lookupEnabled && suggestions.length > 0) setDropdownOpen(true);
            }}
            onKeyDown={handleKeyDown}
            placeholder={`${stateCode} 20 AB 4567`}
            aria-label="Vehicle Number"
            className="w-full bg-transparent pl-4 pr-11 py-2.5 text-sm sm:text-base font-mono font-extrabold tracking-wider uppercase text-[var(--text-primary)] placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none"
          />
          <button
            type="button"
            tabIndex={-1}
            onClick={() => inputRef.current?.focus()}
            title="Plate / 4-digit instant lookup"
            className="absolute right-3.5 text-slate-400 hover:text-[var(--text-primary)] transition-colors"
          >
            {searching ? (
              <Loader2 className="h-4 w-4 animate-spin text-[#6555D9] dark:text-[#A599FF]" />
            ) : (
              <QrCode className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>

      {/* Match / Unregistered / New Vehicle Banner */}
      {lookupEnabled && selectedVehicle ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2 text-xs">
          <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300 font-medium">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>
              Matched <strong className="font-mono">{selectedVehicle.vehicleNumberFormatted}</strong>{" "}
              ({selectedVehicle.vehicleType}) • Owner &amp; Driver details auto-fetched from database
            </span>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 text-white px-2.5 py-0.5 text-[11px] font-bold">
            <History className="h-3 w-3" />
            Next Trip: #{selectedVehicle.totalTrips + 1}
          </span>
        </div>
      ) : showUnregisteredWarning ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/50 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-200">
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" />
            <span>Vehicle not registered. Please register this vehicle first.</span>
          </div>
          <Link
            href="/vehicles"
            className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-3 py-1 text-[11px] font-bold text-white hover:bg-amber-500 transition-colors"
          >
            <PlusCircle className="h-3 w-3" />
            <span>Register Vehicle</span>
          </Link>
        </div>
      ) : !strictRegisteredMode && lookupEnabled && isCompletePlate && !searching ? (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-[#6555D9]/35 bg-[#6555D9]/10 px-3.5 py-2 text-xs text-[#6555D9] dark:text-[#A599FF]">
          <span className="flex items-center gap-2 font-medium">
            <Sparkles className="h-4 w-4 shrink-0" />
            <span>
              Ready to register <strong className="font-mono">{fullFormatted}</strong>
            </span>
          </span>
        </div>
      ) : null}

      {/* Solid Opaque Suggestion Dropdown */}
      {lookupEnabled && dropdownOpen && suggestions.length > 0 && (
        <div
          ref={dropdownRef}
          style={{ backgroundColor: "var(--bg-surface-solid)" }}
          className="absolute left-0 right-0 z-50 mt-1 rounded-2xl border border-[#6555D9]/55 shadow-2xl overflow-hidden"
        >
          <div className="h-1 w-full fg-prism-bar" />
          <div
            style={{ backgroundColor: "var(--bg-surface-solid)" }}
            className="px-4 py-2 border-b border-slate-200 dark:border-[#24324D] flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]"
          >
            <span>
              {suggestions.length} registered vehicle{suggestions.length > 1 ? "s" : ""} found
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
                    <div className="flex items-center gap-2 flex-wrap">
                      <VehiclePlateBadge number={v.vehicleNumberFormatted} size="md" />
                      <span className="px-2 py-0.5 rounded-md bg-[var(--bg-surface-muted)] text-[10px] font-semibold text-[var(--text-secondary)]">
                        {v.vehicleType}
                      </span>
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#6555D9]/15 text-[#6555D9] dark:text-[#A599FF] border border-[#6555D9]/30">
                        {v.totalTrips} {v.totalTrips === 1 ? "Trip" : "Trips"}
                      </span>
                    </div>
                    <div className="mt-1.5 text-xs text-[var(--text-secondary)] truncate">
                      <span className="font-semibold text-[var(--text-primary)]">
                        {v.ownerCompanyName}
                      </span>
                      {v.ownerCode && (
                        <span className="ml-1 text-[10px] font-mono text-[var(--text-muted)]">
                          ({v.ownerCode})
                        </span>
                      )}
                      <span className="mx-1.5 text-[var(--text-muted)]">•</span>
                      <span>Driver: {v.driverName}</span>
                      <span className="mx-1.5 text-[var(--text-muted)]">•</span>
                      <span className="font-mono">{v.driverMobile}</span>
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
