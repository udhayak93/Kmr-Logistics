import React from "react";

interface BrandLogoProps {
  compact?: boolean;
  lightText?: boolean;
}

export function BrandLogo({ compact = false, lightText = false }: BrandLogoProps) {
  return (
    <div className="flex items-center gap-3 select-none">
      <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-slate-800 via-slate-900 to-slate-950 border border-slate-700/80 shadow-sm">
        <svg
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className="text-amber-400"
        >
          <path
            d="M4 5V19M4 12L11 5M7.5 8.5L13 19"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M15.5 5H19.5C20.3284 5 21 5.67157 21 6.5V17.5C21 18.3284 20.3284 19 19.5 19H15.5"
            stroke="#38BDF8"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <circle cx="17.5" cy="12" r="1.5" fill="#F59E0B" />
        </svg>
      </div>
      {!compact && (
        <div className="flex flex-col leading-tight">
          <span
            className={`text-sm font-bold tracking-wider ${
              lightText ? "text-white" : "text-[var(--text-primary)]"
            }`}
          >
            KMR LOGISTICS
          </span>
          <span
            className={`text-[10px] font-semibold tracking-[0.2em] uppercase ${
              lightText ? "text-amber-400/90" : "text-amber-600 dark:text-amber-400"
            }`}
          >
            UTHUKOTTAI
          </span>
        </div>
      )}
    </div>
  );
}
