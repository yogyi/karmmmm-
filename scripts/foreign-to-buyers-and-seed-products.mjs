/**
 * 1) Non-India suppliers → convert linked users to buyers & remove seller profiles
 * 2) India sellers → ensure each has 2–3 realistic products
 *
 *   node --env-file=.env scripts/foreign-to-buyers-and-seed-products.mjs
 */
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const require = createRequire(path.join(root, "lib/db/package.json"));
const { PrismaClient } = require("@prisma/client");

function isIndiaSupplier(s) {
  const blob = `${s.country || ""} ${s.location || ""} ${s.city || ""} ${s.state || ""}`;
  return /\bindia\b|gujarat|maharashtra|surat|delhi|mumbai|punjab|tamil|kerala|rajasthan|bangalore|bengaluru|hyderabad|chennai|kolkata|uttar\s*pradesh|karnataka|andhra|telangana|odisha|bihar|haryana|madhya\s*pradesh|west\s*bengal|assam|goa|jharkhand|chhattisgarh|himachal|uttarakhand|jammu|ladakh|puducherry|rajpura|noida|pune|ahmedabad|vadodara|ludhiana|coimbatore|indore|jaipur|lucknow|nagpur|nashik|thane|ghaziabad|faridabad|meerut|kanpur|patna|ranchi|bhopal|visakhapatnam|vijayawada|mysore|mysuru|chandigarh|amritsar|jalandhar|kochi|trivandrum|thiruvananthapuram|madurai|trichy|salem|hubli|belgaum|gurgaon|gurugram|noida|greater\s*noida/i.test(
    blob,
  );
}

function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function pick(arr, h) {
  return arr[Math.abs(h) % arr.length];
}

