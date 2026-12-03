/**
 * Enrich seeded sheet-sellers so they look real:
 * unique logo DPs, varied bios, metrics, products, and mixed reviews.
 *
 *   node --env-file=.env scripts/enrich-sheet-sellers.mjs
 */
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const require = createRequire(path.join(root, "lib/db/package.json"));
const { PrismaClient } = require("@prisma/client");

const SEED_TAG = "[SEED:sheet-pipeline-2026]";

const EMPLOYEE_BUCKETS = [
  "1-10",
  "11-50",
  "51-200",
  "201-500",
  "501-1000",
  "1000+",
];
const RESPONSE_TIMES = ["< 1h", "< 2h", "< 3h", "< 4h", "< 6h", "< 12h", "< 24h", "Same day"];
const CERT_POOLS = [
  ["ISO 9001"],
  ["ISO 9001", "ISO 14001"],
  ["FSSAI", "APEDA"],
  ["BIS", "CE"],
  ["GOTS", "OEKO-TEX"],
  ["CE", "RoHS"],
  ["ISO 13485"],
  ["HACCP", "ISO 22000"],
  ["KYC Verified"],
  ["Export House"],
  [],
];

const PRODUCT_BY_HINT = [
  { re: /textile|fabric|garment|cotton|yarn|apparel|cloth/i, products: ["Cotton Fabric", "Yarn", "Garments"] },
  { re: /food|agro|rice|spice|grain|fmcg|dairy|beverage/i, products: ["Rice", "Spices", "FMCG"] },
  { re: /led|electr|light|cable|wire|pcb/i, products: ["LED Lighting", "Electrical Parts", "Cables"] },
  { re: /pharma|medi|surgical|ppe|glove/i, products: ["Medical Supplies", "PPE", "Consumables"] },
  { re: /furniture|interior|furnish|sofa|wood/i, products: ["Furniture", "Home Furnishings", "Interiors"] },
  { re: /auto|spare|tyre|motor/i, products: ["Auto Parts", "Spare Parts"] },
  { re: /machine|cnc|tool|industrial/i, products: ["Machinery", "Industrial Tools"] },
  { re: /chem|paint|plastic|polymer/i, products: ["Chemicals", "Polymers"] },
  { re: /steel|metal|alloy|hardware/i, products: ["Steel", "Hardware", "Metals"] },
  { re: /cosmetic|beauty|personal/i, products: ["Cosmetics", "Personal Care"] },
];

const DEFAULT_PRODUCTS = [
  ["General Merchandise", "Wholesale Goods"],
  ["Trading Goods", "Import Items"],
  ["Consumer Products", "Bulk Supply"],
  ["Industrial Supplies", "Packaging"],
  ["Raw Materials", "Finished Goods"],
];

const REVIEW_TEMPLATES = [
  { rating: 5, comment: "Smooth communication and on-time dispatch. Will reorder." },
  { rating: 5, comment: "Quality matched the sample. Packaging was solid for export." },
  { rating: 5, comment: "Responded within hours and shared a clear quotation." },
  { rating: 4, comment: "Good pricing for the MOQ. Minor delay on docs, otherwise fine." },
  { rating: 4, comment: "Reliable supplier — product was as described." },
  { rating: 5, comment: "Helped customise packing for our market. Highly recommended." },
  { rating: 3, comment: "Average experience. Quality ok, follow-up could be faster." },
  { rating: 4, comment: "Fair rates and flexible payment terms for first order." },
  { rating: 5, comment: "Professional team. Shared COA and photos without chasing." },
  { rating: 4, comment: "Shipment arrived intact. Would buy again for this SKU." },
  { rating: 5, comment: "Best response time among the three vendors we compared." },
  { rating: 2, comment: "Took long to confirm stock. Product itself was acceptable." },
  { rating: 5, comment: "Exact match to RFQ specs. Smooth first deal." },
  { rating: 4, comment: "Transparent on lead time. No surprises at dispatch." },
  { rating: 5, comment: "Repeat buyer here — consistent quality every container." },
  { rating: 3, comment: "Negotiation took a while, but final offer was decent." },
  { rating: 4, comment: "Shared factory photos and capacity details promptly." },
  { rating: 5, comment: "Clean documentation for customs. Made import easy." },
  { rating: 4, comment: "MOQ was workable for a trial order. Happy overall." },
  { rating: 5, comment: "Supportive on WhatsApp throughout the order cycle." },
];

