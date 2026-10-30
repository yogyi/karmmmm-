/**
 * Local-only seed: import companies from the Karm pipeline Google Sheet CSV
 * as marketplace sellers (mix of pending + verified).
 *
 * Usage (from repo root):
 *   set -a; . ./.env; set +a
 *   node --env-file=.env scripts/seed-sheet-sellers.mjs [/path/to.csv]
 *
 * Does NOT push to git. Tag in description: [SEED:sheet-pipeline-2026]
 */
import { createReadStream } from "node:fs";
import { createInterface } from "node:readline";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const require = createRequire(path.join(root, "lib/db/package.json"));
const { PrismaClient } = require("@prisma/client");

const SEED_TAG = "[SEED:sheet-pipeline-2026]";
const TARGET = Number(process.env.SEED_SELLER_COUNT || 600);
const VERIFIED_RATIO = 0.4; // ~240 of 600
const csvPath = process.argv[2] || "/tmp/sheet1.csv";

const FREE_MAIL = /@(gmail|yahoo|hotmail|outlook|live|icloud|gmaill)\./i;

function slugify(name) {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 48) || "shop"
  );
}

function parseCsvLine(line) {
  const out = [];
  let cur = "";
  let inQ = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQ) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i++;
        } else inQ = false;
      } else cur += ch;
    } else if (ch === '"') inQ = true;
    else if (ch === ",") {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  out.push(cur);
  return out;
}

async function readSheet(file) {
  const rl = createInterface({ input: createReadStream(file, { encoding: "utf8" }), crlfDelay: Infinity });
  const rows = [];
  for await (const line of rl) rows.push(parseCsvLine(line));
  let headerIdx = -1;
  for (let i = 0; i < rows.length; i++) {
    if ((rows[i][0] || "").trim() === "Ref") {
      headerIdx = i;
      break;
    }
  }
  if (headerIdx < 0) throw new Error("Header row (Ref) not found in CSV");
  const header = rows[headerIdx].map((h) => h.trim());
  const idx = Object.fromEntries(header.map((h, i) => [h, i]));
  const get = (r, name) => {
    const i = idx[name];
    return i == null || i >= r.length ? "" : String(r[i] || "").trim();
  };

  /** @type {Map<string, object>} */
  const byCompany = new Map();
  for (const r of rows.slice(headerIdx + 1)) {
    const company = get(r, "Company / Client");
    if (!company || company.length < 2) continue;
    const key = company.toLowerCase().replace(/\s+/g, " ");
    if (byCompany.has(key)) continue;
    const programme = get(r, "Programme");
    const country = get(r, "Country") || "India";
    const location = get(r, "Location as recorded") || country;
    const contact = get(r, "Contact Person") || company;
    const email = get(r, "Email").toLowerCase();
    const phone = get(r, "Phone");
    const stage = get(r, "Pipeline Stage");
    const temp = get(r, "Lead Temperature");
    const ref = get(r, "Ref") || `R${byCompany.size + 1}`;
    const website = get(r, "Website");

    let score = 0;
    if (/india domestic/i.test(programme)) score += 50;
    if (/uae interiors/i.test(programme)) score += 35;
    if (/uae foodstuff/i.test(programme)) score += 25;
    if (/india/i.test(country)) score += 20;
    if (/uae|united arab/i.test(country)) score += 10;
    if (email && !FREE_MAIL.test(email)) score += 15;
    if (/quotation|final|won|deal|process/i.test(stage)) score += 12;
    if (/hot/i.test(temp)) score += 10;
    if (/warm/i.test(temp)) score += 5;
    if (website) score += 5;
    if (phone) score += 2;

    byCompany.set(key, {
      ref,
      company,
      contact,
      country,
      location: location.slice(0, 120),
      email,
      phone,
      programme,
      stage,
      score,
    });
  }
  return [...byCompany.values()].sort((a, b) => b.score - a.score || a.company.localeCompare(b.company));
}

function seedEmail(row, n) {
  if (row.email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.email) && !FREE_MAIL.test(row.email)) {
    return row.email;
  }
  const local = `seed.${slugify(row.ref || String(n)).replace(/-/g, "") || n}`;
  return `${local}@sellers.karmbaba.local`;
}

