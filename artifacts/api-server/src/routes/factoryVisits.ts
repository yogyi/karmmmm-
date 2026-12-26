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
  canBuyerCancelVisit,
  canSellerCompleteVisit,
  canSellerConfirmVisit,
  canSellerDeclineVisit,
  isFactoryVisitPurpose,
  normalizeContactPhone,
  parseDateOnly,
  parsePositiveInt,
  todayUtcDate,
} from "../lib/tradeWorkflow";

const router: IRouter = Router();

type VisitRow = Prisma.FactoryVisitGetPayload<object>;

function formatVisit(row: VisitRow) {
  return {
    id: row.id,
    supplierId: row.supplierId,
    supplierName: row.supplierName,
    productId: row.productId,
    productName: row.productName,
    buyerId: row.buyerId,
    buyerName: row.buyerName,
    buyerEmail: row.buyerEmail,
    contactName: row.contactName,
    contactPhone: row.contactPhone,
    city: row.city,
    preferredDate: row.preferredDate.toISOString(),
    alternateDate: row.alternateDate?.toISOString() ?? null,
    scheduledAt: row.scheduledAt?.toISOString() ?? null,
    visitorCount: row.visitorCount,
    visitorNames: row.visitorNames,
    purpose: row.purpose,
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
  row: VisitRow,
): boolean {
  if (dbUser.role === "admin") return true;
  if (row.buyerId === dbUser.id) return true;
  return canAccessSupplier(dbUser, row.supplierId);
}

router.get("/factory-visits", requireClerkAuth, async (req, res): Promise<void> => {
  const dbUser = await getAuthenticatedDbUser(req);
  if (!dbUser) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }

  const status =
    typeof req.query.status === "string" && req.query.status.trim()
      ? req.query.status.trim()
      : null;
  const where: Prisma.FactoryVisitWhereInput = {};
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
    prisma.factoryVisit.count({ where }),
    prisma.factoryVisit.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
  ]);

  res.json({ items: items.map(formatVisit), total });
});

router.get("/factory-visits/:id", requireClerkAuth, async (req, res): Promise<void> => {
  const id = parseId(req.params.id);
  if (!Number.isFinite(id)) {
    res.status(400).json({ error: "Invalid factory visit id" });
    return;
  }
  const dbUser = await getAuthenticatedDbUser(req);
  if (!dbUser) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }
  const row = await prisma.factoryVisit.findUnique({ where: { id } });
  if (!row) {
    res.status(404).json({ error: "Factory visit not found" });
    return;
  }
  if (!canView(dbUser, row)) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }
  res.json(formatVisit(row));
});

