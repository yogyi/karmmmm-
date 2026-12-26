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
  buyerDisplayName,
  canBuyerCancelBulk,
  canBuyerConfirmBulk,
  canSellerCompleteBulk,
  canSellerDeclineBulk,
  canSellerQuoteBulk,
  normalizeContactPhone,
  parseDateOnly,
  parseOptionalMoney,
  parsePositiveInt,
  todayUtcDate,
} from "../lib/tradeWorkflow";

const router: IRouter = Router();

type BulkRow = Prisma.BulkOrderGetPayload<object>;

function money(value: Prisma.Decimal | null | undefined): number | null {
  return value == null ? null : Number(value);
}

function formatBulk(row: BulkRow) {
  return {
    id: row.id,
    productId: row.productId,
    productName: row.productName,
    categoryName: row.categoryName,
    supplierId: row.supplierId,
    supplierName: row.supplierName,
    buyerId: row.buyerId,
    buyerName: row.buyerName,
    buyerEmail: row.buyerEmail,
    quantity: row.quantity,
    unit: row.unit,
    minOrder: row.minOrder,
    targetPrice: money(row.targetPrice),
    quotedUnitPrice: money(row.quotedUnitPrice),
    quotedTotal: money(row.quotedTotal),
    quotedLeadDays: row.quotedLeadDays,
    deliveryCity: row.deliveryCity,
    deliveryState: row.deliveryState,
    deliveryPincode: row.deliveryPincode,
    neededBy: row.neededBy?.toISOString() ?? null,
    contactPhone: row.contactPhone,
    packagingNote: row.packagingNote,
    note: row.note,
    sellerMessage: row.sellerMessage,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function parseId(raw: string | string[] | undefined): number {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return parseInt(String(value ?? ""), 10);
}

function canView(
  dbUser: NonNullable<Awaited<ReturnType<typeof getAuthenticatedDbUser>>>,
  row: BulkRow,
): boolean {
  if (dbUser.role === "admin") return true;
  if (row.buyerId === dbUser.id) return true;
  return canAccessSupplier(dbUser, row.supplierId);
}

router.get("/bulk-orders", requireClerkAuth, async (req, res): Promise<void> => {
  const dbUser = await getAuthenticatedDbUser(req);
  if (!dbUser) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }

  const status =
    typeof req.query.status === "string" && req.query.status.trim()
      ? req.query.status.trim()
      : null;
  const where: Prisma.BulkOrderWhereInput = {};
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
    prisma.bulkOrder.count({ where }),
    prisma.bulkOrder.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
  ]);

  res.json({ items: items.map(formatBulk), total });
});

router.get("/bulk-orders/:id", requireClerkAuth, async (req, res): Promise<void> => {
  const id = parseId(req.params.id);
  if (!Number.isFinite(id)) {
    res.status(400).json({ error: "Invalid bulk order id" });
    return;
  }
  const dbUser = await getAuthenticatedDbUser(req);
  if (!dbUser) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }
  const row = await prisma.bulkOrder.findUnique({ where: { id } });
  if (!row) {
    res.status(404).json({ error: "Bulk order not found" });
    return;
  }
  if (!canView(dbUser, row)) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }
  res.json(formatBulk(row));
});

