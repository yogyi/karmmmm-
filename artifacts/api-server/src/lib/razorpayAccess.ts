import crypto from "node:crypto";
import Razorpay from "razorpay";

export const ACCESS_FEE_PAISE = 100; // ₹1
export const ACCESS_FEE_LABEL = "₹1";
const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function requireEnv(name: string): string {
  const v = process.env[name]?.trim();
  if (!v) throw Object.assign(new Error(`${name} is not configured`), { status: 503 });
  return v;
}

export function razorpayConfigured(): boolean {
  return Boolean(process.env.RAZORPAY_KEY_ID?.trim() && process.env.RAZORPAY_KEY_SECRET?.trim());
}

export function getRazorpayKeyId(): string {
  return requireEnv("RAZORPAY_KEY_ID");
}

function getRazorpaySecret(): string {
  return requireEnv("RAZORPAY_KEY_SECRET");
}

function signingSecret(): string {
  return process.env.SESSION_SECRET?.trim() || getRazorpaySecret();
}

export function getRazorpayClient(): Razorpay {
  return new Razorpay({
    key_id: getRazorpayKeyId(),
    key_secret: getRazorpaySecret(),
  });
}

export function verifyPaymentSignature(input: {
  orderId: string;
  paymentId: string;
  signature: string;
}): boolean {
  const expected = crypto
    .createHmac("sha256", getRazorpaySecret())
    .update(`${input.orderId}|${input.paymentId}`)
    .digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(String(input.signature || ""));
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function issueAccessToken(paymentId: string, orderId: string): string {
  const payload = Buffer.from(
    JSON.stringify({
      v: 1,
      p: paymentId,
      o: orderId,
      e: Date.now() + TOKEN_TTL_MS,
    }),
    "utf8",
  ).toString("base64url");
  const sig = crypto.createHmac("sha256", signingSecret()).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyAccessToken(token: string | null | undefined): boolean {
  if (!token || typeof token !== "string" || !token.includes(".")) return false;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return false;
  const expected = crypto.createHmac("sha256", signingSecret()).update(payload).digest("base64url");
  const a = Buffer.from(expected);
  const b = Buffer.from(sig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      e?: number;
      p?: string;
    };
    if (!data?.p || typeof data.e !== "number") return false;
    return data.e > Date.now();
  } catch {
    return false;
  }
}
