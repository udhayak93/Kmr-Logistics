"use client";

import React, { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Printer, X, CheckCircle2 } from "lucide-react";
import { formatTokenIST } from "@/lib/ist";
import { animatePanelIn } from "@/lib/gsap-utils";

export interface PrintableTokenData {
  id: string;
  tokenNumber: string;
  tokenType: "LOAD" | "OUT";
  createdAt: string;
  paymentType: "CASH" | "CREDIT";
  vehicleNumberFormatted: string;
  printCount?: number;
}

interface TokenPrintModalProps {
  token: PrintableTokenData | null;
  isReprint?: boolean;
  onClose: () => void;
  onPrinted?: (updatedToken: PrintableTokenData) => void;
}

function TokenSlipContent({ token }: { token: PrintableTokenData }) {
  const tokenHeading = token.tokenType === "LOAD" ? "LOAD TOKEN" : "OUT TOKEN";

  return (
    <div className="bg-white text-slate-950 border-2 border-slate-900 rounded-md p-5 font-sans select-none">
      {/* Corporate Letterhead */}
      <div className="text-center border-b-2 border-slate-900 pb-3 mb-3">
        <div className="text-lg font-extrabold tracking-[0.14em] uppercase text-slate-950">
          KMR LOGISTICS
        </div>
        <div className="text-xs font-bold tracking-[0.26em] uppercase text-slate-700 mt-0.5">
          UTHUKOTTAI
        </div>
      </div>

      {/* Token Title */}
      <div className="text-center my-3">
        <span className="inline-block border-2 border-slate-900 px-4 py-1 text-sm font-black tracking-[0.18em] uppercase bg-slate-100 text-slate-950">
          {tokenHeading}
        </span>
      </div>

      {/* Core Permitted Fields Only (Strictly NO Driver, Mobile, Owner, or Description) */}
      <div className="space-y-2 text-xs border-y border-dashed border-slate-400 py-3 my-3">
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
      <div className="my-4 py-3.5 px-2 border-2 border-slate-900 bg-slate-50 text-center rounded">
        <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-600 mb-1">
          Vehicle Number
        </div>
        <div className="font-mono text-xl sm:text-2xl font-black tracking-[0.06em] text-slate-950 uppercase whitespace-nowrap">
          {token.vehicleNumberFormatted}
        </div>
      </div>

      {/* Signature Space & Professional Footer */}
      <div className="mt-7 pt-2">
        <div className="flex items-end justify-between gap-4 pt-6 border-t border-slate-300 text-[9px] text-slate-700">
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
        <div className="mt-4 pt-2 border-t border-dashed border-slate-300 text-center text-[10px] font-semibold tracking-wider text-slate-600 uppercase">
          KMR LOGISTICS • UTHUKOTTAI • GATE PASS
        </div>
      </div>
    </div>
  );
}

export function TokenPrintModal({
  token,
  isReprint = false,
  onClose,
  onPrinted,
}: TokenPrintModalProps) {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const [printing, setPrinting] = useState(false);
  const [printSuccess, setPrintSuccess] = useState(false);
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );

  useEffect(() => {
    if (token && panelRef.current) {
      animatePanelIn(panelRef.current);
    }
  }, [token]);

  if (!token) return null;

  const handlePrint = async () => {
    setPrinting(true);
    try {
      let latestToken = token;
      if (isReprint) {
        const res = await fetch(`/api/tokens/${token.id}/reprint`, {
          method: "POST",
        });
        if (res.ok) {
          const data = await res.json();
          if (data.token) {
            latestToken = { ...token, printCount: data.token.printCount };
            onPrinted?.(latestToken);
          }
        }
      }

      document.body.classList.add("printing-token");

      const cleanup = () => {
        document.body.classList.remove("printing-token");
        window.removeEventListener("afterprint", cleanup);
      };

      window.addEventListener("afterprint", cleanup);
      setTimeout(() => {
        window.print();
        setPrintSuccess(true);
        setPrinting(false);
        setTimeout(cleanup, 1500);
      }, 60);
    } catch {
      document.body.classList.remove("printing-token");
      setPrinting(false);
    }
  };

  const printPortal =
    mounted && typeof document !== "undefined"
      ? createPortal(
          <div id="kmr-print-root">
            <TokenSlipContent token={token} />
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <div
        className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4"
        role="dialog"
        aria-modal="true"
        aria-label="Token Print Preview"
      >
        <div
          ref={panelRef}
          className="w-full max-w-md corporate-card overflow-hidden bg-[var(--bg-surface-solid)]"
        >
          <div className="h-1 w-full fg-prism-bar" />
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border-subtle)]">
            <div>
              <h3 className="text-sm font-bold text-[var(--text-primary)]">
                {token.tokenType === "LOAD" ? "Load Token" : "OUT Token"} Print Preview
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                {isReprint
                  ? "Reprinting preserves original serial and IST timestamp"
                  : "Ready for thermal or A4/A5 gate pass printing"}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setPrintSuccess(false);
                onClose();
              }}
              className="rounded-xl p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] transition-colors"
              aria-label="Close print preview"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="p-5 bg-[var(--bg-surface-muted)]/60 max-h-[70vh] overflow-y-auto">
            <div className="mx-auto max-w-[340px] shadow-lg rounded-md overflow-hidden">
              <TokenSlipContent token={token} />
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-t border-[var(--border-subtle)]">
            <div className="flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400">
              {printSuccess && (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Print dialog triggered</span>
                </>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setPrintSuccess(false);
                  onClose();
                }}
                className="px-3.5 py-2 text-xs font-semibold rounded-xl border border-[var(--border-strong)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] transition-colors"
              >
                Close
              </button>
              <button
                type="button"
                onClick={handlePrint}
                disabled={printing}
                className="fg-btn-primary inline-flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-xl disabled:opacity-60"
              >
                <Printer className="h-3.5 w-3.5" />
                {printing ? "Preparing..." : isReprint ? "Reprint Token" : "Print Token"}
              </button>
            </div>
          </div>
        </div>
      </div>
      {printPortal}
    </>
  );
}