/** Industry catalog → categoryId + realistic product templates (INR wholesale) */
const CATALOGS = {
  food: {
    categorySlug: "agriculture",
    items: [
      { name: "Sona Masoori Rice — 25kg bags", unit: "bag", min: 1200, max: 1450, moq: 50, tags: ["rice", "grain"] },
      { name: "Whole Turmeric Finger (export grade)", unit: "kg", min: 95, max: 140, moq: 100, tags: ["spices", "turmeric"] },
      { name: "Cold-pressed Groundnut Oil — 15L tin", unit: "tin", min: 1800, max: 2200, moq: 20, tags: ["oil", "FMCG"] },
      { name: "Toor Dal — machine cleaned", unit: "kg", min: 85, max: 110, moq: 200, tags: ["pulses"] },
    ],
  },
  textile: {
    categorySlug: "textiles",
    items: [
      { name: "100% Cotton Grey Fabric — 58\"", unit: "metre", min: 45, max: 75, moq: 500, tags: ["cotton", "fabric"] },
      { name: "Polyester Viscose Suiting", unit: "metre", min: 80, max: 130, moq: 300, tags: ["suiting"] },
      { name: "Knitted Jersey Roll — 180 GSM", unit: "kg", min: 220, max: 280, moq: 50, tags: ["knit", "apparel"] },
      { name: "Home Textile Bed Sheet Sets (bulk)", unit: "set", min: 350, max: 520, moq: 100, tags: ["home textile"] },
    ],
  },
  flooring: {
    categorySlug: "home-living",
    items: [
      { name: "Hand-tufted Wool Carpet 5x8 ft", unit: "piece", min: 4500, max: 7800, moq: 5, tags: ["carpet", "wool"] },
      { name: "PVC Vinyl Flooring Roll — 2mm", unit: "sqm", min: 280, max: 420, moq: 100, tags: ["vinyl", "flooring"] },
      { name: "Machine-made Area Rug — assorted", unit: "piece", min: 900, max: 1600, moq: 20, tags: ["rug"] },
    ],
  },
  furniture: {
    categorySlug: "home-living",
    items: [
      { name: "Solid Wood Office Desk — 1200mm", unit: "piece", min: 6500, max: 9800, moq: 5, tags: ["furniture", "office"] },
      { name: "Fabric Sofa 3-seater (FOB)", unit: "piece", min: 12000, max: 18500, moq: 2, tags: ["sofa"] },
      { name: "Plywood Wardrobe Knock-down Kit", unit: "set", min: 8500, max: 12500, moq: 4, tags: ["wardrobe"] },
    ],
  },
  electronics: {
    categorySlug: "electronics",
    items: [
      { name: "LED Panel Light 2x2 — 36W", unit: "piece", min: 420, max: 580, moq: 50, tags: ["LED", "lighting"] },
      { name: "Copper Flexible Cable 1.5 sq.mm", unit: "coil", min: 1800, max: 2400, moq: 10, tags: ["cable"] },
      { name: "SMP Driver 12V 5A", unit: "piece", min: 180, max: 260, moq: 100, tags: ["driver", "LED"] },
    ],
  },
  medical: {
    categorySlug: "healthcare",
    items: [
      { name: "Nitrile Examination Gloves — box of 100", unit: "box", min: 280, max: 380, moq: 50, tags: ["PPE", "gloves"] },
      { name: "Disposable Surgical Masks — 50 pcs", unit: "box", min: 60, max: 95, moq: 100, tags: ["mask"] },
      { name: "Sterile Gauze Pads 10x10 cm", unit: "pack", min: 45, max: 70, moq: 200, tags: ["consumable"] },
    ],
  },
  auto: {
    categorySlug: "automotive",
    items: [
      { name: "Brake Pad Set — passenger car", unit: "set", min: 450, max: 780, moq: 20, tags: ["brake", "spare"] },
      { name: "Engine Oil Filter — multi-fit", unit: "piece", min: 85, max: 140, moq: 50, tags: ["filter"] },
      { name: "12V Automotive Battery 35Ah", unit: "piece", min: 3200, max: 4100, moq: 10, tags: ["battery"] },
    ],
  },
  steel: {
    categorySlug: "machinery",
    items: [
      { name: "MS Angle 40x40x5 mm", unit: "ton", min: 52000, max: 58000, moq: 1, tags: ["steel", "angle"] },
      { name: "Hex Bolts M10 Grade 8.8 (box)", unit: "box", min: 650, max: 900, moq: 20, tags: ["fastener"] },
      { name: "CR Sheet Coil — 0.8mm", unit: "ton", min: 62000, max: 69000, moq: 1, tags: ["sheet"] },
    ],
  },
  chemical: {
    categorySlug: "machinery",
    items: [
      { name: "Industrial Thinner — 20L", unit: "can", min: 1400, max: 1900, moq: 10, tags: ["solvent"] },
      { name: "Emulsion Paint Interior — 20L", unit: "bucket", min: 2200, max: 3100, moq: 8, tags: ["paint"] },
      { name: "HDPE Granules Natural", unit: "kg", min: 95, max: 125, moq: 500, tags: ["polymer"] },
    ],
  },
  restaurant: {
    categorySlug: "home-living",
    items: [
      { name: "SS Gas Range 4-burner", unit: "piece", min: 18500, max: 24500, moq: 1, tags: ["kitchen", "HORECA"] },
      { name: "Commercial Mixer Grinder 5L", unit: "piece", min: 6500, max: 8900, moq: 2, tags: ["equipment"] },
      { name: "Disposable Food Containers — 500 pcs", unit: "carton", min: 1100, max: 1550, moq: 5, tags: ["packaging"] },
    ],
  },
  trading: {
    categorySlug: "machinery",
    items: [
      { name: "Corrugated Carton Boxes — 5-ply", unit: "piece", min: 18, max: 35, moq: 500, tags: ["packaging"] },
      { name: "Industrial Stretch Wrap Film", unit: "roll", min: 420, max: 580, moq: 40, tags: ["packaging"] },
      { name: "Assorted Hardware Kit (wholesale)", unit: "kit", min: 350, max: 520, moq: 50, tags: ["hardware"] },
    ],
  },
};

