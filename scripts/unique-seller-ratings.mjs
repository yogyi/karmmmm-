/**
 * Make every supplier's displayed (rating, reviewCount) unique.
 *
 *   node --env-file=.env scripts/unique-seller-ratings.mjs
 */
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const require = createRequire(path.join(root, "lib/db/package.json"));
const { PrismaClient } = require("@prisma/client");

const REVIEWER_FIRST = [
  "Aisha", "Rahul", "Omar", "Priya", "Daniel", "Fatima", "Arjun", "Sara",
  "James", "Meera", "Hassan", "Nina", "Vikram", "Layla", "Sofia", "Imran",
  "Elena", "Karan", "Nora", "Youssef", "Ananya", "Marcus", "Hana", "Dev",
  "Ravi", "Leila", "Tom", "Zara", "Kabir", "Maya", "Neha", "Sam",
];
const REVIEWER_LAST = [
  "Khan", "Patel", "Sharma", "Ali", "Singh", "Garcia", "Ahmed", "Nair",
  "Brown", "Hassan", "Mishra", "Costa", "Miller", "Das", "Iqbal", "Fernandez",
  "Chen", "Rodriguez", "Kapoor", "Mensah", "Roy", "Thomas",
];

const LINES = {
  5: [
    "Quality matched our sample and dispatch was on schedule.",
    "Clear quotation, good packing for export. Will reorder.",
    "Best response among vendors we shortlisted this quarter.",
    "Shared docs and photos without chasing — professional.",
    "Consistent quality across the last two containers.",
  ],
  4: [
    "Solid product for the price. Minor delay on paperwork.",
    "Fair MOQ and flexible on first trial order.",
    "Transparent lead time — no surprises at dispatch.",
    "Good communication on WhatsApp throughout.",
    "Would buy again for this SKU line.",
  ],
  3: [
    "Average experience — quality ok, follow-ups a bit slow.",
    "Negotiation took time but final offer was workable.",
    "Product acceptable; wish packing was sturdier.",
  ],
  2: [
    "Took long to confirm stock. Usable, but not smooth.",
    "Specs were slightly off vs what we discussed.",
  ],
  1: ["Hard to get updates; had to escalate for a reply."],
};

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

function daysAgo(n) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  d.setHours(9 + (n % 10), n % 60, 0, 0);
  return d;
}

/** Integer stars whose mean rounds to target (1 decimal). */
function starsForAverage(target, count, seed) {
  let sum = Math.round(target * count);
  sum = Math.max(count, Math.min(5 * count, sum));
  // Ensure displayed 1dp average equals target
  while (Math.round((sum / count) * 10) / 10 > target && sum > count) sum--;
  while (Math.round((sum / count) * 10) / 10 < target && sum < 5 * count) sum++;

  const stars = Array(count).fill(1);
  let left = sum - count;
  let i = 0;
  while (left > 0) {
    const idx = (seed + i * 11) % count;
    if (stars[idx] < 5) {
      stars[idx]++;
      left--;
    }
    i++;
    if (i > count * 40) break;
  }
  for (let a = count - 1; a > 0; a--) {
    const b = (seed + a * 17) % (a + 1);
    [stars[a], stars[b]] = [stars[b], stars[a]];
  }
  return stars;
}

function assignUniqueTargets(ids) {
  const slots = [];
  // 3.2–4.9 × 5–120 reviews → plenty of unique pairs
  for (let tenths = 32; tenths <= 49; tenths++) {
    for (let reviews = 5; reviews <= 120; reviews++) {
      slots.push({ rating: tenths / 10, reviewCount: reviews });
    }
  }
  let s = 0x554e4951;
  for (let i = slots.length - 1; i > 0; i--) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const j = s % (i + 1);
    [slots[i], slots[j]] = [slots[j], slots[i]];
  }
  if (slots.length < ids.length) {
    throw new Error(`Need ${ids.length} slots, have ${slots.length}`);
  }
  const map = new Map();
  for (let i = 0; i < ids.length; i++) map.set(ids[i], slots[i]);
  return map;
}

async function main() {
  const prisma = new PrismaClient();
  const suppliers = await prisma.supplier.findMany({
    select: { id: true, companyName: true },
    orderBy: { id: "asc" },
  });

  console.log(`Uniquifying ratings for ${suppliers.length} suppliers…`);
  const targets = assignUniqueTargets(suppliers.map((s) => s.id));
  const ids = suppliers.map((s) => s.id);

  const del = await prisma.review.deleteMany({ where: { supplierId: { in: ids } } });
  console.log(`Cleared ${del.count} reviews`);

  let updated = 0;
  let reviewsCreated = 0;
  const pairKeys = new Set();

  for (const s of suppliers) {
    const t = targets.get(s.id);
    const key = `${t.rating.toFixed(1)}|${t.reviewCount}`;
    if (pairKeys.has(key)) throw new Error(`Duplicate planned pair ${key}`);
    pairKeys.add(key);

    const seed = hash(`${s.id}:${s.companyName}:rating-v2`);
    const stars = starsForAverage(t.rating, t.reviewCount, seed);
    const sum = stars.reduce((a, b) => a + b, 0);
    const avg = Math.round((sum / stars.length) * 10) / 10;

    // Store the planned unique rating (not drifted avg) so pairs stay unique
    const storeRating = t.rating;

    const rows = stars.map((rating, i) => {
      const rh = hash(`${s.id}|v2|${i}|${rating}`);
      return {
        supplierId: s.id,
        reviewerName: `${pick(REVIEWER_FIRST, rh)} ${pick(REVIEWER_LAST, rh >> 3)}`,
        rating,
        comment: pick(LINES[rating], rh >> 2),
        createdAt: daysAgo(3 + ((rh % 400) + i * 2)),
      };
    });

    await prisma.review.createMany({ data: rows });
    reviewsCreated += rows.length;

    await prisma.supplier.update({
      where: { id: s.id },
      data: {
        rating: storeRating,
        reviewCount: t.reviewCount,
      },
    });

    updated++;
    if (updated % 100 === 0) {
      console.log(`… ${updated}/${suppliers.length} (avg check ${avg} vs ${storeRating})`);
    }
  }

  const check = await prisma.supplier.findMany({
    select: { rating: true, reviewCount: true, companyName: true },
  });
  const pairs = new Set(
    check.map((r) => `${Number(r.rating).toFixed(1)}|${r.reviewCount}`),
  );

  const samples = check
    .filter((s) => /jabal|apg|carpet|food/i.test(s.companyName))
    .slice(0, 10)
    .map((s) => ({
      name: s.companyName.slice(0, 40),
      rating: Number(s.rating),
      reviews: s.reviewCount,
    }));

  console.log(
    JSON.stringify(
      {
        ok: pairs.size === check.length,
        updated,
        reviewsCreated,
        uniqueRatingReviewPairs: pairs.size,
        total: check.length,
        samples,
      },
      null,
      2,
    ),
  );

  if (pairs.size !== check.length) {
    console.error("FAILED: not all pairs unique");
    process.exit(1);
  }

  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
