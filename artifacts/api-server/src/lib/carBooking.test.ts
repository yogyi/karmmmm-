import { describe, expect, it } from "vitest";
import {
  CAR_BOOKING_ADVANCE_PAISE,
  isBookingEmail,
  normalizeIndianPhone,
} from "./carBooking";

describe("car booking advance", () => {
  it("charges ₹11,000 in paise", () => {
    expect(CAR_BOOKING_ADVANCE_PAISE).toBe(1_100_000);
  });

  it("accepts Indian mobile numbers", () => {
    expect(normalizeIndianPhone("9876543210")).toBe("9876543210");
    expect(normalizeIndianPhone("+91 98765 43210")).toBe("9876543210");
    expect(normalizeIndianPhone("12345")).toBeNull();
  });

  it("accepts a booking email", () => {
    expect(isBookingEmail("buyer@example.com")).toBe(true);
    expect(isBookingEmail("not-an-email")).toBe(false);
  });
});
