/** Hard-block categories that never support physical samples. */
const BLOCKED_CATEGORY_SLUGS = new Set(["automotive"]);

/** Tags that mark a listing as non-sampleable (cars etc.). */
const BLOCKED_TAG_FRAGMENTS = ["car", "automotive", "vehicle", "automobile"];

export type SampleEligibilityInput = {
  inStock: boolean;
  samplesAllowed: boolean;
  tags?: string[] | null;
  categorySlug?: string | null;
};

export function isSampleBlockedByCategoryOrTags(
  categorySlug: string | null | undefined,
  tags: string[] | null | undefined,
): boolean {
  const slug = (categorySlug ?? "").trim().toLowerCase();
  if (slug && BLOCKED_CATEGORY_SLUGS.has(slug)) return true;

  const tagList = tags ?? [];
  for (const raw of tagList) {
    const t = String(raw).trim().toLowerCase();
    if (!t) continue;
    if (BLOCKED_TAG_FRAGMENTS.some((frag) => t === frag || t.includes(frag))) {
      return true;
    }
  }
  return false;
}

/** Server + API DTO gate for "Request sample" CTA. */
export function isSampleEligible(input: SampleEligibilityInput): boolean {
  if (!input.inStock) return false;
  if (!input.samplesAllowed) return false;
  if (isSampleBlockedByCategoryOrTags(input.categorySlug, input.tags)) return false;
  return true;
}

export const SAMPLE_QTY_MIN = 1;
export const SAMPLE_QTY_MAX = 5;
