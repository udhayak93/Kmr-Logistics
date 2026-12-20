export const IST_TIMEZONE = "Asia/Kolkata";
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/**
 * Formats a Date or ISO string in Asia/Kolkata (IST).
 */
export function formatISTDateTime(input: Date | string | number): string {
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: IST_TIMEZONE,
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  }).format(date);
}

/**
 * Compact IST date & time for printed tokens and tables (e.g., 19 Dec 2026, 11:45 PM IST).
 */
export function formatTokenIST(input: Date | string | number): string {
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return "—";
  const formatted = new Intl.DateTimeFormat("en-IN", {
    timeZone: IST_TIMEZONE,
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(date);
  return `${formatted} IST`;
}

export function formatISTDate(input: Date | string | number): string {
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: IST_TIMEZONE,
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

/**
 * Returns the YYYY-MM-DD calendar date in Asia/Kolkata for a given Date.
 */
export function getISTDateString(date: Date = new Date()): string {
  const shifted = new Date(date.getTime() + IST_OFFSET_MS);
  return shifted.toISOString().slice(0, 10);
}

/**
 * Converts an IST YYYY-MM-DD date string into UTC Date boundaries [start, endExclusive).
 */
export function getISTDayBounds(istDateStr?: string): { start: Date; end: Date; dateStr: string } {
  const target = istDateStr && /^\d{4}-\d{2}-\d{2}$/.test(istDateStr)
    ? istDateStr
    : getISTDateString(new Date());
  const start = new Date(`${target}T00:00:00.000+05:30`);
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
  return { start, end, dateStr: target };
}

/**
 * Returns IST range bounds for daily, weekly (last 7 IST days incl today), or monthly (current IST month or specified YYYY-MM).
 */
export function getISTPeriodBounds(
  period: "daily" | "weekly" | "monthly" | "custom",
  fromDate?: string,
  toDate?: string
): { start: Date; end: Date; label: string } {
  const todayStr = getISTDateString(new Date());

  if (period === "custom" && fromDate && toDate) {
    const { start } = getISTDayBounds(fromDate);
    const { end } = getISTDayBounds(toDate);
    return {
      start,
      end,
      label: `${fromDate} to ${toDate}`,
    };
  }

  if (period === "weekly") {
    const { end } = getISTDayBounds(todayStr);
    const start = new Date(end.getTime() - 7 * 24 * 60 * 60 * 1000);
    return {
      start,
      end,
      label: "Last 7 Days (IST)",
    };
  }

  if (period === "monthly") {
    const monthPrefix = todayStr.slice(0, 7);
    const start = new Date(`${monthPrefix}-01T00:00:00.000+05:30`);
    const [y, m] = monthPrefix.split("-").map(Number);
    const nextMonthYear = m === 12 ? y + 1 : y;
    const nextMonth = m === 12 ? 1 : m + 1;
    const nextMonthStr = `${nextMonthYear}-${String(nextMonth).padStart(2, "0")}-01`;
    const end = new Date(`${nextMonthStr}T00:00:00.000+05:30`);
    return {
      start,
      end,
      label: `Month ${monthPrefix} (IST)`,
    };
  }

  const target = fromDate && /^\d{4}-\d{2}-\d{2}$/.test(fromDate) ? fromDate : todayStr;
  const { start, end } = getISTDayBounds(target);
  return {
    start,
    end,
    label: target === todayStr ? `Today (${target} IST)` : `${target} (IST)`,
  };
}

export function formatINR(amount: number | string | null | undefined): string {
  const num = typeof amount === "string" ? parseFloat(amount) : Number(amount ?? 0);
  if (Number.isNaN(num)) return "₹0";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: num % 1 === 0 ? 0 : 2,
  }).format(num);
}
