import crypto from "node:crypto";

export const CAR_BOOKING_ADVANCE_PAISE = 1_100_000; // ₹11,000
export const CAR_BOOKING_ADVANCE_LABEL = "₹11,000";
const TOKEN_TTL_MS = 2 * 60 * 60 * 1000;

function signingSecret(): string {
  const secret = process.env.SESSION_SECRET?.trim() || process.env.RAZORPAY_KEY_SECRET?.trim();
  if (!secret) throw Object.assign(new Error("Booking signing secret is not configured"), { status: 503 });
  return secret;
}

export function normalizeIndianPhone(value: string): string | null {
  const digits = value.replace(/\D/g, "");
  const local = digits.length === 12 && digits.startsWith("91") ? digits.slice(2) : digits;
  if (!/^[6-9]\d{9}$/.test(local)) return null;
  return local;
}

export function isBookingEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export function issueCarBookingToken(bookingId: number): string {
  const payload = Buffer.from(
    JSON.stringify({ v: 1, b: bookingId, e: Date.now() + TOKEN_TTL_MS }),
    "utf8",
  ).toString("base64url");
  const sig = crypto.createHmac("sha256", signingSecret()).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyCarBookingToken(token: string | null | undefined, bookingId: number): boolean {
  if (!token || typeof token !== "string" || !token.includes(".")) return false;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return false;
  const expected = crypto.createHmac("sha256", signingSecret()).update(payload).digest("base64url");
  const a = Buffer.from(expected);
  const b = Buffer.from(sig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      b?: number;
      e?: number;
    };
    return data.b === bookingId && typeof data.e === "number" && data.e > Date.now();
  } catch {
    return false;
  }
}
