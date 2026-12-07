/**
 * List San Marco blanket designs under supplier Jasraj Hometex.
 * Photos come from the KARM premium catalog PDF.
 *
 *   node --env-file=.env scripts/import-jasraj-hometex-blankets.mjs
 */
import { createRequire } from "node:module";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const require = createRequire(path.join(root, "lib/db/package.json"));
const { PrismaClient } = require("@prisma/client");

const MANIFEST = "/tmp/jasraj-blankets.json";
const SUPPLIER_NAME = "Jasraj Hometex";
const SUPPLIER_SLUG = "jasraj-hometex";

/** Indicative wholesale bands — the catalog lists weights, not prices. */
function priceBand(p) {
  if (p.kind === "plain") return { min: 449, max: 1299 };
  if (p.bed === "Single Bed") return { min: 349, max: 499 };
  return { min: 549, max: 799 };
}

function title(p) {
  const kind = p.kind === "plain" ? "Plain" : "Print";
  return `San Marco ${kind} Blanket ${String(p.number).padStart(2, "0")} — ${p.bed}`;
}

function description(p) {
  const weights = p.weights.join(", ");
  const extra =
    p.kind === "plain"
      ? " Single-bed weights from the range sheet: 1600 gm single ply and 3200 gm double ply. Baby cut pieces (single ply) are also available."
      : "";
  return (
    `San Marco ${p.kind} blanket for ${p.bed.toLowerCase()}, supplied by Jasraj Hometex. ` +
    `Available weight: ${weights}. 2nd quality is also available.${extra} ` +
    `The catalog does not print a price — the listed range is an indicative wholesale band for enquiry.`
  );
}

async function main() {
  const picked = JSON.parse(fs.readFileSync(MANIFEST, "utf8"));
  if (picked.length !== 33) {
    throw new Error(`Expected 33 designs, got ${picked.length}`);
  }

  const prisma = new PrismaClient();
  let supplier = await prisma.supplier.findFirst({
    where: {
      OR: [
        { slug: SUPPLIER_SLUG },
        { companyName: { equals: SUPPLIER_NAME, mode: "insensitive" } },
      ],
    },
  });

  const now = new Date();
  if (!supplier) {
    supplier = await prisma.supplier.create({
      data: {
        companyName: SUPPLIER_NAME,
        legalName: SUPPLIER_NAME,
        slug: SUPPLIER_SLUG,
        description:
          "Jasraj Hometex supplies the San Marco blanket collection — plain and print designs for single and double beds, including 2nd quality and baby cut pieces.",
        location: "India",
        country: "India",
        contactPerson: SUPPLIER_NAME,
        contactEmail: "seller.jasraj-hometex@sellers.karmbaba.local",
        verificationStatus: "verified",
        verificationStep: 5,
        verified: true,
        gstVerified: false,
        verifiedAt: now,
        rating: 4.6,
        responseRate: 90,
        responseTime: "< 8h",
        mainProducts: ["Plain Blankets", "Print Blankets", "San Marco"],
        certifications: ["Brand Catalog"],
        productCount: 0,
        coverUrl: picked[0].image,
      },
    });
    await prisma.shopSubscription.create({
      data: {
        supplierId: supplier.id,
        planCode: "free",
        status: "active",
        region: "inr",
      },
    });
    const email = "seller.jasraj-hometex@sellers.karmbaba.local";
    const existingUser = await prisma.user.findFirst({ where: { email } });
    if (!existingUser) {
      await prisma.user.create({
        data: {
          name: SUPPLIER_NAME,
          email,
          password: null,
          role: "seller",
          company: SUPPLIER_NAME,
          supplierId: supplier.id,
          onboardingCompleted: true,
        },
      });
    }
    console.log(`Created supplier #${supplier.id}`);
  } else {
    console.log(`Using supplier #${supplier.id} ${supplier.companyName}`);
  }

  let category = await prisma.category.findFirst({
    where: {
      OR: [
        { slug: "home-living" },
        { slug: "textiles" },
        { name: { contains: "Home", mode: "insensitive" } },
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
    await prisma.rfq.updateMany({
      where: { productId: { in: ids } },
      data: { productId: null },
    });
    await prisma.product.deleteMany({ where: { id: { in: ids } } });
    console.log(`Removed ${old.length} old products`);
  }

  for (const p of picked) {
    const band = priceBand(p);
    const file = path.join(root, "artifacts/karm-baba/public", p.image);
    if (!fs.existsSync(file)) throw new Error(`Missing image ${file}`);
    await prisma.product.create({
      data: {
        name: title(p),
        description: description(p),
        supplierId: supplier.id,
        categoryId: category.id,
        minPrice: band.min,
        maxPrice: band.max,
        unit: "pc",
        minOrder: 10,
        imageUrl: p.image,
        images: [p.image],
        inStock: true,
        featured: p.number <= 3,
        tags: [
          "San Marco",
          p.kind === "plain" ? "plain" : "print",
          "blanket",
          p.bed === "Single Bed" ? "single" : "double",
        ],
        rating: null,
        reviewCount: 0,
      },
    });
  }

  await prisma.supplier.update({
    where: { id: supplier.id },
    data: {
      companyName: SUPPLIER_NAME,
      productCount: picked.length,
      mainProducts: ["Plain Blankets", "Print Blankets", "Baby Blankets"],
      coverUrl: picked[0].image,
      description:
        "Jasraj Hometex lists the San Marco premium blanket collection: 10 plain double-bed designs and 23 print designs (13 double bed, 10 single bed). 2nd quality and baby cut pieces are available.",
      country: "India",
      location: supplier.location || "India",
      verified: true,
      verificationStatus: "verified",
      verifiedAt: supplier.verifiedAt || now,
    },
  });

  const count = await prisma.product.count({ where: { supplierId: supplier.id } });
  console.log(JSON.stringify({ ok: true, supplierId: supplier.id, products: count, category: category.slug }, null, 2));
  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
