import { Router, type IRouter } from "express";
import { prisma, type Prisma } from "@workspace/db";
import { requireClerkAuth } from "../lib/auth";
import {
  canAccessSupplier,
  getAuthenticatedDbUser,
  parseLinkedSupplierId,
} from "../lib/authorize";
import { buyerNeedsKyc } from "../lib/buyerKyc";
import {
  repeatSwatchError,
  resolveSampleQuantity,
  sampleKindFor,
  SWATCH_UNIT,
} from "../lib/sampleEligibility";
import { buildWhatsappE164 } from "../lib/phoneDialCodes";
import {
  KBV_DELIVERY_NAME,
  KBV_DELIVERY_PROMISE,
  makeSampleTrackingNumber,
  quoteSampleFreight,
} from "../lib/sampleFreight";
import {
  confirmRazorpayOrderPaid,
  getRazorpayClient,
  getRazorpayKeyId,
  razorpayConfigured,
  verifyPaymentSignature,
} from "../lib/razorpayAccess";

const router: IRouter = Router();

type SampleRow = Prisma.SampleOrderGetPayload<object>;

function formatSample(row: SampleRow) {
  const paid = row.paymentStatus === "paid";
  return {
    id: row.id,
    productId: row.productId,
    productName: row.productName,
    supplierId: row.supplierId,
    supplierName: row.supplierName,
    buyerId: row.buyerId,
    buyerName: row.buyerName,
    buyerEmail: row.buyerEmail,
    quantity: row.quantity,
    unit: row.unit,
    note: row.note,
    shipName: row.shipName,
    shipPhone: row.shipPhone,
    shipAddress: row.shipAddress,
    shipCity: row.shipCity,
    shipState: row.shipState,
    shipPincode: row.shipPincode,
    shipCountry: row.shipCountry,
    status: row.status,
    sellerMessage: row.sellerMessage,
    courierName: row.courierName,
    trackingNumber: row.trackingNumber,
    freightZone: row.freightZone,
    freightPaise: row.freightPaise,
    freightLabel: row.freightLabel,
    paymentStatus: row.paymentStatus,
    razorpayOrderId: row.razorpayOrderId,
    razorpayPaymentId: row.razorpayPaymentId,
    paidAt: row.paidAt?.toISOString() ?? null,
    deliveryPartner: KBV_DELIVERY_NAME,
    deliveryPromise: paid ? KBV_DELIVERY_PROMISE : null,
    shippedAt: row.shippedAt?.toISOString() ?? null,
    deliveredAt: row.deliveredAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function buyerDisplayName(dbUser: {
  name: string | null;
  company: string | null;
}, fallback?: string): string {
  const placeholderNames = new Set(["buyer", "seller", "user", "admin", ""]);
  const fromProfile = (dbUser.name ?? "").trim();
  const fromForm = (fallback ?? "").trim();
  const fromCompany = (dbUser.company ?? "").trim();
  return (
    (fromProfile && !placeholderNames.has(fromProfile.toLowerCase())
      ? fromProfile
      : null) ||
    (fromForm && !placeholderNames.has(fromForm.toLowerCase()) ? fromForm : null) ||
    fromCompany ||
    fromProfile ||
    fromForm ||
    "Buyer"
  );
}

function canViewSample(
  dbUser: NonNullable<Awaited<ReturnType<typeof getAuthenticatedDbUser>>>,
  row: SampleRow,
): boolean {
  if (dbUser.role === "admin") return true;
  if (row.buyerId === dbUser.id) return true;
  return canAccessSupplier(dbUser, row.supplierId);
}

function parseSampleId(raw: string | string[] | undefined): number {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return parseInt(String(value ?? ""), 10);
}

async function markSampleFreightPaid(
  row: SampleRow,
  paymentId: string,
): Promise<{ row: SampleRow; newlyPaid: boolean }> {
  if (row.paymentStatus === "paid" && row.trackingNumber) {
    return { row, newlyPaid: false };
  }
  const updated = await prisma.sampleOrder.update({
    where: { id: row.id },
    data: {
      paymentStatus: "paid",
      razorpayPaymentId: paymentId,
      paidAt: row.paidAt ?? new Date(),
      status: row.status === "awaiting_payment" ? "pending" : row.status,
      courierName: row.courierName || KBV_DELIVERY_NAME,
      trackingNumber: row.trackingNumber || makeSampleTrackingNumber(row.id),
    },
  });
  return { row: updated, newlyPaid: row.paymentStatus !== "paid" };
}

async function notifyPaidSample(row: SampleRow): Promise<void> {
  try {
    const listing = { supplierId: row.supplierId, productId: row.productId };
    const mail = {
      kind: "sample" as const,
      productName: row.productName,
      quantity: row.quantity,
      unit: row.unit,
      buyerName: row.buyerName,
      buyerEmail: row.buyerEmail,
      buyerPhone: row.shipPhone,
      message: row.note,
      shipTo: `${row.shipName}, ${row.shipPhone}, ${row.shipAddress}, ${row.shipCity}, ${row.shipState} ${row.shipPincode}, ${row.shipCountry}`,
      referenceId: `SAMPLE-${row.id}`,
    };
    const { notifyIfMaharaniRiceOrder } = await import("../lib/maharaniOrderMail");
    await notifyIfMaharaniRiceOrder(listing, mail);
    const { notifyIfNmFoodsOrder } = await import("../lib/nmFoodsOrderMail");
    await notifyIfNmFoodsOrder(listing, mail);
  } catch (err) {
    console.warn("Failed to email listing sample order", err);
  }
}

router.post("/sample-orders/freight-quote", requireClerkAuth, async (req, res): Promise<void> => {
  const dbUser = await getAuthenticatedDbUser(req);
  if (!dbUser) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }
  const quote = quoteSampleFreight({
    country: typeof req.body?.country === "string" ? req.body.country : "India",
    state: typeof req.body?.state === "string" ? req.body.state : "",
    city: typeof req.body?.city === "string" ? req.body.city : "",
    pincode: typeof req.body?.pincode === "string" ? req.body.pincode : "",
    quantity: typeof req.body?.quantity === "number" ? req.body.quantity : Number(req.body?.quantity ?? 250),
  });
  res.json(quote);
});

router.get("/sample-orders", requireClerkAuth, async (req, res): Promise<void> => {
  const dbUser = await getAuthenticatedDbUser(req);
  if (!dbUser) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }

  const status =
    typeof req.query.status === "string" && req.query.status.trim()
      ? req.query.status.trim()
      : null;

  const where: Prisma.SampleOrderWhereInput = {};
  if (status) where.status = status;

  if (dbUser.role === "seller") {
    const supplierId = parseLinkedSupplierId(dbUser);
    if (!supplierId) {
      res.json({ items: [], total: 0 });
      return;
    }
    where.supplierId = supplierId;
    where.paymentStatus = "paid";
  } else if (dbUser.role !== "admin") {
    where.buyerId = dbUser.id;
  }

  const [total, items] = await Promise.all([
    prisma.sampleOrder.count({ where }),
    prisma.sampleOrder.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
  ]);

  res.json({ items: items.map(formatSample), total });
});

