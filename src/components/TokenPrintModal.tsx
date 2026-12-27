"use client";

import React, { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { formatTokenIST } from "@/lib/ist";

export interface PrintableTokenData {
  id: string;
  tokenNumber: string;
  tokenType: "LOAD" | "OUT";
  createdAt: string;
  paymentType: "CASH" | "CREDIT";
  vehicleNumberFormatted: string;
  printCount?: number;
}

export interface CombinedBillPrintData {
  tripId?: string;
  loadToken: PrintableTokenData;
  outToken: PrintableTokenData;
}

/**
 * Single existing KMR Logistics Bill / Token slip layout.
 * Reused identically for TOP HALF (LOAD TOKEN) and BOTTOM HALF (OUT TOKEN)
 * on one A4 Portrait sheet.
 */
export function TokenSlipContent({ token }: { token: PrintableTokenData }) {
  const tokenHeading = token.tokenType === "LOAD" ? "LOAD TOKEN" : "OUT TOKEN";

  return (
    <div className="kmr-bill-half bg-white text-slate-950 border-2 border-slate-900 rounded-md p-4 font-sans select-none">
      {/* Corporate Letterhead with Preserved KMR Logistics Logo */}
      <div className="flex items-center justify-between border-b-2 border-slate-900 pb-2.5 mb-2.5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border-2 border-slate-900 bg-slate-900 text-white">
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M3 6h11v8H3z"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              <path
                d="M14 9h4l3 3v2h-7V9z"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              <circle cx="7" cy="17" r="2" fill="currentColor" />
              <circle cx="17" cy="17" r="2" fill="currentColor" />
            </svg>
          </div>
          <div>
            <div className="text-base font-extrabold tracking-[0.14em] uppercase text-slate-950 leading-none">
              KMR LOGISTICS
            </div>
            <div className="text-[10px] font-bold tracking-[0.24em] uppercase text-slate-700 mt-1 leading-none">
              UTHUKOTTAI
            </div>
          </div>
        </div>

        <span className="inline-block border-2 border-slate-900 px-3 py-1 text-xs font-black tracking-[0.16em] uppercase bg-slate-100 text-slate-950 whitespace-nowrap">
          {tokenHeading}
        </span>
      </div>

      {/* Core Permitted Fields Only (Strictly NO Driver, Mobile, Owner, or Description) */}
      <div className="space-y-1.5 text-xs border-y border-dashed border-slate-400 py-2.5 my-2">
        <div className="flex items-center justify-between gap-2">
          <span className="font-semibold text-slate-600 uppercase tracking-wider whitespace-nowrap">
            Serial Number
          </span>
          <span className="font-mono font-bold text-sm text-slate-950 tabular-nums whitespace-nowrap">
            {token.tokenNumber}
          </span>
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="font-semibold text-slate-600 uppercase tracking-wider whitespace-nowrap">
            Date &amp; Time
          </span>
          <span className="font-mono font-semibold text-[11px] text-slate-900 text-right tabular-nums whitespace-nowrap">
            {formatTokenIST(token.createdAt)}
          </span>
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="font-semibold text-slate-600 uppercase tracking-wider whitespace-nowrap">
            Payment Type
          </span>
          <span className="font-bold text-xs px-2 py-0.5 border border-slate-900 rounded uppercase tracking-wider text-slate-950 whitespace-nowrap">
            {token.paymentType}
          </span>
        </div>
      </div>

      {/* Large, Bold, Prominent Vehicle Number — forced single line */}
      <div className="my-2.5 py-2.5 px-2 border-2 border-slate-900 bg-slate-50 text-center rounded">
        <div className="text-[9px] font-bold uppercase tracking-[0.2em] text-slate-600 mb-0.5">
          Vehicle Number
        </div>
        <div className="font-mono text-2xl font-black tracking-[0.06em] text-slate-950 uppercase whitespace-nowrap">
          {token.vehicleNumberFormatted}
        </div>
      </div>

      {/* Signature Space & Professional Footer */}
      <div className="mt-4 pt-1">
        <div className="flex items-end justify-between gap-6 pt-5 border-t border-slate-300 text-[9px] text-slate-700">
          <div className="w-1/2">
            <div className="border-t border-slate-700 pt-1 font-semibold uppercase tracking-wider whitespace-nowrap">
              Operator Signature
            </div>
          </div>
          <div className="w-1/2 text-right">
            <div className="border-t border-slate-700 pt-1 font-semibold uppercase tracking-wider whitespace-nowrap">
              Authorized Signatory
            </div>
          </div>
        </div>
        <div className="mt-2.5 pt-1.5 border-t border-dashed border-slate-300 text-center text-[9px] font-semibold tracking-wider text-slate-600 uppercase">
          KMR LOGISTICS • UTHUKOTTAI • GATE PASS
        </div>
      </div>
    </div>
  );
}

/**
 * Combined A4 Portrait Sheet:
 * TOP HALF  -> Complete LOAD BILL
 * BOTTOM HALF -> Complete OUT BILL
 */
export function CombinedA4BillSheet({ data }: { data: CombinedBillPrintData }) {
  return (
    <div className="kmr-combined-sheet bg-white text-slate-950">
      {/* TOP HALF — LOAD BILL */}
      <TokenSlipContent token={data.loadToken} />

      {/* Clean A4 Separation / Cut Line */}
      <div className="kmr-cut-divider">
        <div className="w-full flex items-center gap-3 text-[9px] font-bold uppercase tracking-[0.22em] text-slate-500">
          <div className="flex-1 border-t border-dashed border-slate-400" />
          <span className="whitespace-nowrap">KMR LOGISTICS • LOAD BILL (TOP) / OUT BILL (BOTTOM)</span>
          <div className="flex-1 border-t border-dashed border-slate-400" />
        </div>
      </div>

      {/* BOTTOM HALF — OUT BILL */}
      <TokenSlipContent token={data.outToken} />
    </div>
  );
}

export function CombinedBillPrintPortal({
  data,
}: {
  data: CombinedBillPrintData | null;
}) {
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );

  if (!mounted || !data || typeof document === "undefined") return null;

  return createPortal(
    <div id="kmr-print-root">
      <CombinedA4BillSheet data={data} />
    </div>,
    document.body
  );
}