router.post("/factory-visits", requireClerkAuth, async (req, res): Promise<void> => {
  const dbUser = await getAuthenticatedDbUser(req);
  if (!dbUser) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }
  if (dbUser.role === "seller") {
    res.status(403).json({
      error: "Switch to buyer mode to request a factory visit. Seller mode is for confirming visits.",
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
  const supplierId = parsePositiveInt(body.supplierId);
  const productId = body.productId == null || body.productId === ""
    ? null
    : parsePositiveInt(body.productId);
  const visitorCount = parsePositiveInt(body.visitorCount);
  const contactName = String(body.contactName ?? "").trim();
  const city = String(body.city ?? "").trim();
  const visitorNames = String(body.visitorNames ?? "").trim();
  const purpose = String(body.purpose ?? "").trim();
  const contactPhone = normalizeContactPhone(body.contactPhone);
  const preferredDate = parseDateOnly(body.preferredDate);
  const alternateRaw = body.alternateDate == null ? "" : String(body.alternateDate).trim();
  const alternateDate = alternateRaw ? parseDateOnly(alternateRaw) : null;

  if (!supplierId) {
    res.status(400).json({ error: "Choose a supplier for this factory visit" });
    return;
  }
  if (body.productId != null && body.productId !== "" && !productId) {
    res.status(400).json({ error: "Invalid product" });
    return;
  }
  if (!contactName || !city || !visitorNames) {
    res.status(400).json({ error: "Contact name, city and visitor names are required" });
    return;
  }
  if (!contactPhone) {
    res.status(400).json({ error: "Enter a valid contact phone number" });
    return;
  }
  if (!visitorCount || visitorCount > 20) {
    res.status(400).json({ error: "Visitor count must be between 1 and 20" });
    return;
  }
  if (!isFactoryVisitPurpose(purpose)) {
    res.status(400).json({ error: "Choose a visit purpose" });
    return;
  }
  if (!preferredDate || preferredDate < todayUtcDate()) {
    res.status(400).json({ error: "Preferred visit date must be today or later" });
    return;
  }
  if (alternateRaw && (!alternateDate || alternateDate < todayUtcDate())) {
    res.status(400).json({ error: "Alternate date must be today or later" });
    return;
  }
  if (parseLinkedSupplierId(dbUser) === supplierId) {
    res.status(400).json({ error: "You cannot request a visit to your own factory" });
    return;
  }

  const supplier = await prisma.supplier.findUnique({
    where: { id: supplierId },
    select: { id: true, companyName: true },
  });
  if (!supplier) {
    res.status(404).json({ error: "Supplier not found" });
    return;
  }

  let productName: string | null = null;
  if (productId) {
    const product = await prisma.product.findUnique({
      where: { id: productId },
      select: { id: true, name: true, supplierId: true },
    });
    if (!product || product.supplierId !== supplier.id) {
      res.status(400).json({ error: "That product does not belong to this supplier" });
      return;
    }
    productName = product.name;
  }

  const row = await prisma.factoryVisit.create({
    data: {
      supplierId: supplier.id,
      supplierName: supplier.companyName,
      productId,
      productName,
      buyerId: dbUser.id,
      buyerName: buyerDisplayName(
        dbUser,
        typeof body.buyerName === "string" ? body.buyerName : undefined,
      ),
      buyerEmail: dbUser.email,
      contactName,
      contactPhone,
      city,
      preferredDate,
      alternateDate,
      visitorCount,
      visitorNames,
      purpose,
      note: typeof body.note === "string" ? body.note.trim() || null : null,
      status: "requested",
    },
  });

  res.status(201).json(formatVisit(row));
});

async function loadVisit(
  req: { params: { id?: string | string[] } },
  res: { status: (code: number) => { json: (body: unknown) => void } },
): Promise<{
  dbUser: NonNullable<Awaited<ReturnType<typeof getAuthenticatedDbUser>>>;
  row: VisitRow;
} | null> {
  const id = parseId(req.params.id);
  if (!Number.isFinite(id)) {
    res.status(400).json({ error: "Invalid factory visit id" });
    return null;
  }
  const dbUser = await getAuthenticatedDbUser(req as never);
  if (!dbUser) {
    res.status(401).json({ error: "Authentication required" });
    return null;
  }
  const row = await prisma.factoryVisit.findUnique({ where: { id } });
  if (!row) {
    res.status(404).json({ error: "Factory visit not found" });
    return null;
  }
  return { dbUser, row };
}

router.post("/factory-visits/:id/confirm", requireClerkAuth, async (req, res): Promise<void> => {
  const loaded = await loadVisit(req, res);
  if (!loaded) return;
  const { dbUser, row } = loaded;
  if (!canAccessSupplier(dbUser, row.supplierId) && dbUser.role !== "admin") {
    res.status(403).json({ error: "Only the supplier can confirm this visit" });
    return;
  }
  if (!canSellerConfirmVisit(row.status)) {
    res.status(400).json({ error: "This visit request is not waiting for confirmation" });
    return;
  }
  const scheduledAt = parseDateOnly(req.body?.scheduledDate);
  if (!scheduledAt || scheduledAt < todayUtcDate()) {
    res.status(400).json({ error: "Set a visit date of today or later" });
    return;
  }
  const updated = await prisma.factoryVisit.update({
    where: { id: row.id },
    data: {
      status: "confirmed",
      scheduledAt,
      sellerMessage:
        typeof req.body?.sellerMessage === "string"
          ? req.body.sellerMessage.trim() || null
          : null,
    },
  });
  res.json(formatVisit(updated));
});

router.post("/factory-visits/:id/decline", requireClerkAuth, async (req, res): Promise<void> => {
  const loaded = await loadVisit(req, res);
  if (!loaded) return;
  const { dbUser, row } = loaded;
  if (!canAccessSupplier(dbUser, row.supplierId) && dbUser.role !== "admin") {
    res.status(403).json({ error: "Only the supplier can decline this visit" });
    return;
  }
  if (!canSellerDeclineVisit(row.status)) {
    res.status(400).json({ error: "This visit can no longer be declined" });
    return;
  }
  const message =
    typeof req.body?.sellerMessage === "string" ? req.body.sellerMessage.trim() : "";
  const updated = await prisma.factoryVisit.update({
    where: { id: row.id },
    data: {
      status: "declined",
      sellerMessage: message || row.sellerMessage,
    },
  });
  res.json(formatVisit(updated));
});

router.post("/factory-visits/:id/cancel", requireClerkAuth, async (req, res): Promise<void> => {
  const loaded = await loadVisit(req, res);
  if (!loaded) return;
  const { dbUser, row } = loaded;
  const isBuyer = row.buyerId === dbUser.id || dbUser.role === "admin";
  const isSupplier = canAccessSupplier(dbUser, row.supplierId);
  if (!isBuyer && !isSupplier) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }
  if (!canBuyerCancelVisit(row.status)) {
    res.status(400).json({ error: "This visit can no longer be cancelled" });
    return;
  }
  const updated = await prisma.factoryVisit.update({
    where: { id: row.id },
    data: { status: "cancelled" },
  });
  res.json(formatVisit(updated));
});

router.post("/factory-visits/:id/complete", requireClerkAuth, async (req, res): Promise<void> => {
  const loaded = await loadVisit(req, res);
  if (!loaded) return;
  const { dbUser, row } = loaded;
  if (!canAccessSupplier(dbUser, row.supplierId) && dbUser.role !== "admin") {
    res.status(403).json({ error: "Only the supplier can mark this visit complete" });
    return;
  }
  if (!canSellerCompleteVisit(row.status)) {
    res.status(400).json({ error: "Confirm the visit before marking it complete" });
    return;
  }
  const updated = await prisma.factoryVisit.update({
    where: { id: row.id },
    data: { status: "completed" },
  });
  res.json(formatVisit(updated));
});

export default router;
