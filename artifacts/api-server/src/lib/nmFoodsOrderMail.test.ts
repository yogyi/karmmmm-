import { describe, expect, it } from "vitest";
import { NM_FOODS_ORDER_EMAIL, NM_FOODS_SUPPLIER_ID } from "./nmFoodsOrderMail";

describe("NM Foods order mail", () => {
  it("targets the NM Foods export inbox and listing", () => {
    expect(NM_FOODS_ORDER_EMAIL).toBe("nmfoods.exports@gmail.com");
    expect(NM_FOODS_SUPPLIER_ID).toBe(627);
  });
});