router.get("/sample-orders/:id", requireClerkAuth, async (req, res): Promise<void> => {
  const id = parseSampleId(req.params.id);
  if (!Number.isFinite(id)) {
    res.status(400).json({ error: "Invalid sample order id" });
    return;
  }

  const dbUser = await getAuthenticatedDbUser(req);
  if (!dbUser) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }

  const row = await prisma.sampleOrder.findUnique({ where: { id } });
  if (!row) {
    res.status(404).json({ error: "Sample order not found" });
    return;
  }
  if (!canViewSample(dbUser, row)) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }

  res.json(formatSample(row));
});

router.post("/sample-orders", requireClerkAuth, async (req, res): Promise<void> => {
  const dbUser = await getAuthenticatedDbUser(req);
  if (!dbUser) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }
  if (dbUser.role === "seller") {
    res.status(403).json({
      error: "Switch to buyer mode to request samples. Seller mode is for fulfilling sample orders.",
    });
    return;
  }
  if (buyerNeedsKyc(dbUser)) {
    res.status(403).json({
      error: "Complete buyer verification first (about 2 minutes).",
      code: "BUYER_KYC_REQUIRED",
    });
    return;
  }

  const body = req.body as Record<string, unknown>;
  const productId = typeof body.productId === "number" ? body.productId : Number(body.productId);
  if (!Number.isFinite(productId) || productId <= 0) {
    res.status(400).json({ error: "productId is required" });
    return;
  }

  const shipName = String(body.shipName ?? "").trim();
  const shipPhoneRaw = String(body.shipPhone ?? "").trim();
  const shipPhoneDial = String(body.shipPhoneDial ?? "").trim();
  const shipAddress = String(body.shipAddress ?? "").trim();
  const shipCity = String(body.shipCity ?? "").trim();
  const shipState = String(body.shipState ?? "").trim();
  const shipPincode = String(body.shipPincode ?? "").trim();
  const shipCountry = String(body.shipCountry ?? "India").trim() || "India";
  if (!shipName || !shipPhoneRaw || !shipAddress || !shipCity || !shipState || !shipPincode) {
    res.status(400).json({
      error: "Ship-to name, phone, address, city, state and pincode are required",
    });
    return;
  }
  const shipPhone = buildWhatsappE164(shipPhoneRaw, shipPhoneDial || shipCountry);
  if (!shipPhone) {
    res.status(400).json({
      error: "Enter a valid phone number with country code",
    });
    return;
  }

  const product = await prisma.product.findUnique({
    where: { id: productId },
    include: {
      category: { select: { slug: true, name: true } },
      supplier: { select: { id: true, companyName: true } },
    },
  });
  if (!product) {
    res.status(404).json({ error: "Product not found" });
    return;
  }

  const sampleKind = sampleKindFor({
    inStock: product.inStock,
    samplesAllowed: product.samplesAllowed,
    name: product.name,
    tags: product.tags,
    categorySlug: product.category?.slug ?? null,
  });
  if (sampleKind === "none") {
    res.status(400).json({
      error: "This product is not eligible for sample orders",
    });
    return;
  }
  const size = resolveSampleQuantity(sampleKind, body.quantity);
  if ("error" in size) {
    res.status(400).json({ error: size.error });
    return;
  }
  const { quantity, unit } = size;

  if (parseLinkedSupplierId(dbUser) === product.supplierId) {
    res.status(400).json({ error: "You cannot request a sample from your own shop" });
    return;
  }

  if (sampleKind === "swatch") {
    const earlier = await prisma.sampleOrder.findMany({
      where: { buyerId: dbUser.id, productId: product.id, unit: SWATCH_UNIT },
      select: { status: true },
    });
    const repeatError = repeatSwatchError(earlier.map((order) => order.status));
    if (repeatError) {
      res.status(409).json({ error: repeatError });
      return;
    }
  }

  const quote = quoteSampleFreight({
    country: shipCountry,
    state: shipState,
    city: shipCity,
    pincode: shipPincode,
    quantity,
  });

  const row = await prisma.sampleOrder.create({
    data: {
      productId: product.id,
      productName: product.name,
      supplierId: product.supplier.id,
      supplierName: product.supplier.companyName,
      buyerId: dbUser.id,
      buyerName: buyerDisplayName(dbUser, typeof body.buyerName === "string" ? body.buyerName : undefined),
      buyerEmail: dbUser.email,
      quantity,
      unit,
      note: typeof body.note === "string" ? body.note.trim() || null : null,
      shipName,
      shipPhone,
      shipAddress,
      shipCity,
      shipState,
      shipPincode,
      shipCountry: quote.country,
      freightZone: quote.zone,
      freightPaise: quote.amountPaise,
      freightLabel: quote.amountLabel,
      paymentStatus: "unpaid",
      status: "awaiting_payment",
    },
  });

  res.status(201).json(formatSample(row));
});

