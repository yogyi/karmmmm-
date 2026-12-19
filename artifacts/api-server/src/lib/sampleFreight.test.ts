import { describe, expect, it } from "vitest";
import {
  DOMESTIC_AVG_PAISE,
  INTERNATIONAL_AVG_PAISE,
  makeSampleTrackingNumber,
  quoteSampleFreight,
} from "./sampleFreight";

describe("quoteSampleFreight", () => {
  it("uses a local India slab for Haryana pincodes", () => {
    const quote = quoteSampleFreight({
      country: "India",
      pincode: "132103",
      quantity: 1,
    });
    expect(quote.zone).toBe("domestic");
    expect(quote.basis).toBe("location");
    expect(quote.amountPaise).toBe(7900);
  });

  it("falls back to the domestic average when the pincode is missing", () => {
    const quote = quoteSampleFreight({ country: "India", pincode: "", quantity: 1 });
    expect(quote.zone).toBe("domestic");
    expect(quote.basis).toBe("average");
    expect(quote.amountPaise).toBe(DOMESTIC_AVG_PAISE);
  });

  it("uses a Middle East slab for UAE", () => {
    const quote = quoteSampleFreight({
      country: "United Arab Emirates",
      pincode: "00000",
      quantity: 1,
    });
    expect(quote.zone).toBe("international");
    expect(quote.basis).toBe("location");
    expect(quote.amountPaise).toBe(129900);
  });

  it("falls back to the international average for unlisted countries", () => {
    const quote = quoteSampleFreight({
      country: "Fiji",
      quantity: 1,
    });
    expect(quote.zone).toBe("international");
    expect(quote.basis).toBe("average");
    expect(quote.amountPaise).toBe(INTERNATIONAL_AVG_PAISE);
  });

  it("adds a per-extra-unit surcharge", () => {
    const one = quoteSampleFreight({ country: "India", pincode: "110001", quantity: 1 });
    const three = quoteSampleFreight({ country: "India", pincode: "110001", quantity: 3 });
    expect(three.amountPaise).toBe(one.amountPaise + 4000);
  });
});

describe("makeSampleTrackingNumber", () => {
  it("pads the sample id", () => {
    expect(makeSampleTrackingNumber(42)).toBe("KBV-SMP-000042");
  });
});
