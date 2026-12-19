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
  isSampleEligible,
  SAMPLE_QTY_MAX,
  SAMPLE_QTY_MIN,
} from "../lib/sampleEligibility";

const router: IRouter = Router();

type SampleRow = Prisma.SampleOrderGetPayload<object>;

function formatSample(row: SampleRow) {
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
    status: row.status,
    sellerMessage: row.sellerMessage,
    courierName: row.courierName,
    trackingNumber: row.trackingNumber,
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
  const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(rawId, 10);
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

  const quantity = Math.floor(
    typeof body.quantity === "number" ? body.quantity : Number(body.quantity ?? 1),
  );
  if (!Number.isFinite(quantity) || quantity < SAMPLE_QTY_MIN || quantity > SAMPLE_QTY_MAX) {
    res.status(400).json({
      error: `Sample quantity must be between ${SAMPLE_QTY_MIN} and ${SAMPLE_QTY_MAX}`,
    });
    return;
  }

  const shipName = String(body.shipName ?? "").trim();
  const shipPhone = String(body.shipPhone ?? "").trim();
  const shipAddress = String(body.shipAddress ?? "").trim();
  const shipCity = String(body.shipCity ?? "").trim();
  const shipState = String(body.shipState ?? "").trim();
  const shipPincode = String(body.shipPincode ?? "").trim();
  if (!shipName || !shipPhone || !shipAddress || !shipCity || !shipState || !shipPincode) {
    res.status(400).json({
      error: "Ship-to name, phone, address, city, state and pincode are required",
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

  const eligible = isSampleEligible({
    inStock: product.inStock,
    samplesAllowed: product.samplesAllowed,
    tags: product.tags,
    categorySlug: product.category?.slug ?? null,
  });
  if (!eligible) {
    res.status(400).json({
      error: "This product is not eligible for sample orders",
    });
    return;
  }

  if (parseLinkedSupplierId(dbUser) === product.supplierId) {
    res.status(400).json({ error: "You cannot request a sample from your own shop" });
    return;
  }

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
      unit: product.unit || "piece",
      note: typeof body.note === "string" ? body.note.trim() || null : null,
      shipName,
      shipPhone,
      shipAddress,
      shipCity,
      shipState,
      shipPincode,
      status: "pending",
    },
  });

  try {
    const { notifyIfMaharaniRiceOrder } = await import("../lib/maharaniOrderMail");
    await notifyIfMaharaniRiceOrder(
      { supplierId: row.supplierId, productId: row.productId },
      {
        kind: "sample",
        productName: row.productName,
        quantity: row.quantity,
        unit: row.unit,
        buyerName: row.buyerName,
        buyerEmail: row.buyerEmail,
        buyerPhone: row.shipPhone,
        message: row.note,
        shipTo: `${row.shipName}, ${row.shipPhone}, ${row.shipAddress}, ${row.shipCity}, ${row.shipState} ${row.shipPincode}`,
        referenceId: `SAMPLE-${row.id}`,
      },
    );
  } catch (err) {
    console.warn("Failed to email Maharani Rice sample order", err);
  }

  res.status(201).json(formatSample(row));
});

router.post("/sample-orders/:id/cancel", requireClerkAuth, async (req, res): Promise<void> => {
  const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(rawId, 10);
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
  if (row.status !== "pending") {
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
  const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(rawId, 10);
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
  const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(rawId, 10);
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
  const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(rawId, 10);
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
  if (row.status !== "accepted") {
    res.status(400).json({ error: "Accept the sample request before shipping" });
    return;
  }
  const courierName = String(req.body?.courierName ?? "").trim();
  const trackingNumber = String(req.body?.trackingNumber ?? "").trim();
  if (!courierName || !trackingNumber) {
    res.status(400).json({ error: "Courier name and tracking number are required" });
    return;
  }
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
  const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(rawId, 10);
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
