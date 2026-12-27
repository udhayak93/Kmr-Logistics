import React from "react";

interface VehiclePlateBadgeProps {
  number: string;
  size?: "sm" | "md";
}

export function VehiclePlateBadge({ number, size = "sm" }: VehiclePlateBadgeProps) {
  return (
    <span
      className={`inline-flex items-stretch overflow-hidden rounded-lg border border-slate-300/90 dark:border-[#2C3B59] bg-white dark:bg-[#182238] shadow-xs whitespace-nowrap ${
        size === "md" ? "text-sm" : "text-xs"
      }`}
    >
      <span className="flex items-center justify-center bg-gradient-to-b from-[#3478E5] to-[#6555D9] px-1.5 text-[8px] font-black tracking-tighter text-white select-none">
        IND
      </span>
      <span
        className={`font-mono font-extrabold tracking-wider text-slate-900 dark:text-white ${
          size === "md" ? "px-2.5 py-1" : "px-2 py-0.5"
        }`}
      >
        {number}
      </span>
    </span>
  );
}
