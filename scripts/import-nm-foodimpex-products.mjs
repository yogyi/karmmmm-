/**
 * Import Chaman Lal Setia Exports Limited rice catalog.
 * Images under artifacts/karm-baba/public/products/chaman-lal-setia/
 * Manifest: /tmp/nm-manifest.json
 *
 *   node --env-file=.env scripts/import-nm-foodimpex-products.mjs
 */
import { createRequire } from "node:module";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const require = createRequire(path.join(root, "lib/db/package.json"));
const { PrismaClient } = require("@prisma/client");

const SUPPLIER_NAME = "Chaman Lal Setia Exports Limited";
const SUPPLIER_SLUG = "chaman-lal-setia-exports";
const MANIFEST = "/tmp/nm-manifest.json";
const PUBLIC_DIR = path.join(root, "artifacts/karm-baba/public/products/chaman-lal-setia");
const IMAGE_BASE = "/products/chaman-lal-setia";

/** Maharani / CLSEL packs replace former NM Foods and Awam retail bags. */
const BRANDED_PACKS = [
  { match: /1121 extra long grain xxxl basmati rice \(5kg/i, name: "Maharani 1121 Extra Long Grain XXXL Basmati Rice (5kg-11Lbs)", file: "maharani-1121-5kg.jpg" },
  { match: /1121 extra long grain xxxl basmati rice$/i, name: "Maharani 1121 Extra Long Grain XXXL Basmati Rice", file: "maharani-1121-30kg.jpg" },
  { match: /1121 golden sella xxxl basmati rice \(5kg/i, name: "Maharani 1121 Golden Sella XXXL Basmati Rice (5kg-11Lbs)", file: "maharani-golden-sella-5kg.jpg" },
  { match: /1121 golden sella xxxl basmati rice$/i, name: "Maharani 1121 Golden Sella XXXL Basmati Rice", file: "maharani-golden-sella-30kg.jpg" },
  { match: /biryani xxxl basmati rice \(5kg/i, name: "Maharani Biryani XXXL Basmati Rice (5kg-11Lbs)", file: "maharani-biryani-5kg.jpg" },
  { match: /biryani xxxl basmati rice$/i, name: "Maharani Biryani XXXL Basmati Rice", file: "maharani-biryani-30kg.jpg" },
  { match: /everyday basmati rice \(5kg/i, name: "Maharani Everyday Basmati Rice (5kg-11Lbs)", file: "maharani-everyday-5kg.jpg" },
  { match: /everyday basmati rice$/i, name: "Maharani Everyday Basmati Rice", file: "maharani-everyday-30kg.jpg" },
  { match: /mini mongra basmati rice \(5kg/i, name: "Maharani Mini Mongra Basmati Rice (5kg-11Lbs)", file: "maharani-mini-mongra-5kg.jpg" },
  { match: /mini mongra basmati rice$/i, name: "Maharani Mini Mongra Basmati Rice", file: "maharani-mini-mongra-30kg.jpg" },
  { match: /premium xxxl basmati rice/i, name: "Maharani Premium XXXL Basmati Rice", file: "maharani-premium-30kg.jpg" },
  { match: /royal basmati rice/i, name: "Maharani Royal Basmati Rice", file: "maharani-royal-basmati-rice.jpg" },
];

function brandedPack(name) {
  const n = String(name || "").trim();
  return BRANDED_PACKS.find((row) => row.match.test(n)) || null;
}
const LOGO = "/suppliers/chaman-lal-setia-logo.png";
const SUPPLIER_DESCRIPTION =
  "Chaman Lal Setia Exports Limited (CLSEL) is a basmati rice manufacturer and exporter established in 1974, with milling and private-label operations for wholesale and export buyers.";

/** Indicative India wholesale / export ranges (₹ / MT) aligned to similar portal rice listings. */
function priceFor(name) {
  const n = name.toLowerCase();
  const is5kg = /5\s*kg|11\s*lbs/.test(n);
  if (is5kg) {
    if (/1121|xxxl|biryani|premium|royal/.test(n)) return { min: 650, max: 1200, unit: "5 kg bag" };
    if (/mongra|everyday/.test(n)) return { min: 450, max: 900, unit: "5 kg bag" };
    return { min: 500, max: 950, unit: "5 kg bag" };
  }
  // Retail-style bagged brand packs without weight → treat as 30 kg wholesale bag
  if (/xxxl basmati rice$|everyday basmati rice$|mini mongra|premium xxxl|biryani xxxl/.test(n) && !/mt|ton/.test(n)) {
    if (/mongra|everyday/.test(n)) return { min: 2200, max: 4500, unit: "30 kg bag" };
    return { min: 2800, max: 5500, unit: "30 kg bag" };
  }
  if (/royal basmati/.test(n)) return { min: 105000, max: 120000, unit: "MT" };
  if (/jeerakasala|jeera/.test(n)) return { min: 95000, max: 115000, unit: "MT" };
  if (/traditional/.test(n)) return { min: 100000, max: 115000, unit: "MT" };
  if (/pusa/.test(n)) {
    if (/golden/.test(n)) return { min: 98000, max: 108000, unit: "MT" };
    return { min: 92000, max: 104000, unit: "MT" };
  }
  if (/1121/.test(n)) {
    if (/golden/.test(n)) return { min: 102900, max: 108400, unit: "MT" };
    return { min: 98000, max: 108000, unit: "MT" };
  }
  if (/1718/.test(n)) {
    if (/golden/.test(n)) return { min: 99750, max: 105250, unit: "MT" };
    return { min: 96000, max: 104000, unit: "MT" };
  }
  if (/1509|1401/.test(n)) {
    if (/golden/.test(n)) return { min: 95550, max: 101050, unit: "MT" };
    return { min: 88000, max: 98000, unit: "MT" };
  }
  if (/sugandha/.test(n)) {
    if (/golden/.test(n)) return { min: 86100, max: 91600, unit: "MT" };
    return { min: 82950, max: 88450, unit: "MT" };
  }
  if (/sharbati/.test(n)) {
    if (/golden/.test(n)) return { min: 76000, max: 84000, unit: "MT" };
    return { min: 73500, max: 79000, unit: "MT" };
  }
  if (/\btaj\b/.test(n)) {
    if (/golden/.test(n)) return { min: 80000, max: 88000, unit: "MT" };
    return { min: 77700, max: 83200, unit: "MT" };
  }
  if (/rh\s*10|rh-10/.test(n)) {
    if (/golden/.test(n)) return { min: 72000, max: 80000, unit: "MT" };
    return { min: 69300, max: 74800, unit: "MT" };
  }
  if (/pr\s*26|pr-26/.test(n)) {
    if (/golden/.test(n)) return { min: 54000, max: 64000, unit: "MT" };
    return { min: 52000, max: 62000, unit: "MT" };
  }
  if (/pr\s*11|pr-11/.test(n)) {
    if (/golden/.test(n)) return { min: 54000, max: 62000, unit: "MT" };
    return { min: 51975, max: 57475, unit: "MT" };
  }
  if (/ir-?64/.test(n)) return { min: 45000, max: 55000, unit: "MT" };
  return { min: 70000, max: 95000, unit: "MT" };
}

function cleanPublicCopy(text) {
  return String(text || "")
    .replace(/\s*Source:\s*(https?:\/\/)?(www\.)?nmfoodimpex\.com\.?/gi, "")
    .replace(/\s*Wholesale\s*\/\s*export enquiry\.?/gi, "")
    .replace(/\bNM\s*FOODIMPEX(?:\s+Pvt\.?\s*Ltd\.?)?\b/gi, "Chaman Lal Setia Exports Limited")
    .replace(/\bNM\s*Foodimpex\b/gi, "Chaman Lal Setia Exports Limited")
    .replace(/\bNM\s*Foods?\b/gi, "Chaman Lal Setia Exports Limited")
    .replace(/[“"']?\s*Awam\s*[”"']?/gi, "Maharani")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function tagsFor(name) {
  const n = name.toLowerCase();
  const tags = ["Chaman Lal Setia", "rice", "export"];
  if (/maharani/.test(n)) tags.push("Maharani");
  if (/basmati/.test(n)) tags.push("basmati");
  if (/non.?basmati|ir-?64|pr\s*11|pr\s*26/.test(n)) tags.push("non-basmati");
  if (/sella|golden|steam|raw|creamy/.test(n)) {
    if (/golden/.test(n)) tags.push("golden sella");
    if (/creamy|white sella/.test(n)) tags.push("white sella");
    if (/steam/.test(n)) tags.push("steam");
    if (/\braw\b/.test(n)) tags.push("raw");
  }
  for (const v of ["1121", "1718", "1509", "1401", "pusa", "sugandha", "sharbati", "taj", "rh-10", "pr-11", "pr-26", "ir-64", "jeerakasala", "traditional", "royal"]) {
    if (n.includes(v.replace("-", " ")) || n.includes(v) || n.includes(v.replace("-", ""))) tags.push(v);
  }
  return [...new Set(tags)];
}

async function main() {
  if (!fs.existsSync(MANIFEST)) throw new Error(`Missing ${MANIFEST}`);
  const picked = JSON.parse(fs.readFileSync(MANIFEST, "utf8"));
  for (const p of picked) {
    const pack = brandedPack(p.name);
    const file = pack?.file || p.file;
    if (!fs.existsSync(path.join(PUBLIC_DIR, file))) {
      throw new Error(`Missing image ${file}`);
    }
  }

  const prisma = new PrismaClient();
  const now = new Date();
  let supplier = await prisma.supplier.findFirst({
    where: {
      OR: [
        { slug: SUPPLIER_SLUG },
        { slug: "nm-foodimpex" },
        { companyName: { equals: SUPPLIER_NAME, mode: "insensitive" } },
        { companyName: { contains: "NM Foodimpex", mode: "insensitive" } },
        { website: { contains: "nmfoodimpex", mode: "insensitive" } },
        { website: { contains: "clsel.in", mode: "insensitive" } },
      ],
    },
  });

  if (!supplier) {
    supplier = await prisma.supplier.create({
      data: {
        companyName: SUPPLIER_NAME,
        legalName: SUPPLIER_NAME,
        slug: SUPPLIER_SLUG,
        description: SUPPLIER_DESCRIPTION,
        location: "Gurgaon, Haryana, India",
        country: "India",
        city: "Gurgaon",
        state: "Haryana",
        website: "https://www.clsel.in/",
        contactPerson: "CLSEL",
        contactEmail: "nmfoods.exports@gmail.com",
        contactPhone: "+91 99960 00027",
        logoUrl: LOGO,
        coverUrl: picked[0]?.image,
        verificationStatus: "verified",
        verificationStep: 5,
        verified: true,
        verifiedAt: now,
        rating: 4.6,
        responseRate: 92,
        responseTime: "< 8h",
        mainProducts: ["Basmati Rice", "Non-Basmati Rice", "Pesticide Free Rice"],
        certifications: ["Catalog"],
        productCount: 0,
      },
    });
    await prisma.shopSubscription.create({
      data: { supplierId: supplier.id, planCode: "free", status: "active", region: "inr" },
    });
  } else {
    await prisma.supplier.update({
      where: { id: supplier.id },
      data: {
        companyName: SUPPLIER_NAME,
        legalName: SUPPLIER_NAME,
        slug: SUPPLIER_SLUG,
        logoUrl: LOGO,
        description: SUPPLIER_DESCRIPTION,
        website: "https://www.clsel.in/",
        contactPerson: "CLSEL",
        contactEmail: "nmfoods.exports@gmail.com",
        contactPhone: "+91 99960 00027",
        location: "Gurgaon, Haryana, India",
        city: "Gurgaon",
        state: "Haryana",
        country: "India",
        businessAddress: "Building No. 472, Udyog Vihar Phase 3, Gurgaon, Haryana 122001",
        mainProducts: ["Basmati Rice", "Non-Basmati Rice", "Pesticide Free Rice"],
        verified: true,
        verificationStatus: "verified",
      },
    });
  }

  const category = await prisma.category.findFirst({ where: { slug: "agriculture" } });
  if (!category) throw new Error("Agriculture category missing");

  let created = 0;
  let updated = 0;
  for (const [index, p] of picked.entries()) {
    const pack = brandedPack(p.name);
    const name = pack?.name || p.name;
    const imageUrl = pack ? `${IMAGE_BASE}/${pack.file}` : `${IMAGE_BASE}/${p.file}`;
    const pricing = priceFor(name);
    const body = cleanPublicCopy(p.description).replace(/([^\.\!\?])$/, "$1.");
    const description = `${body} Indicative wholesale price ₹${pricing.min.toLocaleString("en-IN")}–${pricing.max.toLocaleString("en-IN")} per ${pricing.unit}; confirm current rate on enquiry.`;
    const existing = await prisma.product.findFirst({
      where: {
        supplierId: supplier.id,
        OR: [{ name }, { name: p.name }, { imageUrl }, { imageUrl: p.image }],
      },
    });
    const data = {
      name,
      description,
      supplierId: supplier.id,
      categoryId: category.id,
      minPrice: pricing.min,
      maxPrice: pricing.max,
      unit: pricing.unit,
      minOrder: 1,
      imageUrl,
      images: [imageUrl],
      inStock: true,
      featured: index < 8,
      tags: tagsFor(name),
    };
    if (existing) {
      await prisma.product.update({ where: { id: existing.id }, data });
      updated += 1;
    } else {
      await prisma.product.create({ data });
      created += 1;
    }
  }

  const productCount = await prisma.product.count({ where: { supplierId: supplier.id } });
  await prisma.supplier.update({
    where: { id: supplier.id },
    data: { productCount, logoUrl: LOGO },
  });
  const categoryCount = await prisma.product.count({ where: { categoryId: category.id } });
  await prisma.category.update({
    where: { id: category.id },
    data: { productCount: categoryCount },
  });

  console.log(
    JSON.stringify(
      { ok: true, supplierId: supplier.id, created, updated, productCount, categoryCount },
      null,
      2,
    ),
  );
  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
