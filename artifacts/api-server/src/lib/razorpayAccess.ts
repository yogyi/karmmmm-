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
  const orderId = String(input.orderId || "").trim();
  const paymentId = String(input.paymentId || "").trim();
  const signature = String(input.signature || "").trim().toLowerCase();
  if (!orderId || !paymentId || !signature) return false;
  const expected = crypto
    .createHmac("sha256", getRazorpaySecret())
    .update(`${orderId}|${paymentId}`)
    .digest("hex");
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(signature, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/** True when Razorpay reports the order as paid for the expected INR amount. */
export async function confirmRazorpayOrderPaid(
  orderId: string,
  expectedPaise: number,
): Promise<{
  ok: boolean;
  paymentId?: string;
  error?: string;
}> {
  const id = String(orderId || "").trim();
  if (!id) return { ok: false, error: "Missing order id" };

  const razorpay = getRazorpayClient();
  const order = await razorpay.orders.fetch(id);
  const amount = Number(order.amount);
  if (amount !== expectedPaise || order.currency !== "INR") {
    return { ok: false, error: "Unexpected payment amount" };
  }

  // Prefer explicit paid status; also accept when a captured/authorized payment exists
  // (mobile UPI sometimes returns to the app before signature handler runs).
  const payments = await razorpay.orders.fetchPayments(id);
  const items = Array.isArray((payments as { items?: unknown[] }).items)
    ? ((payments as { items: Array<{ id?: string; status?: string }> }).items)
    : [];
  const successful = items.find((p) => {
    const st = String(p.status || "").toLowerCase();
    return st === "captured" || st === "authorized";
  });

  if (successful?.id) {
    return { ok: true, paymentId: String(successful.id) };
  }

  const status = String(order.status || "").toLowerCase();
  if (status === "paid") {
    return { ok: true, paymentId: `order_${id}` };
  }

  return { ok: false, error: "Payment not completed yet" };
}

/** True when Razorpay reports the order as paid for our ₹1 access fee. */
export async function confirmAccessOrderPaid(orderId: string): Promise<{
  ok: boolean;
  paymentId?: string;
  error?: string;
}> {
  return confirmRazorpayOrderPaid(orderId, ACCESS_FEE_PAISE);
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
