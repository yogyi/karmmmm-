import { describe, expect, it } from "vitest";
import {
  DOMESTIC_AVG_PAISE,
  INTERNATIONAL_AVG_PAISE,
  makeSampleTrackingNumber,
  quoteSampleFreight,
} from "./sampleFreight";

describe("quoteSampleFreight", () => {
  it("uses Zone A rates for Haryana pincodes", () => {
    const quote = quoteSampleFreight({
      country: "India",
      state: "Haryana",
      pincode: "132103",
      quantity: 250,
    });
    expect(quote.zone).toBe("domestic");
    expect(quote.basis).toBe("location");
    expect(quote.zoneLabel).toContain("Zone A");
    expect(quote.amountPaise).toBe(12900);
  });

  it("uses Zone A 500 g rates for Delhi", () => {
    const quote = quoteSampleFreight({
      country: "India",
      pincode: "110001",
      quantity: 500,
    });
    expect(quote.amountPaise).toBe(14900);
  });

  it("uses Zone B metro rates for Hyderabad", () => {
    const quote = quoteSampleFreight({
      country: "India",
      city: "Hyderabad",
      pincode: "500001",
      quantity: 500,
    });
    expect(quote.zoneLabel).toContain("Zone B");
    expect(quote.amountPaise).toBe(19900);
  });

  it("uses Zone C rates for the rest of India", () => {
    const quote = quoteSampleFreight({
      country: "India",
      state: "Rajasthan",
      city: "Jaipur",
      pincode: "302001",
      quantity: 250,
    });
    expect(quote.zoneLabel).toContain("Zone C");
    expect(quote.amountPaise).toBe(18900);
  });

  it("uses Zone D rates for North-East and remote pins", () => {
    const quote = quoteSampleFreight({
      country: "India",
      pincode: "793001",
      quantity: 250,
    });
    expect(quote.zoneLabel).toContain("Zone D");
    expect(quote.amountPaise).toBe(29900);
  });

  it("falls back to the rest-of-India rate when the destination is incomplete", () => {
    const quote = quoteSampleFreight({ country: "India", pincode: "", quantity: 250 });
    expect(quote.zone).toBe("domestic");
    expect(quote.basis).toBe("average");
    expect(quote.amountPaise).toBe(DOMESTIC_AVG_PAISE);
  });

  it("uses UAE and GCC express rates", () => {
    const quote = quoteSampleFreight({
      country: "United Arab Emirates",
      pincode: "00000",
      quantity: 250,
    });
    expect(quote.zone).toBe("international");
    expect(quote.basis).toBe("location");
    expect(quote.amountPaise).toBe(190000);
  });

  it("uses USA and Canada 500 g rates", () => {
    const quote = quoteSampleFreight({
      country: "United States",
      quantity: 500,
    });
    expect(quote.amountPaise).toBe(190000);
  });

  it("falls back to the international average for unlisted countries", () => {
    const quote = quoteSampleFreight({
      country: "Fiji",
      quantity: 250,
    });
    expect(quote.zone).toBe("international");
    expect(quote.basis).toBe("average");
    expect(quote.amountPaise).toBe(INTERNATIONAL_AVG_PAISE);
  });
});

describe("makeSampleTrackingNumber", () => {
  it("pads the sample id", () => {
    expect(makeSampleTrackingNumber(42)).toBe("KBV-SMP-000042");
  });
});