router.post("/bulk-orders", requireClerkAuth, async (req, res): Promise<void> => {
  const dbUser = await getAuthenticatedDbUser(req);
  if (!dbUser) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }
  if (dbUser.role === "seller") {
    res.status(403).json({
      error: "Switch to buyer mode to place a bulk order. Seller mode is for quoting incoming orders.",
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
  const productId = parsePositiveInt(body.productId);
  const quantity = parsePositiveInt(body.quantity);
  if (!productId) {
    res.status(400).json({ error: "Choose a product for this bulk order" });
    return;
  }
  if (!quantity || quantity > 1_000_000) {
    res.status(400).json({ error: "Enter a valid bulk quantity" });
    return;
  }

  const deliveryCity = String(body.deliveryCity ?? "").trim();
  const deliveryState = String(body.deliveryState ?? "").trim();
  const deliveryPincode = String(body.deliveryPincode ?? "").trim();
  const contactPhone = normalizeContactPhone(body.contactPhone);
  if (!deliveryCity || !deliveryState || !deliveryPincode) {
    res.status(400).json({ error: "Delivery city, state and pincode are required" });
    return;
  }
  if (!contactPhone) {
    res.status(400).json({ error: "Enter a valid contact phone number" });
    return;
  }

  const targetPrice = parseOptionalMoney(body.targetPrice);
  if (targetPrice === undefined) {
    res.status(400).json({ error: "Target price must be a valid amount" });
    return;
  }

  let neededBy: Date | null = null;
  if (body.neededBy != null && String(body.neededBy).trim()) {
    neededBy = parseDateOnly(body.neededBy);
    if (!neededBy || neededBy < todayUtcDate()) {
      res.status(400).json({ error: "Needed-by date must be today or later" });
      return;
    }
  }

  const product = await prisma.product.findUnique({
    where: { id: productId },
    include: {
      category: { select: { name: true } },
      supplier: { select: { id: true, companyName: true } },
    },
  });
  if (!product) {
    res.status(404).json({ error: "Product not found" });
    return;
  }
  if (!product.inStock) {
    res.status(400).json({ error: "This product is currently out of stock" });
    return;
  }
  if (quantity < product.minOrder) {
    res.status(400).json({
      error: `Bulk quantity must be at least ${product.minOrder} ${product.unit}`,
    });
    return;
  }
  if (parseLinkedSupplierId(dbUser) === product.supplierId) {
    res.status(400).json({ error: "You cannot place a bulk order on your own shop" });
    return;
  }

  const row = await prisma.bulkOrder.create({
    data: {
      productId: product.id,
      productName: product.name,
      categoryName: product.category?.name ?? null,
      supplierId: product.supplier.id,
      supplierName: product.supplier.companyName,
      buyerId: dbUser.id,
      buyerName: buyerDisplayName(
        dbUser,
        typeof body.buyerName === "string" ? body.buyerName : undefined,
      ),
      buyerEmail: dbUser.email,
      quantity,
      unit: product.unit,
      minOrder: product.minOrder,
      targetPrice,
      deliveryCity,
      deliveryState,
      deliveryPincode,
      neededBy,
      contactPhone,
      packagingNote:
        typeof body.packagingNote === "string" ? body.packagingNote.trim() || null : null,
      note: typeof body.note === "string" ? body.note.trim() || null : null,
      status: "submitted",
    },
  });

  res.status(201).json(formatBulk(row));
});

async function loadOwnedBulk(
  req: { params: { id?: string | string[] } },
  res: { status: (code: number) => { json: (body: unknown) => void } },
): Promise<{
  dbUser: NonNullable<Awaited<ReturnType<typeof getAuthenticatedDbUser>>>;
  row: BulkRow;
} | null> {
  const id = parseId(req.params.id);
  if (!Number.isFinite(id)) {
    res.status(400).json({ error: "Invalid bulk order id" });
    return null;
  }
  const dbUser = await getAuthenticatedDbUser(req as never);
  if (!dbUser) {
    res.status(401).json({ error: "Authentication required" });
    return null;
  }
  const row = await prisma.bulkOrder.findUnique({ where: { id } });
  if (!row) {
    res.status(404).json({ error: "Bulk order not found" });
    return null;
  }
  return { dbUser, row };
}

router.post("/bulk-orders/:id/quote", requireClerkAuth, async (req, res): Promise<void> => {
  const loaded = await loadOwnedBulk(req, res);
  if (!loaded) return;
  const { dbUser, row } = loaded;
  if (!canAccessSupplier(dbUser, row.supplierId) && dbUser.role !== "admin") {
    res.status(403).json({ error: "Only the listing supplier can quote this order" });
    return;
  }
  if (!canSellerQuoteBulk(row.status)) {
    res.status(400).json({ error: "This bulk order is not waiting for a quote" });
    return;
  }

  const body = req.body as Record<string, unknown>;
  const unitPrice = parseOptionalMoney(body.unitPrice);
  const leadDays = parsePositiveInt(body.leadDays);
  if (unitPrice == null || unitPrice === undefined || unitPrice <= 0) {
    res.status(400).json({ error: "Enter a quoted unit price" });
    return;
  }
  if (!leadDays || leadDays > 365) {
    res.status(400).json({ error: "Lead time must be between 1 and 365 days" });
    return;
  }

  const quotedTotal = Math.round(unitPrice * row.quantity * 100) / 100;
  const updated = await prisma.bulkOrder.update({
    where: { id: row.id },
    data: {
      quotedUnitPrice: unitPrice,
      quotedTotal,
      quotedLeadDays: leadDays,
      sellerMessage:
        typeof body.sellerMessage === "string" ? body.sellerMessage.trim() || null : null,
      status: "quoted",
    },
  });
  res.json(formatBulk(updated));
});

router.post("/bulk-orders/:id/confirm", requireClerkAuth, async (req, res): Promise<void> => {
  const loaded = await loadOwnedBulk(req, res);
  if (!loaded) return;
  const { dbUser, row } = loaded;
  if (row.buyerId !== dbUser.id && dbUser.role !== "admin") {
    res.status(403).json({ error: "Only the buyer can confirm this quote" });
    return;
  }
  if (!canBuyerConfirmBulk(row.status)) {
    res.status(400).json({ error: "This bulk order has no quote to confirm" });
    return;
  }
  const updated = await prisma.bulkOrder.update({
    where: { id: row.id },
    data: { status: "confirmed" },
  });
  res.json(formatBulk(updated));
});

router.post("/bulk-orders/:id/decline", requireClerkAuth, async (req, res): Promise<void> => {
  const loaded = await loadOwnedBulk(req, res);
  if (!loaded) return;
  const { dbUser, row } = loaded;
  if (!canAccessSupplier(dbUser, row.supplierId) && dbUser.role !== "admin") {
    res.status(403).json({ error: "Only the listing supplier can decline this order" });
    return;
  }
  if (!canSellerDeclineBulk(row.status)) {
    res.status(400).json({ error: "This bulk order can no longer be declined" });
    return;
  }
  const message =
    typeof req.body?.sellerMessage === "string" ? req.body.sellerMessage.trim() : "";
  const updated = await prisma.bulkOrder.update({
    where: { id: row.id },
    data: {
      status: "declined",
      sellerMessage: message || row.sellerMessage,
    },
  });
  res.json(formatBulk(updated));
});

router.post("/bulk-orders/:id/cancel", requireClerkAuth, async (req, res): Promise<void> => {
  const loaded = await loadOwnedBulk(req, res);
  if (!loaded) return;
  const { dbUser, row } = loaded;
  if (row.buyerId !== dbUser.id && dbUser.role !== "admin") {
    res.status(403).json({ error: "Only the buyer can cancel this order" });
    return;
  }
  if (!canBuyerCancelBulk(row.status)) {
    res.status(400).json({ error: "This bulk order can no longer be cancelled" });
    return;
  }
  const updated = await prisma.bulkOrder.update({
    where: { id: row.id },
    data: { status: "cancelled" },
  });
  res.json(formatBulk(updated));
});

router.post("/bulk-orders/:id/complete", requireClerkAuth, async (req, res): Promise<void> => {
  const loaded = await loadOwnedBulk(req, res);
  if (!loaded) return;
  const { dbUser, row } = loaded;
  if (!canAccessSupplier(dbUser, row.supplierId) && dbUser.role !== "admin") {
    res.status(403).json({ error: "Only the listing supplier can complete this order" });
    return;
  }
  if (!canSellerCompleteBulk(row.status)) {
    res.status(400).json({ error: "Confirm the order before marking it fulfilled" });
    return;
  }
  const updated = await prisma.bulkOrder.update({
    where: { id: row.id },
    data: { status: "completed" },
  });
  res.json(formatBulk(updated));
});

export default router;
