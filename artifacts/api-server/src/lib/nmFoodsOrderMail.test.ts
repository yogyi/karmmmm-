import { describe, expect, it } from "vitest";
import { isNmFoodsSupplier, NM_FOODS_ORDER_EMAIL, NM_FOODS_SUPPLIER_ID } from "./nmFoodsOrderMail";

describe("NM Foods order mail", () => {
  it("targets the NM Foods export inbox and listing", () => {
    expect(NM_FOODS_ORDER_EMAIL).toBe("nmfoods.exports@gmail.com");
    expect(NM_FOODS_SUPPLIER_ID).toBe(627);
  });

  it("still covers the listing renamed to Raag Overseas", () => {
    expect(isNmFoodsSupplier({ id: 630, companyName: "Raag Overseas", slug: "raag-overseas" })).toBe(true);
    expect(isNmFoodsSupplier({ id: 623, companyName: "Kabir International", slug: "kabir-international" })).toBe(false);
  });
});
