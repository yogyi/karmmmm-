import { Router, type IRouter } from "express";
import { rateLimit } from "../lib/rateLimit";
import {
  ACCESS_FEE_LABEL,
  ACCESS_FEE_PAISE,
  confirmAccessOrderPaid,
  getRazorpayClient,
  getRazorpayKeyId,
  issueAccessToken,
  razorpayConfigured,
  verifyAccessToken,
  verifyPaymentSignature,
} from "../lib/razorpayAccess";

const router: IRouter = Router();

const createLimit = rateLimit({ windowMs: 60_000, max: 20 });
const verifyLimit = rateLimit({ windowMs: 60_000, max: 30 });

/**
 * ₹1 access fee before Clerk login / signup (buyer or seller).
 * Public routes — payment unlocks the auth UI.
 */
router.get("/payments/access/config", (_req, res) => {
  if (!razorpayConfigured()) {
    res.status(503).json({ error: "Razorpay is not configured", configured: false });
    return;
  }
  res.json({
    configured: true,
    amountPaise: ACCESS_FEE_PAISE,
    amountLabel: ACCESS_FEE_LABEL,
    currency: "INR",
    keyId: getRazorpayKeyId(),
  });
});

router.get("/payments/access/status", (req, res) => {
  const token =
    (typeof req.query.token === "string" && req.query.token) ||
    (typeof req.headers["x-kb-access-token"] === "string"
      ? req.headers["x-kb-access-token"]
      : "") ||
    "";
  res.json({ paid: verifyAccessToken(token) });
});

router.post("/payments/access/create-order", createLimit, async (req, res) => {
  try {
    if (!razorpayConfigured()) {
      res.status(503).json({ error: "Razorpay is not configured" });
      return;
    }
    const mode =
      req.body?.mode === "seller" || req.body?.mode === "buyer" ? req.body.mode : "buyer";
    const intent =
      req.body?.intent === "register" || req.body?.intent === "login" ? req.body.intent : "login";

    const razorpay = getRazorpayClient();
    const receipt = `kb_${intent}_${mode}_${Date.now()}`.slice(0, 40);
    const order = await razorpay.orders.create({
      amount: ACCESS_FEE_PAISE,
      currency: "INR",
      receipt,
      notes: {
        purpose: "karmbaba_auth_access",
        mode,
        intent,
      },
    });

    res.json({
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      keyId: getRazorpayKeyId(),
      amountLabel: ACCESS_FEE_LABEL,
    });
  } catch (err) {
    req.log?.error({ err }, "Razorpay create-order failed");
    const statusCode =
      typeof err === "object" && err && "statusCode" in err
        ? Number((err as { statusCode?: number }).statusCode)
        : 0;
    const description =
      typeof err === "object" &&
      err &&
      "error" in err &&
      typeof (err as { error?: { description?: unknown } }).error?.description === "string"
        ? (err as { error: { description: string } }).error.description
        : null;
    if (statusCode === 401) {
      res.status(502).json({
        error:
          "Razorpay authentication failed. Check RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in .env (Dashboard → API Keys).",
      });
      return;
    }
    res.status(502).json({
      error: description
        ? `Payment could not start: ${description}`
        : "Could not start payment. Please try again.",
    });
  }
});

router.post("/payments/access/verify", verifyLimit, async (req, res) => {
  try {
    if (!razorpayConfigured()) {
      res.status(503).json({ error: "Razorpay is not configured" });
      return;
    }
    const orderId = String(req.body?.razorpay_order_id || "").trim();
    const paymentId = String(req.body?.razorpay_payment_id || "").trim();
    const signature = String(req.body?.razorpay_signature || "").trim();
    if (!orderId || !paymentId || !signature) {
      res.status(400).json({ error: "Missing payment details" });
      return;
    }

    let trustedPaymentId = paymentId;
    if (!verifyPaymentSignature({ orderId, paymentId, signature })) {
      // Signature mismatch (key rotation / mobile quirks): confirm via Razorpay order API.
      const confirmed = await confirmAccessOrderPaid(orderId);
      if (!confirmed.ok || !confirmed.paymentId) {
        res.status(400).json({
          error: confirmed.error || "Payment verification failed",
        });
        return;
      }
      trustedPaymentId = confirmed.paymentId;
    } else {
      // Confirm order amount is still ₹1 (defense in depth)
      const razorpay = getRazorpayClient();
      const order = await razorpay.orders.fetch(orderId);
      const amount = Number(order.amount);
      if (amount !== ACCESS_FEE_PAISE || order.currency !== "INR") {
        res.status(400).json({ error: "Unexpected payment amount" });
        return;
      }
    }

    const accessToken = issueAccessToken(trustedPaymentId, orderId);
    res.json({
      ok: true,
      accessToken,
      amountLabel: ACCESS_FEE_LABEL,
      paymentId: trustedPaymentId,
    });
  } catch (err) {
    req.log?.error({ err }, "Razorpay verify failed");
    res.status(502).json({ error: "Could not verify payment. Please try again." });
  }
});

/**
 * After Checkout dismiss / UPI return: confirm the order was paid without relying
 * on the client signature handler (often missing on mobile).
 */
router.post("/payments/access/confirm-order", verifyLimit, async (req, res) => {
  try {
    if (!razorpayConfigured()) {
      res.status(503).json({ error: "Razorpay is not configured" });
      return;
    }
    const orderId = String(req.body?.orderId || req.body?.razorpay_order_id || "").trim();
    if (!orderId) {
      res.status(400).json({ error: "Missing order id" });
      return;
    }
    const confirmed = await confirmAccessOrderPaid(orderId);
    if (!confirmed.ok || !confirmed.paymentId) {
      res.status(402).json({
        ok: false,
        paid: false,
        error: confirmed.error || "Payment not completed yet",
      });
      return;
    }
    const accessToken = issueAccessToken(confirmed.paymentId, orderId);
    res.json({
      ok: true,
      paid: true,
      accessToken,
      amountLabel: ACCESS_FEE_LABEL,
      paymentId: confirmed.paymentId,
    });
  } catch (err) {
    req.log?.error({ err }, "Razorpay confirm-order failed");
    res.status(502).json({ error: "Could not confirm payment. Please try again." });
  }
});

export default router;
