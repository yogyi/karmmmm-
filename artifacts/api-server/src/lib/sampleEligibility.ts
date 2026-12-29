/** Hard-block categories that never support physical samples. */
const BLOCKED_CATEGORY_SLUGS = new Set(["automotive"]);

/** Whole words only, so "carpet" is never read as "car". */
const VEHICLE_TAG = /\b(cars?|automotive|vehicles?|automobiles?)\b/i;

/** Categories whose products are sorted by type: comforter, mink blanket or carpet. */
const FABRIC_CATEGORY_SLUGS = new Set(["home-living", "textiles"]);

const COMFORTER = /\bcomforters?\b/i;
const MINK_BLANKET = /\bmink\b/i;
const CARPET = /\b(carpets?|rugs?|dhurries?|durries?)\b/i;

/** none = no samples, swatch = free fabric swatch, grams = 250–500 g pack. */
export type SampleKind = "none" | "swatch" | "grams";

export type SampleEligibilityInput = {
  inStock: boolean;
  samplesAllowed: boolean;
  name?: string | null;
  tags?: string[] | null;
  categorySlug?: string | null;
};

export function isSampleBlockedByCategoryOrTags(
  categorySlug: string | null | undefined,
  tags: string[] | null | undefined,
): boolean {
  const slug = (categorySlug ?? "").trim().toLowerCase();
  if (BLOCKED_CATEGORY_SLUGS.has(slug)) return true;
  return (tags ?? []).some((tag) => VEHICLE_TAG.test(String(tag)));
}

/**
 * The one sample rule, used by the product API and by POST /sample-orders.
 * Comforters, mink blankets and carpets follow their type, whatever the
 * listing's own samplesAllowed flag says. Everything else follows the flag.
 */
export function sampleKindFor(input: SampleEligibilityInput): SampleKind {
  if (!input.inStock) return "none";
  if (isSampleBlockedByCategoryOrTags(input.categorySlug, input.tags)) return "none";

  const slug = (input.categorySlug ?? "").trim().toLowerCase();
  const slugWords = slug.replace(/-/g, " ");
  const type = FABRIC_CATEGORY_SLUGS.has(slug)
    ? [input.name ?? "", ...(input.tags ?? [])].join(" | ")
    : slugWords;
  if (COMFORTER.test(type)) return "none";
  if (MINK_BLANKET.test(type) || CARPET.test(type)) return "swatch";

  return input.samplesAllowed ? "grams" : "none";
}

/** Sample pack size in grams. Listings may sell in MT/kg; pack samples are always grams. */
export const SAMPLE_QTY_MIN = 250;
export const SAMPLE_QTY_MAX = 500;
export const SAMPLE_UNIT = "g";
export const SWATCH_UNIT = "swatch";

export function isValidSampleGrams(quantity: number): boolean {
  return Number.isInteger(quantity) && quantity >= SAMPLE_QTY_MIN && quantity <= SAMPLE_QTY_MAX;
}

/** A swatch is always one piece, so any quantity sent with it is ignored. */
export function resolveSampleQuantity(
  kind: "swatch" | "grams",
  requested: unknown,
): { quantity: number; unit: string } | { error: string } {
  if (kind === "swatch") return { quantity: 1, unit: SWATCH_UNIT };
  const quantity = Math.floor(Number(requested ?? SAMPLE_QTY_MIN));
  if (!isValidSampleGrams(quantity)) {
    return {
      error: `Sample quantity must be between ${SAMPLE_QTY_MIN} and ${SAMPLE_QTY_MAX} grams`,
    };
  }
  return { quantity, unit: SAMPLE_UNIT };
}

/** One free swatch per buyer per product. Cancelled and rejected requests do not count. */
export function repeatSwatchError(earlierStatuses: string[]): string | null {
  const active = earlierStatuses.filter((s) => s !== "cancelled" && s !== "rejected");
  if (active.length === 0) return null;
  if (active.every((s) => s === "awaiting_payment")) {
    return "You already requested this swatch. Pay the freight from Sample orders to receive it.";
  }
  return "You have already used your free swatch for this product.";
}