router.post("/sample-orders/:id/pay/create-order", requireClerkAuth, async (req, res): Promise<void> => {
  try {
    const id = parseSampleId(req.params.id);
    const dbUser = await getAuthenticatedDbUser(req);
    if (!dbUser) {
      res.status(401).json({ error: "Authentication required" });
      return;
    }
    if (!razorpayConfigured()) {
      res.status(503).json({ error: "Razorpay is not configured" });
      return;
    }
    const row = await prisma.sampleOrder.findUnique({ where: { id } });
    if (!row) {
      res.status(404).json({ error: "Sample order not found" });
      return;
    }
    if (row.buyerId !== dbUser.id && dbUser.role !== "admin") {
      res.status(403).json({ error: "Only the buyer can pay sample freight" });
      return;
    }
    if (row.paymentStatus === "paid") {
      res.json({ alreadyPaid: true, sample: formatSample(row) });
      return;
    }
    if (!row.freightPaise || row.freightPaise < 100) {
      res.status(400).json({ error: "Freight amount is missing for this sample" });
      return;
    }

    const razorpay = getRazorpayClient();
    const receipt = `smp_${row.id}_${Date.now()}`.slice(0, 40);
    const order = await razorpay.orders.create({
      amount: row.freightPaise,
      currency: "INR",
      receipt,
      notes: {
        purpose: "karmbaba_sample_freight",
        sampleOrderId: String(row.id),
        zone: row.freightZone || "",
      },
    });
    const updated = await prisma.sampleOrder.update({
      where: { id: row.id },
      data: { razorpayOrderId: order.id },
    });
    res.json({
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      keyId: getRazorpayKeyId(),
      amountLabel: updated.freightLabel,
      sampleOrderId: updated.id,
    });
  } catch (err) {
    req.log?.error({ err }, "Sample freight create-order failed");
    res.status(502).json({ error: "Could not start freight payment. Please try again." });
  }
});

