export const STATE_PREFIXES = [
  { code: "TN", name: "Tamil Nadu (TN)" },
  { code: "AP", name: "Andhra Pradesh (AP)" },
  { code: "KA", name: "Karnataka (KA)" },
  { code: "KL", name: "Kerala (KL)" },
  { code: "TS", name: "Telangana (TS)" },
  { code: "PY", name: "Puducherry (PY)" },
  { code: "MH", name: "Maharashtra (MH)" },
  { code: "GA", name: "Goa (GA)" },
  { code: "OD", name: "Odisha (OD)" },
  { code: "DL", name: "Delhi (DL)" },
  { code: "GJ", name: "Gujarat (GJ)" },
  { code: "RJ", name: "Rajasthan (RJ)" },
  { code: "MP", name: "Madhya Pradesh (MP)" },
  { code: "UP", name: "Uttar Pradesh (UP)" },
  { code: "HR", name: "Haryana (HR)" },
  { code: "WB", name: "West Bengal (WB)" },
] as const;

export interface VehicleParts {
  stateCode: string;
  rtoCode: string;
  seriesCode: string;
  lastFour: string;
  formatted: string;
  normalized: string;
}

/**
 * Cleans and normalizes segmented vehicle number inputs into canonical display and unique key.
 */
export function buildVehicleParts(input: {
  stateCode: string;
  rtoCode: string;
  seriesCode?: string;
  lastFour: string;
}): VehicleParts {
  const stateCode = (input.stateCode || "TN").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 3);
  const rtoCode = (input.rtoCode || "").toUpperCase().replace(/[^0-9A-Z]/g, "").slice(0, 3);
  const seriesCode = (input.seriesCode || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
  const lastFour = (input.lastFour || "").replace(/[^0-9]/g, "").slice(0, 4);

  const segments = [stateCode, rtoCode, seriesCode, lastFour].filter(Boolean);
  const formatted = segments.join(" ");
  const normalized = segments.join("");

  return {
    stateCode,
    rtoCode,
    seriesCode,
    lastFour,
    formatted,
    normalized,
  };
}

/**
 * Attempts to split a full vehicle string like "TN 20 AB 4567" or "TN20AB4567" into segments.
 */
export function parseVehicleNumber(raw: string, fallbackState = "TN"): VehicleParts | null {
  const clean = raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
  // Full with state: TN 20 AB 4567 or TN 20 4567
  const fullMatch = clean.match(/^([A-Z]{2})(\d{1,2})([A-Z]{0,3})(\d{4})$/);
  if (fullMatch) {
    return buildVehicleParts({
      stateCode: fullMatch[1],
      rtoCode: fullMatch[2],
      seriesCode: fullMatch[3] || "",
      lastFour: fullMatch[4],
    });
  }
  // Without state prefix: 20 AB 4567 -> uses fallbackState
  const noStateMatch = clean.match(/^(\d{1,2})([A-Z]{0,3})(\d{4})$/);
  if (noStateMatch) {
    return buildVehicleParts({
      stateCode: fallbackState,
      rtoCode: noStateMatch[1],
      seriesCode: noStateMatch[2] || "",
      lastFour: noStateMatch[3],
    });
  }
  return null;
}

/**
 * Extracts partial or full segments while typing in a single lorry-number input box.
 */
export function parsePartialVehicleInput(raw: string, fallbackState = "TN") {
  const full = parseVehicleNumber(raw, fallbackState);
  if (full) {
    return {
      stateCode: full.stateCode,
      rtoCode: full.rtoCode,
      seriesCode: full.seriesCode,
      lastFour: full.lastFour,
      isComplete: true,
    };
  }

  const clean = raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const stateHead = clean.match(/^([A-Z]{2})(.*)$/);
  const stateCode = stateHead ? stateHead[1] : fallbackState;
  const rest = stateHead ? stateHead[2] : clean;

  // Partial like 20AB45 or 20AB
  const partialMatch = rest.match(/^(\d{1,2})([A-Z]{0,3})(\d{0,4})$/);
  if (partialMatch) {
    return {
      stateCode,
      rtoCode: partialMatch[1] || "",
      seriesCode: partialMatch[2] || "",
      lastFour: partialMatch[3] || "",
      isComplete: false,
    };
  }

  // Only digits like "4567" -> treat as lookup digits, not RTO yet
  if (/^\d{1,4}$/.test(rest)) {
    return {
      stateCode,
      rtoCode: "",
      seriesCode: "",
      lastFour: rest,
      isComplete: false,
    };
  }

  return {
    stateCode,
    rtoCode: "",
    seriesCode: "",
    lastFour: "",
    isComplete: false,
  };
}

export function validateVehicleParts(parts: VehicleParts): string | null {
  if (parts.stateCode.length < 2) return "Select a valid state code (e.g., TN).";
  if (parts.rtoCode.length < 1) return "Enter the RTO / district code (e.g., 20).";
  if (parts.lastFour.length !== 4) return "Enter the 4-digit vehicle number (e.g., 4567).";
  return null;
}

export function normalizeName(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}
