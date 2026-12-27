import { buildVehicleParts } from "@/lib/vehicle";
import { getISTDateString } from "@/lib/ist";

export { buildVehicleParts };

export function getISTDateStringSafe(input?: string): string {
  if (input && /^\d{4}-\d{2}-\d{2}$/.test(input.trim())) {
    return input.trim();
  }
  return getISTDateString(new Date());
}

export const VEHICLE_TYPES = [
  "Tipper",
  "10-Wheeler Lorry",
  "12-Wheeler Taurus",
  "14-Wheeler Lorry",
  "16-Wheeler Trailer",
  "Tractor Trailer",
  "Container Truck",
  "Open Body Lorry",
  "Mini Truck / Pickup",
  "Lorry",
] as const;