router.post("/sample-orders/:id/pay/verify", requireClerkAuth, async (req, res): Promise<void> => {
  try {
    const id = parseSampleId(req.params.id);
    const dbUser = await getAuthenticatedDbUser(req);
    if (!dbUser) {
      res.status(401).json({ error: "Authentication required" });
      return;
    }
    if (!razorpayConfigured()) {
      res.status(503).json({ error: "Razorpay is not configured" });
      return;
    }
    const row = await prisma.sampleOrder.findUnique({ where: { id } });
    if (!row) {
      res.status(404).json({ error: "Sample order not found" });
      return;
    }
    if (row.buyerId !== dbUser.id && dbUser.role !== "admin") {
      res.status(403).json({ error: "Only the buyer can pay sample freight" });
      return;
    }
    if (row.paymentStatus === "paid") {
      res.json(formatSample(row));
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
      res.status(400).json({ error: "Payment order does not match this sample" });
      return;
    }

    let trustedPaymentId = paymentId;
    const expected = row.freightPaise ?? 0;
    if (paymentId && signature && verifyPaymentSignature({ orderId, paymentId, signature })) {
      const razorpay = getRazorpayClient();
      const order = await razorpay.orders.fetch(orderId);
      if (Number(order.amount) !== expected || order.currency !== "INR") {
        res.status(400).json({ error: "Unexpected payment amount" });
        return;
      }
    } else {
      const confirmed = await confirmRazorpayOrderPaid(orderId, expected);
      if (!confirmed.ok || !confirmed.paymentId) {
        res.status(400).json({ error: confirmed.error || "Payment verification failed" });
        return;
      }
      trustedPaymentId = confirmed.paymentId;
    }

    const paid = await markSampleFreightPaid(row, trustedPaymentId || `order_${orderId}`);
    if (paid.newlyPaid) await notifyPaidSample(paid.row);
    res.json(formatSample(paid.row));
  } catch (err) {
    req.log?.error({ err }, "Sample freight verify failed");
    res.status(502).json({ error: "Could not verify payment. Please try again." });
  }
});

router.post("/sample-orders/:id/pay/confirm-order", requireClerkAuth, async (req, res): Promise<void> => {
  try {
    const id = parseSampleId(req.params.id);
    const dbUser = await getAuthenticatedDbUser(req);
    if (!dbUser) {
      res.status(401).json({ error: "Authentication required" });
      return;
    }
    if (!razorpayConfigured()) {
      res.status(503).json({ error: "Razorpay is not configured" });
      return;
    }
    const row = await prisma.sampleOrder.findUnique({ where: { id } });
    if (!row) {
      res.status(404).json({ error: "Sample order not found" });
      return;
    }
    if (row.buyerId !== dbUser.id && dbUser.role !== "admin") {
      res.status(403).json({ error: "Only the buyer can pay sample freight" });
      return;
    }
    if (row.paymentStatus === "paid") {
      res.json({ ok: true, paid: true, sample: formatSample(row) });
      return;
    }
    const orderId = String(req.body?.orderId || req.body?.razorpay_order_id || row.razorpayOrderId || "").trim();
    if (!orderId) {
      res.status(400).json({ error: "Missing order id" });
      return;
    }
    const confirmed = await confirmRazorpayOrderPaid(orderId, row.freightPaise ?? 0);
    if (!confirmed.ok || !confirmed.paymentId) {
      res.status(402).json({
        ok: false,
        paid: false,
        error: confirmed.error || "Payment not completed yet",
      });
      return;
    }
    const paid = await markSampleFreightPaid(row, confirmed.paymentId);
    if (paid.newlyPaid) await notifyPaidSample(paid.row);
    res.json({ ok: true, paid: true, sample: formatSample(paid.row) });
  } catch (err) {
    req.log?.error({ err }, "Sample freight confirm-order failed");
    res.status(502).json({ error: "Could not confirm payment. Please try again." });
  }
});

