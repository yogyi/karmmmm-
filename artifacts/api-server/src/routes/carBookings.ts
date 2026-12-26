import { Router, type IRouter } from "express";
import { prisma } from "@workspace/db";
import { rateLimit } from "../lib/rateLimit";
import {
  CAR_BOOKING_ADVANCE_LABEL,
  CAR_BOOKING_ADVANCE_PAISE,
  isBookingEmail,
  issueCarBookingToken,
  normalizeIndianPhone,
  verifyCarBookingToken,
} from "../lib/carBooking";
import {
  confirmRazorpayOrderPaid,
  getRazorpayClient,
  getRazorpayKeyId,
  razorpayConfigured,
  verifyPaymentSignature,
} from "../lib/razorpayAccess";

const router: IRouter = Router();

const createLimit = rateLimit({ windowMs: 60_000, max: 12 });
const verifyLimit = rateLimit({ windowMs: 60_000, max: 30 });

function formatBooking(row: {
  id: number;
  productId: number;
  productName: string;
  supplierName: string;
  buyerName: string;
  buyerEmail: string;
  buyerPhone: string;
  city: string;
  variant: string | null;
  amountPaise: number;
  paymentStatus: string;
  status: string;
  razorpayPaymentId: string | null;
  paidAt: Date | null;
}) {
  return {
    id: row.id,
    productId: row.productId,
    productName: row.productName,
    supplierName: row.supplierName,
    buyerName: row.buyerName,
    buyerEmail: row.buyerEmail,
    buyerPhone: row.buyerPhone,
    city: row.city,
    variant: row.variant,
    amountPaise: row.amountPaise,
    amountLabel: CAR_BOOKING_ADVANCE_LABEL,
    paymentStatus: row.paymentStatus,
    status: row.status,
    razorpayPaymentId: row.razorpayPaymentId,
    paidAt: row.paidAt ? row.paidAt.toISOString() : null,
  };
}

function bookingTokenFrom(req: { body?: Record<string, unknown>; headers: Record<string, unknown> }): string {
  const header = req.headers["x-kb-booking-token"];
  if (typeof header === "string" && header.trim()) return header.trim();
  return String(req.body?.bookingToken || "").trim();
}

async function markBookingPaid(bookingId: number, paymentId: string) {
  return prisma.carBooking.update({
    where: { id: bookingId },
    data: {
      paymentStatus: "paid",
      status: "booked",
      razorpayPaymentId: paymentId,
      paidAt: new Date(),
    },
  });
}

router.get("/car-bookings/config", (_req, res) => {
  if (!razorpayConfigured()) {
    res.status(503).json({ error: "Razorpay is not configured", configured: false });
    return;
  }
  res.json({
    configured: true,
    amountPaise: CAR_BOOKING_ADVANCE_PAISE,
    amountLabel: CAR_BOOKING_ADVANCE_LABEL,
    currency: "INR",
    keyId: getRazorpayKeyId(),
  });
});

router.post("/car-bookings", createLimit, async (req, res) => {
  try {
    if (!razorpayConfigured()) {
      res.status(503).json({ error: "Razorpay is not configured" });
      return;
    }

    const productId = Number(req.body?.productId);
    const buyerName = String(req.body?.buyerName || "").trim();
    const buyerEmail = String(req.body?.buyerEmail || "").trim().toLowerCase();
    const buyerPhone = normalizeIndianPhone(String(req.body?.buyerPhone || ""));
    const city = String(req.body?.city || "").trim();
    const variant = String(req.body?.variant || "").trim().slice(0, 120) || null;
    const note = String(req.body?.note || "").trim().slice(0, 300) || null;

    if (!Number.isInteger(productId) || productId <= 0) {
      res.status(400).json({ error: "Choose a car to book" });
      return;
    }
    if (buyerName.length < 2 || buyerName.length > 80) {
      res.status(400).json({ error: "Enter your full name" });
      return;
    }
    if (!isBookingEmail(buyerEmail)) {
      res.status(400).json({ error: "Enter a valid email" });
      return;
    }
    if (!buyerPhone) {
      res.status(400).json({ error: "Enter a valid 10-digit mobile number" });
      return;
    }
    if (city.length < 2 || city.length > 80) {
      res.status(400).json({ error: "Enter your city" });
      return;
    }

    const product = await prisma.product.findUnique({
      where: { id: productId },
      include: {
        category: { select: { slug: true } },
        supplier: { select: { companyName: true } },
      },
    });
    if (!product || !product.inStock) {
      res.status(404).json({ error: "This car is not available to book" });
      return;
    }
    if (product.category.slug !== "automotive") {
      res.status(400).json({ error: "Booking is available for cars only" });
      return;
    }

    const booking = await prisma.carBooking.create({
      data: {
        productId: product.id,
        productName: product.name,
        supplierId: product.supplierId,
        supplierName: product.supplier.companyName,
        buyerName,
        buyerEmail,
        buyerPhone,
        city,
        variant,
        note,
        amountPaise: CAR_BOOKING_ADVANCE_PAISE,
        paymentStatus: "unpaid",
        status: "awaiting_payment",
      },
    });

    const razorpay = getRazorpayClient();
    const receipt = `car_${booking.id}_${Date.now()}`.slice(0, 40);
    const order = await razorpay.orders.create({
      amount: CAR_BOOKING_ADVANCE_PAISE,
      currency: "INR",
      receipt,
      notes: {
        purpose: "karmbaba_car_booking",
        bookingId: String(booking.id),
        productId: String(product.id),
      },
    });

    const updated = await prisma.carBooking.update({
      where: { id: booking.id },
      data: { razorpayOrderId: order.id },
    });

    res.status(201).json({
      booking: formatBooking(updated),
      bookingToken: issueCarBookingToken(updated.id),
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      keyId: getRazorpayKeyId(),
      amountLabel: CAR_BOOKING_ADVANCE_LABEL,
    });
  } catch (err) {
    req.log?.error({ err }, "Car booking create failed");
    const statusCode =
      typeof err === "object" && err && "statusCode" in err
        ? Number((err as { statusCode?: number }).statusCode)
        : 0;
    if (statusCode === 401) {
      res.status(502).json({
        error: "Razorpay authentication failed. Check the payment keys and try again.",
      });
      return;
    }
    res.status(502).json({ error: "Could not start the booking payment. Please try again." });
  }
});