const REVIEWER_FIRST = [
  "Aisha", "Rahul", "Omar", "Priya", "Daniel", "Fatima", "Arjun", "Sara",
  "James", "Meera", "Hassan", "Nina", "Vikram", "Layla", "Chen", "Sofia",
  "Imran", "Elena", "Karan", "Nora", "Youssef", "Ananya", "Marcus", "Hana",
];
const REVIEWER_LAST = [
  "Khan", "Patel", "Sharma", "Ali", "Singh", "Garcia", "Ahmed", "Chen",
  "Brown", "Nair", "Hassan", "Lee", "Mishra", "Costa", "Miller", "Das",
];

const BIO_TEMPLATES = [
  (c, loc, yrs, products) =>
    `${c} is a B2B supplier based in ${loc} with ${yrs}+ years in wholesale trade. Focus areas: ${products.join(", ")}.`,
  (c, loc, yrs, products) =>
    `Established wholesaler from ${loc}. ${c} supplies ${products.join(" & ")} to importers and retailers, with ${yrs} years of market experience.`,
  (c, loc, yrs, products) =>
    `${c} (${loc}) — bulk ${products[0] || "merchandise"} for domestic and export buyers. Active for ${yrs} years.`,
  (c, loc, yrs, products) =>
    `Family-run trading house in ${loc}. ${c} specialises in ${products.slice(0, 2).join(" and ")}, serving buyers across regions for ${yrs}+ years.`,
  (c, loc, yrs, products) =>
    `Export-ready supplier of ${products.join(", ")}. ${c} operates from ${loc} and has been fulfilling wholesale orders for ${yrs} years.`,
];

const COVER_POOL = [
  "https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?auto=format&fit=crop&w=1200&q=70",
  "https://images.unsplash.com/photo-1553413077-190dd305871c?auto=format&fit=crop&w=1200&q=70",
  "https://images.unsplash.com/photo-1566576721346-d4a3b4eaeb55?auto=format&fit=crop&w=1200&q=70",
  "https://images.unsplash.com/photo-1578574577315-3fceb0c54394?auto=format&fit=crop&w=1200&q=70",
  "https://images.unsplash.com/photo-1494412574643-ff11b0a5c1c3?auto=format&fit=crop&w=1200&q=70",
  "https://images.unsplash.com/photo-1454165804606-c3d57bc86b40?auto=format&fit=crop&w=1200&q=70",
  "https://images.unsplash.com/photo-1504917597107-ca18aa1c3497?auto=format&fit=crop&w=1200&q=70",
  "https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?auto=format&fit=crop&w=1200&q=70",
];

const LOGO_BG = [
  "FF7A00", "0F766E", "1D4ED8", "B45309", "7C3AED", "BE123C",
  "0369A1", "15803D", "C2410C", "4F46E5", "0E7490", "A16207",
];

function hash(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0;
  return h;
}

function pick(arr, h) {
  const i = Math.abs(Number(h) || 0) % arr.length;
  return arr[i] ?? arr[0];
}

function productsFor(company, country) {
  const blob = `${company} ${country}`;
  for (const row of PRODUCT_BY_HINT) {
    if (row.re.test(blob)) return row.products;
  }
  return pick(DEFAULT_PRODUCTS, hash(company));
}

function logoUrl(company, id) {
  const bg = pick(LOGO_BG, hash(company + id));
  const name = encodeURIComponent(company.slice(0, 40));
  // Unique DP per company — initials style, different colours
  return `https://ui-avatars.com/api/?name=${name}&background=${bg}&color=fff&size=256&bold=true&format=png`;
}

