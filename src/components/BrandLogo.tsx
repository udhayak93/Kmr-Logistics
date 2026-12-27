import React from "react";

interface BrandLogoProps {
  compact?: boolean;
  subtitle?: string;
  showBadge?: boolean;
}

export function BrandLogo({
  compact = false,
  subtitle = "UTHUKOTTAI",
  showBadge = false,
}: BrandLogoProps) {
  return (
    <div className="flex items-center gap-3 select-none">
      <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#6555D9] to-[#3478E5] ring-2 ring-[#6555D9]/25 shadow-lg shadow-[#6555D9]/30">
        {/* FleetGate-style Tipper / Dump Truck Icon */}
        <svg
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className="text-white"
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

      {!compact && (
        <div className="flex flex-col leading-tight">
          <div className="flex items-center gap-2">
            <span className="text-base sm:text-lg font-black tracking-tight text-[var(--text-primary)]">
              KMR<span className="text-[#6555D9] dark:text-[#A599FF]">LOGISTICS</span>
            </span>
            {showBadge && (
              <span className="rounded-full border border-[#12A89A]/35 bg-[#12A89A]/10 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-[#0E8378] dark:text-[#4AE0D2]">
                SECURE
              </span>
            )}
          </div>
          <span className="text-[11px] font-semibold text-[var(--text-muted)] tracking-wide">
            {subtitle}
          </span>
        </div>
      )}
    </div>
  );
}