const NAME_RULES = [
  { re: /restaurant|cafe|hotel|hospitality|horeca|cater|grill/i, id: "restaurant" },
  { re: /carpet|floor(?:ing)?|rug|vinyl|laminate/i, id: "flooring" },
  { re: /furniture|furnish|sofa|interior/i, id: "furniture" },
  { re: /textile|fabric|garment|cotton|yarn|apparel|cloth|linen|silk|fashion|weaver/i, id: "textile" },
  { re: /led|electr|light(?:ing)?|cable|wire|pcb|electronic|solar|battery|tech\b|digital/i, id: "electronics" },
  { re: /pharma|medic(?:al|ine)?|surgical|ppe|glove|health|hospital|clinic|dental/i, id: "medical" },
  { re: /auto|spare|tyre|tire|motor|vehicle|garage|bike/i, id: "auto" },
  { re: /steel|metal|alloy|hardware|iron|pipe|aluminium|aluminum|cnc|machin|fabricat/i, id: "steel" },
  { re: /chem(?:ical)?|paint|plastic|polymer|solvent|resin/i, id: "chemical" },
  { re: /food|rice|spice|grain|agro|dairy|fmcg|grocery|beverage|oil|pulse|atta|flour|meat|seafood|fruit|vegetable|chutney|sugar|tea|coffee|snack|bakery|wheat|kitchen/i, id: "food" },
  { re: /import|export|commerce|merchant|distrib|wholesale|shipping|logistics|cargo|\btrad(?:e|ing|er)?\b/i, id: "trading" },
];

function industryId(name, products) {
  const blob = `${name} ${(products || []).join(" ")}`;
  for (const rule of NAME_RULES) {
    if (rule.re.test(blob)) return rule.id;
  }
  return "trading";
}

/** Unique-ish product image via picsum id derived from supplier+index */
function productImage(supplierId, idx) {
  const id = 20 + ((supplierId * 13 + idx * 47) % 900);
  return `https://picsum.photos/id/${id}/640/480`;
}