/**
 * Unified single-action PRINT controller.
 * Fetches/issues both LOAD + OUT bills for a trip without duplication,
 * renders the combined A4 Portrait sheet, and opens ONE browser print dialog.
 */
export function useCombinedBillPrint(
  onPrinted?: (data: CombinedBillPrintData) => void
) {
  const [printData, setPrintData] = useState<CombinedBillPrintData | null>(null);
  const [printingKey, setPrintingKey] = useState<string | null>(null);
  const [printError, setPrintError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      document.body.classList.remove("printing-token");
    };
  }, []);

  const triggerSinglePrintDialog = useCallback(
    (combined: CombinedBillPrintData) => {
      setPrintData(combined);
      document.body.classList.add("printing-token");

      let cleaned = false;
      const cleanup = () => {
        if (cleaned) return;
        cleaned = true;
        document.body.classList.remove("printing-token");
        setPrintingKey(null);
        window.removeEventListener("afterprint", cleanup);
      };

      window.addEventListener("afterprint", cleanup);
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          window.print();
          onPrinted?.(combined);
          setTimeout(cleanup, 1200);
        });
      });
    },
    [onPrinted]
  );

  const printByTripId = useCallback(
    async (tripId: string, keyOverride?: string) => {
      if (printingKey) return null;
      const key = keyOverride || tripId;
      setPrintingKey(key);
      setPrintError(null);

      try {
        const res = await fetch("/api/tokens", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ tripId, tokenType: "BOTH" }),
        });
        const json = await res.json();
        if (!res.ok || !json.loadToken || !json.outToken) {
          throw new Error(json.error || "Failed to prepare combined Load & OUT bills");
        }

        const combined: CombinedBillPrintData = {
          tripId,
          loadToken: {
            id: json.loadToken.id,
            tokenNumber: json.loadToken.tokenNumber,
            tokenType: "LOAD",
            createdAt: json.loadToken.createdAt,
            paymentType: json.loadToken.paymentType,
            vehicleNumberFormatted: json.loadToken.vehicleNumberFormatted,
            printCount: json.loadToken.printCount,
          },
          outToken: {
            id: json.outToken.id,
            tokenNumber: json.outToken.tokenNumber,
            tokenType: "OUT",
            createdAt: json.outToken.createdAt,
            paymentType: json.outToken.paymentType,
            vehicleNumberFormatted: json.outToken.vehicleNumberFormatted,
            printCount: json.outToken.printCount,
          },
        };

        triggerSinglePrintDialog(combined);
        return combined;
      } catch (err) {
        document.body.classList.remove("printing-token");
        setPrintingKey(null);
        setPrintError(
          err instanceof Error ? err.message : "Failed to prepare combined bill"
        );
        return null;
      }
    },
    [printingKey, triggerSinglePrintDialog]
  );

  return {
    printData,
    printingKey,
    printError,
    printByTripId,
    triggerSinglePrintDialog,
  };
}
