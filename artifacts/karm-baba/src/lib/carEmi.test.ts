import { describe, expect, it } from "vitest";
import { calculateCarEmi, defaultDownPayment } from "./carEmi";

describe("car EMI", () => {
  it("uses 10% down, 9.8% and 48 months by default", () => {
    expect(defaultDownPayment(846_899)).toBe(85_000);
    expect(calculateCarEmi({ price: 846_899 })).toMatchObject({
      loanAmount: 761_899,
      months: 48,
      emi: 19_251,
      payable: 924_048,
    });
  });

  it("recalculates for a custom down payment", () => {
    expect(calculateCarEmi({ price: 846_899, downPayment: 50_000 })).toMatchObject({
      loanAmount: 796_899,
      emi: 20_135,
      payable: 966_480,
    });
  });

  it("caps the down payment at the car price", () => {
    expect(calculateCarEmi({ price: 500_000, downPayment: 900_000 })).toMatchObject({
      downPayment: 500_000,
      loanAmount: 0,
      emi: 0,
      payable: 0,
      interest: 0,
    });
  });

  it("lowers the EMI and raises the interest over a longer period", () => {
    const short = calculateCarEmi({ price: 1_000_000, years: 3 });
    const long = calculateCarEmi({ price: 1_000_000, years: 7 });
    expect(long.emi).toBeLessThan(short.emi);
    expect(long.interest).toBeGreaterThan(short.interest);
  });
});