async function main() {
  const prisma = new PrismaClient();
  console.log(`Reading ${csvPath} …`);
  const all = await readSheet(csvPath);
  console.log(`Unique companies: ${all.length}; targeting ${TARGET}`);

  const picked = all.slice(0, Math.min(TARGET, all.length));
  const verifiedCount = Math.round(picked.length * VERIFIED_RATIO);

  // Prefer highest-score rows for verified badge
  const verifiedKeys = new Set(picked.slice(0, verifiedCount).map((r) => r.ref));

  const existingEmails = new Set(
    (
      await prisma.user.findMany({ select: { email: true } })
    ).map((u) => u.email.toLowerCase()),
  );
  const existingCompanies = new Set(
    (
      await prisma.supplier.findMany({
        where: { description: { contains: SEED_TAG } },
        select: { companyName: true },
      })
    ).map((s) => s.companyName.toLowerCase()),
  );

  let created = 0;
  let verifiedCreated = 0;
  let skipped = 0;
  const usedSlugs = new Set(
    (await prisma.supplier.findMany({ where: { slug: { not: null } }, select: { slug: true } })).map(
      (s) => s.slug,
    ),
  );

  for (let i = 0; i < picked.length; i++) {
    const row = picked[i];
    if (existingCompanies.has(row.company.toLowerCase())) {
      skipped++;
      continue;
    }

    let email = seedEmail(row, i + 1);
    if (existingEmails.has(email)) {
      email = `seed.${slugify(row.ref)}-${i}@sellers.karmbaba.local`;
    }
    if (existingEmails.has(email)) {
      skipped++;
      continue;
    }

    const wantVerified = verifiedKeys.has(row.ref);
    const baseSlug = slugify(row.company);
    let slug = baseSlug;
    let n = 2;
    while (usedSlugs.has(slug)) {
      slug = `${baseSlug}-${n++}`;
    }
    usedSlugs.add(slug);

    const now = new Date();
    const desc = `${SEED_TAG} Imported from pipeline ${row.ref} (${row.programme || "n/a"}). Contact: ${row.contact}.`;

    try {
      const supplier = await prisma.supplier.create({
        data: {
          companyName: row.company.slice(0, 200),
          description: desc.slice(0, 2000),
          location: row.location || row.country || "India",
          country: row.country || "India",
          contactPerson: row.contact.slice(0, 120) || null,
          contactPhone: row.phone?.slice(0, 40) || null,
          contactEmail: row.email?.slice(0, 120) || null,
          website: null,
          slug,
          verificationStatus: wantVerified ? "verified" : "pending",
          verificationStep: wantVerified ? 5 : 2,
          verified: wantVerified,
          gstVerified: wantVerified,
          verifiedAt: wantVerified ? now : null,
          gstCertificateOcrVerifiedAt: wantVerified ? now : null,
          rating: wantVerified ? 4.5 : 4.0,
          responseRate: wantVerified ? 95 : 80,
          responseTime: wantVerified ? "< 4h" : "< 24h",
          mainProducts: [],
          certifications: wantVerified ? ["KYC Verified"] : [],
        },
      });

      await prisma.shopSubscription.create({
        data: {
          supplierId: supplier.id,
          planCode: "free",
          status: "active",
          region: /india/i.test(row.country || "") ? "inr" : "usd",
        },
      });

      await prisma.user.create({
        data: {
          name: row.contact.slice(0, 120) || row.company.slice(0, 120),
          email,
          password: null,
          role: "seller",
          company: row.company.slice(0, 160),
          supplierId: supplier.id,
          onboardingCompleted: true,
          sellerEnabled: true,
          buyerEnabled: false,
        },
      });

      existingEmails.add(email);
      existingCompanies.add(row.company.toLowerCase());
      created++;
      if (wantVerified) verifiedCreated++;
      if (created % 50 === 0) console.log(`… ${created} sellers created`);
    } catch (e) {
      console.warn(`Skip ${row.ref} ${row.company}:`, e.message || e);
      skipped++;
    }
  }

  const totals = {
    suppliers: await prisma.supplier.count(),
    verifiedBadge: await prisma.supplier.count({
      where: { gstCertificateOcrVerifiedAt: { not: null } },
    }),
    seeded: await prisma.supplier.count({
      where: { description: { contains: SEED_TAG } },
    }),
  };

  console.log(
    JSON.stringify(
      {
        ok: true,
        created,
        verifiedCreated,
        pendingCreated: created - verifiedCreated,
        skipped,
        totals,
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
