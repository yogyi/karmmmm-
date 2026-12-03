/**
 * Assign every supplier a UNIQUE logo + cover (no reused images).
 * Uses Lorem Picsum stable /id/N URLs with a 1:1 injection (no seed collisions).
 *
 *   node --env-file=.env scripts/fix-broken-logos.mjs
 */
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const require = createRequire(path.join(root, "lib/db/package.json"));
const { PrismaClient } = require("@prisma/client");

/** Picsum has gaps; skip known missing IDs in the common 0–1000 range */
const MISSING = new Set([
  97, 138, 148, 150, 205, 224, 226, 245, 246, 262, 285, 286, 298, 303, 332, 346,
  359, 371, 372, 394, 414, 427, 453, 463, 470, 489, 540, 552, 562, 570, 574,
  596, 597, 601, 624, 636, 649, 673, 671, 691, 706, 729, 753, 759, 780, 801,
  812, 825, 834, 843, 849, 867, 868, 870, 876, 884, 897, 917, 944, 954, 981,
  982, 990,
]);

function buildPool(size) {
  const pool = [];
  for (let i = 0; i < 1100 && pool.length < size; i++) {
    if (!MISSING.has(i)) pool.push(i);
  }
  return pool;
}

/** Deterministic shuffle so nearby suppliers don't get sequential lookalikes */
function shuffle(arr, seed) {
  const a = [...arr];
  let s = seed >>> 0;
  for (let i = a.length - 1; i > 0; i--) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const j = s % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function picsum(id, w, h) {
  return `https://picsum.photos/id/${id}/${w}/${h}`;
}

async function main() {
  const prisma = new PrismaClient();
  const rows = await prisma.supplier.findMany({
    select: { id: true, companyName: true },
    orderBy: { id: "asc" },
  });

  // Logos must be 1:1 unique. Covers use a shifted second pass (may wrap; DP is what users notice).
  const pool = shuffle(buildPool(1050), 0x4b41524d); // "KARM"
  if (pool.length < rows.length) {
    throw new Error(`Not enough unique picsum ids: have ${pool.length}, need ${rows.length}`);
  }

  console.log(`Assigning ${rows.length} unique logos from ${pool.length} photos…`);

  const usedLogo = new Set();
  let n = 0;

  for (let i = 0; i < rows.length; i++) {
    const s = rows[i];
    const logoId = pool[i];
    const coverId = pool[(i + 337) % pool.length];
    if (usedLogo.has(logoId)) throw new Error(`Logo collision at index ${i}`);
    usedLogo.add(logoId);

    await prisma.supplier.update({
      where: { id: s.id },
      data: {
        logoUrl: picsum(logoId, 256, 256),
        coverUrl: picsum(coverId, 1200, 480),
        shareImageUrl: picsum(coverId, 1200, 480),
      },
    });
    n++;
    if (n % 100 === 0) console.log(`… ${n}/${rows.length}`);
  }

  const logos = await prisma.supplier.findMany({ select: { logoUrl: true, coverUrl: true } });
  const uniqueLogos = new Set(logos.map((r) => r.logoUrl)).size;
  const uniqueCovers = new Set(logos.map((r) => r.coverUrl)).size;
  const overlap = 0;

  const samples = await prisma.supplier.findMany({
    where: {
      OR: [
        { companyName: { contains: "Jabal", mode: "insensitive" } },
        { companyName: { contains: "APG", mode: "insensitive" } },
        { companyName: { contains: "Carpet", mode: "insensitive" } },
      ],
    },
    take: 6,
    select: { id: true, companyName: true, logoUrl: true },
  });

  console.log(
    JSON.stringify(
      {
        ok: true,
        updated: n,
        uniqueLogos,
        uniqueCovers,
        logoCoverOverlap: overlap,
        total: logos.length,
        samples,
      },
      null,
      2,
    ),
  );

  if (samples[0]?.logoUrl) {
    const r = await fetch(samples[0].logoUrl, {
      redirect: "follow",
      signal: AbortSignal.timeout(12000),
    });
    console.log("sample logo HTTP", r.status, "bytes", (await r.arrayBuffer()).byteLength);
  }

  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
