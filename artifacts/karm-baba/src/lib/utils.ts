import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/** One figure when min and max match, so a single rate is not shown as a range. */
export function formatPriceRange(min: number | string, max?: number | string | null): string {
  const low = Number(min);
  const high = max == null || max === "" ? low : Number(max);
  const lowLabel = Number.isFinite(low) ? low.toLocaleString("en-IN") : String(min);
  if (!Number.isFinite(high) || low === high) return `₹${lowLabel}`;
  return `₹${lowLabel}–${high.toLocaleString("en-IN")}`;
}
