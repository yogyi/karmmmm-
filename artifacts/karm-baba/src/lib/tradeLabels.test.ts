import { describe, expect, it } from "vitest";
import {
  bulkLabel,
  isDealerVisit,
  isFleetEnquiry,
  quantityLabel,
  visitLabel,
  visitPurposeLabel,
} from "./tradeLabels";

describe("trade labels", () => {
  it("names automotive requests fleet enquiry and dealer visit", () => {
    expect(bulkLabel(isFleetEnquiry({ categoryName: "Automotive" }))).toBe("Fleet enquiry");
    expect(visitLabel(isDealerVisit({ purpose: "test_drive" }))).toBe("Dealer visit");
    expect(quantityLabel({ quantity: 5, unit: "unit", categoryName: "Automotive" })).toBe("5 vehicles");
  });

  it("keeps bulk order and factory visit for other categories", () => {
    expect(bulkLabel(isFleetEnquiry({ categoryName: "Textiles" }))).toBe("Bulk order");
    expect(bulkLabel(isFleetEnquiry({ categoryName: null }))).toBe("Bulk order");
    expect(visitLabel(isDealerVisit({ purpose: "plant_inspection" }))).toBe("Factory visit");
    expect(quantityLabel({ quantity: 500, unit: "kg", categoryName: "Agriculture" })).toBe("500 kg");
  });

  it("labels purposes from both lists", () => {
    expect(visitPurposeLabel("test_drive")).toBe("Test drive");
    expect(visitPurposeLabel("quality_audit")).toBe("Quality audit");
  });
});
