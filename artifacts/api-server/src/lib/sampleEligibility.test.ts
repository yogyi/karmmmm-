import { describe, expect, it } from "vitest";
import {
  isSampleBlockedByCategoryOrTags,
  repeatSwatchError,
  resolveSampleQuantity,
  sampleKindFor,
} from "./sampleEligibility";

const home = { inStock: true, samplesAllowed: true, categorySlug: "home-living" };

describe("sampleKindFor", () => {
  it("gives comforters no sample, even when the listing allows it", () => {
    expect(sampleKindFor({ ...home, name: "San Marco Blush Peach — Single Bed Comforter" })).toBe("none");
    expect(
      sampleKindFor({ ...home, name: "San Marco Caramel Spring — Double Bed Set", tags: ["San Marco", "comforter"] }),
    ).toBe("none");
  });

  it("gives mink blankets and carpets a swatch, even when the listing flag is off", () => {
    expect(
      sampleKindFor({ inStock: true, samplesAllowed: false, categorySlug: "textiles", name: "Mink Blanket 04" }),
    ).toBe("swatch");
    expect(
      sampleKindFor({ ...home, samplesAllowed: false, name: "Alicant Rug", tags: ["Javi", "rug", "carpet"] }),
    ).toBe("swatch");
  });

  it("follows dedicated category slugs", () => {
    const base = { inStock: true, samplesAllowed: false, name: "Design 12" };
    expect(sampleKindFor({ ...base, categorySlug: "mink-blankets" })).toBe("swatch");
    expect(sampleKindFor({ ...base, categorySlug: "carpets" })).toBe("swatch");
    expect(sampleKindFor({ ...base, samplesAllowed: true, categorySlug: "comforters" })).toBe("none");
  });

  it("keeps rice on gram packs", () => {
    const rice = { inStock: true, categorySlug: "agriculture", name: "Traditional Steam Basmati Rice" };
    expect(sampleKindFor({ ...rice, samplesAllowed: true })).toBe("grams");
    expect(sampleKindFor({ ...rice, samplesAllowed: false })).toBe("none");
  });

  it("gives cars and out-of-stock items no sample", () => {
    expect(
      sampleKindFor({ inStock: true, samplesAllowed: true, categorySlug: "automotive", name: "Brezza", tags: ["carpet"] }),
    ).toBe("none");
    expect(sampleKindFor({ ...home, inStock: false, name: "Alicant Rug" })).toBe("none");
  });
});

describe("isSampleBlockedByCategoryOrTags", () => {
  it("blocks car tags without catching carpet", () => {
    expect(isSampleBlockedByCategoryOrTags("home-living", ["carpet"])).toBe(false);
    expect(isSampleBlockedByCategoryOrTags("machinery", ["used car"])).toBe(true);
  });
});

describe("resolveSampleQuantity", () => {
  it("accepts a swatch without grams", () => {
    expect(resolveSampleQuantity("swatch", undefined)).toEqual({ quantity: 1, unit: "swatch" });
  });
  it("keeps the 250–500 g range for packs", () => {
    expect(resolveSampleQuantity("grams", undefined)).toEqual({ quantity: 250, unit: "g" });
    expect(resolveSampleQuantity("grams", 500)).toEqual({ quantity: 500, unit: "g" });
    expect(resolveSampleQuantity("grams", 501)).toHaveProperty("error");
    expect(resolveSampleQuantity("grams", "abc")).toHaveProperty("error");
  });
});

describe("repeatSwatchError", () => {
  it("allows the first swatch and one after a cancelled or rejected request", () => {
    expect(repeatSwatchError([])).toBeNull();
    expect(repeatSwatchError(["cancelled", "rejected"])).toBeNull();
  });
  it("stops a second swatch", () => {
    expect(repeatSwatchError(["delivered"])).toMatch(/already used/);
    expect(repeatSwatchError(["awaiting_payment"])).toMatch(/Pay the freight/);
  });
});
