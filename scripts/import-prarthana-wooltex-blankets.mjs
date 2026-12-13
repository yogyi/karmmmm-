/**
 * Import Prarthana Wooltex mink blankets at ₹250/kg.
 * GSTIN: 06AAHCP0396G1ZD
 *
 * Expects images already in:
 *   artifacts/karm-baba/public/products/prarthana-wooltex/
 * and a manifest at /tmp/prarthana-blankets.json
 *
 *   node --env-file=.env scripts/import-prarthana-wooltex-blankets.mjs
 */
import { createRequire } from "node:module";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const require = createRequire(path.join(root, "lib/db/package.json"));
const { PrismaClient } = require("@prisma/client");

const GSTIN = "06AAHCP0396G1ZD";
const SUPPLIER_NAME = "Prarthana Wooltex Private Limited";
const SUPPLIER_SLUG = "prarthana-wooltex";
const PRICE = 250;
const MANIFEST = "/tmp/prarthana-blankets.json";
const PUBLIC_DIR = path.join(root, "artifacts/karm-baba/public/products/prarthana-wooltex");

async function main() {
  let picked;
  if (fs.existsSync(MANIFEST)) {
    picked = JSON.parse(fs.readFileSync(MANIFEST, "utf8"));
  } else {
    const files = fs
      .readdirSync(PUBLIC_DIR)
      .filter((f) => f.endsWith(".jpg"))
      .sort();
    picked = files.map((f, i) => ({
      n: i + 1,
      name: `Prarthana Mink Blanket ${String(i + 1).padStart(2, "0")}`,
      slug: f.replace(/\.jpg$/, ""),
      image: `/products/prarthana-wooltex/${f}`,
    }));
  }

  const prisma = new PrismaClient();
  const now = new Date();
  let supplier = await prisma.supplier.findFirst({
    where: {
      OR: [
        { gstin: GSTIN },
        { slug: SUPPLIER_SLUG },
        { companyName: { equals: SUPPLIER_NAME, mode: "insensitive" } },
      ],
    },
  });

  if (!supplier) {
    supplier = await prisma.supplier.create({
      data: {
        companyName: SUPPLIER_NAME,
        legalName: SUPPLIER_NAME,
        slug: SUPPLIER_SLUG,
        gstin: GSTIN,
        description: `${SUPPLIER_NAME} supplies mink / winter blankets for wholesale at ₹${PRICE} per kg. GSTIN ${GSTIN}.`,
        location: "Haryana, India",
        country: "India",
        contactPerson: SUPPLIER_NAME,
        contactEmail: "seller.prarthana-wooltex@sellers.karmbaba.local",
        verificationStatus: "verified",
        verificationStep: 5,
        verified: true,
        gstVerified: true,
        verifiedAt: now,
        rating: 4.6,
        responseRate: 90,
        responseTime: "< 8h",
        mainProducts: ["Mink Blankets", "Winter Blankets"],
        certifications: ["GST Verified"],
        productCount: 0,
        coverUrl: picked[0]?.image,
      },
    });
    await prisma.shopSubscription.create({
      data: { supplierId: supplier.id, planCode: "free", status: "active", region: "inr" },
    });
  }

  let category = await prisma.category.findFirst({
    where: {
      OR: [
        { slug: "home-living" },
        { slug: "textiles" },
        { name: { contains: "Textile", mode: "insensitive" } },
      ],
    },
  });
  if (!category) {
    category = await prisma.category.create({
      data: { name: "Home & Living", slug: "home-living" },
    });
  }

  const old = await prisma.product.findMany({
    where: { supplierId: supplier.id },
    select: { id: true },
  });
  if (old.length) {
    const ids = old.map((o) => o.id);
    await prisma.review.deleteMany({ where: { productId: { in: ids } } });
    await prisma.rfq.updateMany({ where: { productId: { in: ids } }, data: { productId: null } });
    await prisma.product.deleteMany({ where: { id: { in: ids } } });
  }

  for (const p of picked) {
    await prisma.product.create({
      data: {
        name: p.name,
        description: `${p.name} by ${SUPPLIER_NAME}. Wholesale mink / winter blanket. Wholesale price: ₹${PRICE} per kg. GSTIN ${GSTIN}.`,
        supplierId: supplier.id,
        categoryId: category.id,
        minPrice: PRICE,
        maxPrice: PRICE,
        unit: "kg",
        minOrder: 100,
        imageUrl: p.image,
        images: [p.image],
        inStock: true,
        featured: p.n <= 4,
        tags: ["Prarthana", "blanket", "mink", "wooltex"],
      },
    });
  }

  await prisma.supplier.update({
    where: { id: supplier.id },
    data: {
      companyName: SUPPLIER_NAME,
      gstin: GSTIN,
      productCount: picked.length,
      verified: true,
      gstVerified: true,
      verificationStatus: "verified",
    },
  });

  console.log(JSON.stringify({ ok: true, supplierId: supplier.id, products: picked.length, gstin: GSTIN }, null, 2));
  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