async function main() {
  const prisma = new PrismaClient();
  const categories = await prisma.category.findMany({ select: { id: true, slug: true } });
  const catBySlug = Object.fromEntries(categories.map((c) => [c.slug, c.id]));
  // fallback category
  const fallbackCatId = catBySlug["machinery"] || categories[0]?.id;
  if (!fallbackCatId) throw new Error("No categories in DB");

  const suppliers = await prisma.supplier.findMany({
    include: {
      users: { select: { id: true, email: true, role: true } },
      products: { select: { id: true } },
    },
    orderBy: { id: "asc" },
  });

  const foreign = suppliers.filter((s) => !isIndiaSupplier(s));
  const india = suppliers.filter((s) => isIndiaSupplier(s));

  console.log(`Suppliers: ${suppliers.length} total · India ${india.length} · Foreign ${foreign.length}`);

  // ─── 1) Foreign → buyers ─────────────────────────────────────────────
  let convertedUsers = 0;
  let deletedSuppliers = 0;
  const foreignIds = foreign.map((s) => s.id);

  if (foreignIds.length) {
    // Unlink + convert users first
    for (const s of foreign) {
      for (const u of s.users) {
        await prisma.user.update({
          where: { id: u.id },
          data: {
            role: "buyer",
            buyerEnabled: true,
            sellerEnabled: false,
            supplierId: null,
            buyerCountry: s.country || s.location || null,
            onboardingCompleted: true,
          },
        });
        convertedUsers++;
      }
    }

    // Clear dependents that block delete
    const delReviews = await prisma.review.deleteMany({ where: { supplierId: { in: foreignIds } } });
    console.log(`Cleared ${delReviews.count} foreign supplier reviews`);

    // Shop subscriptions
    try {
      const delSubs = await prisma.shopSubscription.deleteMany({
        where: { supplierId: { in: foreignIds } },
      });
      console.log(`Cleared ${delSubs.count} shop subscriptions`);
    } catch (e) {
      console.warn("shopSubscription delete:", e.message);
    }

    // Products (if any)
    const delProducts = await prisma.product.deleteMany({ where: { supplierId: { in: foreignIds } } });
    console.log(`Cleared ${delProducts.count} foreign products`);

    // Null RFQs pointing at these suppliers (onDelete SetNull should handle, but be safe)
    await prisma.rfq.updateMany({
      where: { supplierId: { in: foreignIds } },
      data: { supplierId: null },
    });

    // Leads
    try {
      await prisma.lead.updateMany({
        where: { supplierId: { in: foreignIds } },
        data: { supplierId: null },
      });
    } catch {
      /* optional model */
    }

    // Delete suppliers in batches
    for (let i = 0; i < foreignIds.length; i += 50) {
      const batch = foreignIds.slice(i, i + 50);
      const r = await prisma.supplier.deleteMany({ where: { id: { in: batch } } });
      deletedSuppliers += r.count;
      if ((i / 50) % 2 === 0) console.log(`… deleted suppliers ${deletedSuppliers}/${foreignIds.length}`);
    }
  }

  // ─── 2) India sellers: 2–3 realistic products each ───────────────────
  let productsCreated = 0;
  let sellersUpdated = 0;

  for (const s of india) {
    const existing = s.products.length;
    const want = 2 + (hash(`${s.id}:${s.companyName}`) % 2); // 2 or 3
    if (existing >= want) {
      // keep productCount in sync
      if (s.productCount !== existing) {
        await prisma.supplier.update({
          where: { id: s.id },
          data: { productCount: existing },
        });
      }
      continue;
    }

    const need = want - existing;
    const ind = industryId(s.companyName, s.mainProducts);
    const catalog = CATALOGS[ind] || CATALOGS.trading;
    const categoryId = catBySlug[catalog.categorySlug] || fallbackCatId;
    const h = hash(`prod:${s.id}:${s.companyName}`);

    const rows = [];
    for (let i = 0; i < need; i++) {
      const item = catalog.items[(h + i) % catalog.items.length];
      const jitter = ((h >> (i + 2)) % 7) - 3; // -3..+3
      const minPrice = Math.max(1, item.min + jitter * Math.round(item.min * 0.02));
      const maxPrice = Math.max(minPrice + 1, item.max + jitter * Math.round(item.max * 0.02));
      rows.push({
        name: item.name,
        description: `${item.name} supplied wholesale by ${s.companyName}${s.location ? ` (${s.location})` : ""}. Ready stock for bulk orders.`,
        supplierId: s.id,
        categoryId,
        minPrice,
        maxPrice,
        unit: item.unit,
        minOrder: item.moq,
        imageUrl: productImage(s.id, existing + i),
        images: [productImage(s.id, existing + i)],
        inStock: true,
        featured: i === 0,
        rating: null,
        reviewCount: 0,
        tags: item.tags,
      });
    }

    await prisma.product.createMany({ data: rows });
    productsCreated += rows.length;

    const total = existing + rows.length;
    const mainProducts = [...new Set([...(s.mainProducts || []), ...rows.map((r) => r.tags[0]).filter(Boolean)])].slice(0, 4);

    await prisma.supplier.update({
      where: { id: s.id },
      data: {
        productCount: total,
        mainProducts: mainProducts.length ? mainProducts : s.mainProducts,
        // Ensure they remain visible as sellers
        verified: true,
        verificationStatus: "verified",
        verifiedAt: s.verifiedAt || new Date(),
      },
    });

    // Keep linked users as sellers
    for (const u of s.users) {
      await prisma.user.update({
        where: { id: u.id },
        data: {
          role: "seller",
          sellerEnabled: true,
        },
      });
    }

    sellersUpdated++;
    if (sellersUpdated % 20 === 0) console.log(`… products for ${sellersUpdated} India sellers`);
  }

  // Verify
  const leftForeign = await prisma.supplier.count({
    where: {
      NOT: {
        OR: [
          { country: { contains: "India", mode: "insensitive" } },
          { location: { contains: "India", mode: "insensitive" } },
        ],
      },
    },
  });
  // More accurate recount
  const remaining = await prisma.supplier.findMany({
    select: { id: true, companyName: true, country: true, location: true, productCount: true, _count: { select: { products: true } } },
  });
  const stillForeign = remaining.filter((s) => !isIndiaSupplier(s));
  const indiaLeft = remaining.filter((s) => isIndiaSupplier(s));
  const withProducts = indiaLeft.filter((s) => s._count.products >= 2);

  console.log(
    JSON.stringify(
      {
        ok: true,
        convertedUsers,
        deletedSuppliers,
        productsCreated,
        sellersUpdated,
        remainingSuppliers: remaining.length,
        stillForeign: stillForeign.length,
        indiaSellers: indiaLeft.length,
        indiaWith2PlusProducts: withProducts.length,
        samples: indiaLeft.slice(0, 5).map((s) => ({
          name: s.companyName,
          country: s.country,
          products: s._count.products,
        })),
        foreignLeftSamples: stillForeign.slice(0, 5).map((s) => ({
          name: s.companyName,
          country: s.country,
          location: s.location,
        })),
      },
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