router.post("/car-bookings/:id/verify", verifyLimit, async (req, res) => {
  try {
    if (!razorpayConfigured()) {
      res.status(503).json({ error: "Razorpay is not configured" });
      return;
    }
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: "Invalid booking" });
      return;
    }
    if (!verifyCarBookingToken(bookingTokenFrom(req), id)) {
      res.status(403).json({ error: "Booking session expired. Start the booking again." });
      return;
    }

    const row = await prisma.carBooking.findUnique({ where: { id } });
    if (!row) {
      res.status(404).json({ error: "Booking not found" });
      return;
    }
    if (row.paymentStatus === "paid") {
      res.json({ ok: true, paid: true, booking: formatBooking(row) });
      return;
    }

    const orderId = String(req.body?.razorpay_order_id || row.razorpayOrderId || "").trim();
    const paymentId = String(req.body?.razorpay_payment_id || "").trim();
    const signature = String(req.body?.razorpay_signature || "").trim();
    if (!orderId) {
      res.status(400).json({ error: "Missing payment details" });
      return;
    }
    if (row.razorpayOrderId && row.razorpayOrderId !== orderId) {
      res.status(400).json({ error: "Payment order does not match this booking" });
      return;
    }
    if (row.amountPaise !== CAR_BOOKING_ADVANCE_PAISE) {
      res.status(400).json({ error: "Unexpected booking amount" });
      return;
    }

    let trustedPaymentId = paymentId;
    if (paymentId && signature && verifyPaymentSignature({ orderId, paymentId, signature })) {
      const razorpay = getRazorpayClient();
      const order = await razorpay.orders.fetch(orderId);
      if (Number(order.amount) !== CAR_BOOKING_ADVANCE_PAISE || order.currency !== "INR") {
        res.status(400).json({ error: "Unexpected payment amount" });
        return;
      }
    } else {
      const confirmed = await confirmRazorpayOrderPaid(orderId, CAR_BOOKING_ADVANCE_PAISE);
      if (!confirmed.ok || !confirmed.paymentId) {
        res.status(400).json({ error: confirmed.error || "Payment verification failed" });
        return;
      }
      trustedPaymentId = confirmed.paymentId;
    }

    const paid = await markBookingPaid(row.id, trustedPaymentId || `order_${orderId}`);
    res.json({ ok: true, paid: true, booking: formatBooking(paid) });
  } catch (err) {
    req.log?.error({ err }, "Car booking verify failed");
    res.status(502).json({ error: "Could not verify the booking payment. Please try again." });
  }
});

router.post("/car-bookings/:id/confirm-order", verifyLimit, async (req, res) => {
  try {
    if (!razorpayConfigured()) {
      res.status(503).json({ error: "Razorpay is not configured" });
      return;
    }
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: "Invalid booking" });
      return;
    }
    if (!verifyCarBookingToken(bookingTokenFrom(req), id)) {
      res.status(403).json({ error: "Booking session expired. Start the booking again." });
      return;
    }

    const row = await prisma.carBooking.findUnique({ where: { id } });
    if (!row) {
      res.status(404).json({ error: "Booking not found" });
      return;
    }
    if (row.paymentStatus === "paid") {
      res.json({ ok: true, paid: true, booking: formatBooking(row) });
      return;
    }

    const orderId = String(req.body?.orderId || req.body?.razorpay_order_id || row.razorpayOrderId || "").trim();
    if (!orderId) {
      res.status(400).json({ error: "Missing order id" });
      return;
    }
    if (row.razorpayOrderId && row.razorpayOrderId !== orderId) {
      res.status(400).json({ error: "Payment order does not match this booking" });
      return;
    }

    const confirmed = await confirmRazorpayOrderPaid(orderId, CAR_BOOKING_ADVANCE_PAISE);
    if (!confirmed.ok || !confirmed.paymentId) {
      res.status(402).json({
        ok: false,
        paid: false,
        error: confirmed.error || "Payment not completed yet",
      });
      return;
    }

    const paid = await markBookingPaid(row.id, confirmed.paymentId);
    res.json({ ok: true, paid: true, booking: formatBooking(paid) });
  } catch (err) {
    req.log?.error({ err }, "Car booking confirm failed");
    res.status(502).json({ error: "Could not confirm the booking payment. Please try again." });
  }
});

export default router;