router.post("/sample-orders/:id/cancel", requireClerkAuth, async (req, res): Promise<void> => {
  const id = parseSampleId(req.params.id);
  const dbUser = await getAuthenticatedDbUser(req);
  if (!dbUser) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }
  const row = await prisma.sampleOrder.findUnique({ where: { id } });
  if (!row) {
    res.status(404).json({ error: "Sample order not found" });
    return;
  }
  if (row.buyerId !== dbUser.id && dbUser.role !== "admin") {
    res.status(403).json({ error: "Only the buyer can cancel a sample request" });
    return;
  }
  if (row.status !== "pending" && row.status !== "awaiting_payment") {
    res.status(400).json({ error: "Only pending sample requests can be cancelled" });
    return;
  }
  const updated = await prisma.sampleOrder.update({
    where: { id },
    data: { status: "cancelled" },
  });
  res.json(formatSample(updated));
});

router.post("/sample-orders/:id/accept", requireClerkAuth, async (req, res): Promise<void> => {
  const id = parseSampleId(req.params.id);
  const dbUser = await getAuthenticatedDbUser(req);
  if (!dbUser) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }
  const row = await prisma.sampleOrder.findUnique({ where: { id } });
  if (!row) {
    res.status(404).json({ error: "Sample order not found" });
    return;
  }
  if (!canAccessSupplier(dbUser, row.supplierId)) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }
  if (row.paymentStatus !== "paid") {
    res.status(400).json({ error: "Buyer must pay freight before this sample can be accepted" });
    return;
  }
  if (row.status !== "pending") {
    res.status(400).json({ error: "Only pending sample requests can be accepted" });
    return;
  }
  const message =
    typeof req.body?.message === "string" ? req.body.message.trim() || null : null;
  const updated = await prisma.sampleOrder.update({
    where: { id },
    data: {
      status: "accepted",
      sellerMessage: message ?? row.sellerMessage,
    },
  });
  res.json(formatSample(updated));
});

router.post("/sample-orders/:id/reject", requireClerkAuth, async (req, res): Promise<void> => {
  const id = parseSampleId(req.params.id);
  const dbUser = await getAuthenticatedDbUser(req);
  if (!dbUser) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }
  const row = await prisma.sampleOrder.findUnique({ where: { id } });
  if (!row) {
    res.status(404).json({ error: "Sample order not found" });
    return;
  }
  if (!canAccessSupplier(dbUser, row.supplierId)) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }
  if (row.status !== "pending") {
    res.status(400).json({ error: "Only pending sample requests can be rejected" });
    return;
  }
  const message =
    typeof req.body?.message === "string" ? req.body.message.trim() || null : null;
  const updated = await prisma.sampleOrder.update({
    where: { id },
    data: {
      status: "rejected",
      sellerMessage: message ?? "Sample request declined",
    },
  });
  res.json(formatSample(updated));
});

router.post("/sample-orders/:id/ship", requireClerkAuth, async (req, res): Promise<void> => {
  const id = parseSampleId(req.params.id);
  const dbUser = await getAuthenticatedDbUser(req);
  if (!dbUser) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }
  const row = await prisma.sampleOrder.findUnique({ where: { id } });
  if (!row) {
    res.status(404).json({ error: "Sample order not found" });
    return;
  }
  if (!canAccessSupplier(dbUser, row.supplierId)) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }
  if (row.paymentStatus !== "paid") {
    res.status(400).json({ error: "Buyer must pay freight before shipping" });
    return;
  }
  if (row.status !== "accepted") {
    res.status(400).json({ error: "Accept the sample request before shipping" });
    return;
  }
  const courierName = String(req.body?.courierName ?? "").trim() || row.courierName || KBV_DELIVERY_NAME;
  const trackingNumber =
    String(req.body?.trackingNumber ?? "").trim() ||
    row.trackingNumber ||
    makeSampleTrackingNumber(row.id);
  const updated = await prisma.sampleOrder.update({
    where: { id },
    data: {
      status: "shipped",
      courierName,
      trackingNumber,
      shippedAt: new Date(),
    },
  });
  res.json(formatSample(updated));
});

router.post("/sample-orders/:id/deliver", requireClerkAuth, async (req, res): Promise<void> => {
  const id = parseSampleId(req.params.id);
  const dbUser = await getAuthenticatedDbUser(req);
  if (!dbUser) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }
  const row = await prisma.sampleOrder.findUnique({ where: { id } });
  if (!row) {
    res.status(404).json({ error: "Sample order not found" });
    return;
  }
  if (!canAccessSupplier(dbUser, row.supplierId)) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }
  if (row.status !== "shipped") {
    res.status(400).json({ error: "Mark as shipped before confirming delivery" });
    return;
  }
  const updated = await prisma.sampleOrder.update({
    where: { id },
    data: {
      status: "delivered",
      deliveredAt: new Date(),
    },
  });
  res.json(formatSample(updated));
});

export default router;
