import { describe, expect, it } from "vitest";
import {
  canBuyerCancelBulk,
  canBuyerConfirmBulk,
  canSellerCompleteBulk,
  canSellerQuoteBulk,
  isFactoryVisitPurpose,
  normalizeContactPhone,
  parseDateOnly,
  parseOptionalMoney,
} from "./tradeWorkflow";

describe("bulk order workflow", () => {
  it("lets the seller quote only a submitted order", () => {
    expect(canSellerQuoteBulk("submitted")).toBe(true);
    expect(canSellerQuoteBulk("quoted")).toBe(false);
  });

  it("lets the buyer confirm a quote and cancel before confirmation", () => {
    expect(canBuyerConfirmBulk("quoted")).toBe(true);
    expect(canBuyerCancelBulk("submitted")).toBe(true);
    expect(canBuyerCancelBulk("confirmed")).toBe(false);
    expect(canSellerCompleteBulk("confirmed")).toBe(true);
  });
});

describe("factory visit form helpers", () => {
  it("accepts known visit purposes", () => {
    expect(isFactoryVisitPurpose("plant_inspection")).toBe(true);
    expect(isFactoryVisitPurpose("test_drive")).toBe(true);
    expect(isFactoryVisitPurpose("tour")).toBe(false);
  });

  it("parses dates, money, and contact phones", () => {
    expect(parseDateOnly("2026-12-30")?.toISOString()).toBe("2026-12-30T00:00:00.000Z");
    expect(parseDateOnly("30-12-2026")).toBeNull();
    expect(parseOptionalMoney("125.456")).toBe(125.46);
    expect(normalizeContactPhone("+91 98765 43210")).toBe("+919876543210");
    expect(normalizeContactPhone("123")).toBeNull();
  });
});