function avatarUrl(person, id) {
  const seed = encodeURIComponent(`${person || "seller"}-${id}`);
  return `https://api.dicebear.com/7.x/avataaars/svg?seed=${seed}&size=128`;
}

function reviewerName(h) {
  const first = pick(REVIEWER_FIRST, h);
  const last = pick(REVIEWER_LAST, hash(`last:${h}`));
  return `${first} ${last}`;
}

function daysAgo(n) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d;
}

async function main() {
  const prisma = new PrismaClient();

  const seeded = await prisma.supplier.findMany({
    where: {
      OR: [
        { description: { contains: SEED_TAG } },
        { users: { some: { email: { endsWith: "@sellers.karmbaba.local" } } } },
        { logoUrl: { contains: "ui-avatars.com" } },
      ],
    },
    include: { users: { take: 1, select: { id: true, name: true, avatarUrl: true } } },
    orderBy: { id: "asc" },
  });

  console.log(`Enriching ${seeded.length} seeded suppliers…`);

  // Clear prior reviews on these suppliers (idempotent re-run)
  const ids = seeded.map((s) => s.id);
  if (ids.length) {
    const deleted = await prisma.review.deleteMany({
      where: { supplierId: { in: ids } },
    });
    console.log(`Cleared ${deleted.count} old reviews on seeded shops`);
  }

  let updated = 0;
  let reviewsCreated = 0;

  for (const s of seeded) {
    const h = hash(`${s.id}:${s.companyName}`);
    const yrs = 3 + (h % 28);
    const products = productsFor(s.companyName, s.country || "");
    const bioFn = pick(BIO_TEMPLATES, h);
    const description = bioFn(s.companyName, s.location || s.country || "India", yrs, products);
    const employeeCount = pick(EMPLOYEE_BUCKETS, h >> 2);
    const responseTime = pick(RESPONSE_TIMES, h >> 4);
    const responseRate = 72 + (h % 27); // 72–98
    const certs = pick(CERT_POOLS, h >> 5);
    const logo = logoUrl(s.companyName, s.id);
    const cover = pick(COVER_POOL, h >> 6);

    // 1–5 reviews, varied
    const reviewN = 1 + (h % 5);
    const reviewRows = [];
    let ratingSum = 0;
    for (let i = 0; i < reviewN; i++) {
      const rh = hash(`${s.id}-rev-${i}`);
      const tmpl = pick(REVIEW_TEMPLATES, rh);
      // slight rating jitter
      let rating = tmpl.rating;
      if (rh % 7 === 0 && rating > 2) rating -= 1;
      ratingSum += rating;
      reviewRows.push({
        supplierId: s.id,
        reviewerName: reviewerName(rh),
        rating,
        comment: tmpl.comment,
        createdAt: daysAgo(3 + (rh % 400)),
      });
    }
    const avg = Math.round((ratingSum / reviewN) * 100) / 100;

    await prisma.review.createMany({ data: reviewRows });
    reviewsCreated += reviewRows.length;

    await prisma.supplier.update({
      where: { id: s.id },
      data: {
        description,
        logoUrl: logo,
        coverUrl: cover,
        shareImageUrl: cover,
        yearsInBusiness: yrs,
        employeeCount,
        mainProducts: products,
        certifications: certs,
        responseRate,
        responseTime,
        rating: avg,
        reviewCount: reviewN,
      },
    });

    const user = s.users[0];
    if (user) {
      await prisma.user.update({
        where: { id: user.id },
        data: { avatarUrl: avatarUrl(user.name || s.contactPerson || s.companyName, s.id) },
      });
    }

    updated++;
    if (updated % 50 === 0) console.log(`… ${updated}/${seeded.length}`);
  }

  const sample = await prisma.supplier.findMany({
    where: { id: { in: ids.slice(0, 3) } },
    select: {
      id: true,
      companyName: true,
      logoUrl: true,
      rating: true,
      reviewCount: true,
      description: true,
      mainProducts: true,
      yearsInBusiness: true,
      responseTime: true,
    },
  });

  console.log(
    JSON.stringify(
      { ok: true, updated, reviewsCreated, sample },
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
