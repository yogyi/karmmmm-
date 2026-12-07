/**
 * Import Rivca/Karm Baba rice products from sheet + PDF photos
 * under supplier KARM BABA VENTURES PRIVATE LIMITED.
 *
 *   node --env-file=.env scripts/import-karmbaba-rice-products.mjs
 */
import { createRequire } from "node:module";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const require = createRequire(path.join(root, "lib/db/package.json"));
const { PrismaClient } = require("@prisma/client");

const PUBLIC_DIR = path.join(
  root,
  "artifacts/karm-baba/public/products/karm-baba-rice",
);

/** Verified by reading handwritten labels on PDF photos */
const IMAGE_MAP = {
  // White Sella PDF pages → product key
  "White Sella|1121 White Sella": ["white", 1],
  "White Sella|PR-11 White Sella": ["white", 2],
  "White Sella|RH-10 White Sella": ["white", 3],
  "White Sella|Sharbati White Sella": ["white", 4],
  "White Sella|Taj White Sella": ["white", 5],
  "White Sella|Sugandha White Sella": ["white", 6],
  "White Sella|1509 White Sella": ["white", 7],
  "White Sella|1718 White Sella": ["white", 8],
  "White Sella|IR-64 Parboiled 5% Broken": ["white", 9],
  // Golden
  "Golden Sella|PR-11 Golden": ["golden", 1],
  "Golden Sella|RH-10 Golden": ["golden", 2],
  "Golden Sella|Taj Golden": ["golden", 3],
  "Golden Sella|Sugandha Golden Sella": ["golden", 4],
  "Golden Sella|1509 Golden Sella": ["golden", 5],
  "Golden Sella|1718 Golden Sella": ["golden", 6],
  "Golden Sella|1121 Golden Sella": ["golden", 7],
  // Steam (Sharbati steam exists in PDF but not on sheet — unused)
  "Steam Rice|1401 Steam": ["steam", 2],
  "Steam Rice|PR-11 Steam": ["steam", 3],
  "Steam Rice|Sugandha Steam": ["steam", 4],
  "Steam Rice|1509 Steam": ["steam", 5],
  "Steam Rice|1718 Steam": ["steam", 6],
  "Steam Rice|1121 Steam": ["steam", 7],
  // IR-64 Raw: no labeled steam photo; reuse IR-64 grain sample from white PDF
  "Steam Rice|IR-64 Raw 5% Broken": ["white", 9],
};

const PDF_DIRS = {
  white: "/tmp/kb-rivca-pdf-imgs/white_Karm_baba",
  golden: "/tmp/kb-rivca-pdf-imgs/Golden_karm_baba",
  steam: "/tmp/kb-rivca-pdf-imgs/Steam_karm_baba",
};

const FOB_USD = {
  "1121 White Sella": 990,
  "1718 White Sella": 945,
  "1509 White Sella": 935,
  "Sugandha White Sella": 795,
  "Sharbati White Sella": 700,
  "PR-11 White Sella": 575,
  "Taj White Sella": 765,
  "RH-10 White Sella": 660,
  "IR-64 Parboiled 5% Broken": 420,
  "1121 Golden Sella": 1050,
  "1718 Golden Sella": 995,
  "1509 Golden Sella": 985,
  "Sugandha Golden Sella": 845,
  "PR-11 Golden": 590,
  "Taj Golden": 800,
  "RH-10 Golden": 695,
  "1121 Steam": 985,
  "1718 Steam": 950,
  "1509 Steam": 935,
  "1401 Steam": 975,
  "Sugandha Steam": 815,
  "PR-11 Steam": 575,
  "IR-64 Raw 5% Broken": 420,
};

const USD_INR = 83;

function slugify(s) {
  return String(s)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
}

function bestPdfImage(kind, page) {
  const dir = PDF_DIRS[kind];
  const files = fs
    .readdirSync(dir)
    .filter((f) => f.startsWith(`p${String(page).padStart(2, "0")}_i`));
  if (!files.length) {
    const fallback = path.join(dir, "_pages", `page_${String(page).padStart(2, "0")}.jpg`);
    return fs.existsSync(fallback) ? fallback : null;
  }
  files.sort(
    (a, b) =>
      fs.statSync(path.join(dir, b)).size - fs.statSync(path.join(dir, a)).size,
  );
  return path.join(dir, files[0]);
}

function resizeToPublic(src, dest) {
  // Use python Pillow for consistent JPEG output
  execFileSync(
    "python3",
    [
      "-c",
      `
from PIL import Image
im=Image.open(${JSON.stringify(src)}).convert('RGB')
im.thumbnail((1200,1200))
im.save(${JSON.stringify(dest)}, 'JPEG', quality=86, optimize=True)
print('ok', ${JSON.stringify(dest)})
`,
    ],
    { stdio: ["ignore", "pipe", "inherit"] },
  );
}

function parseSheetProducts(csvPath) {
  const text = fs.readFileSync(csvPath, "utf8");
  const rows = text
    .split(/\r?\n/)
    .map((line) => {
      // simple CSV parse for our known format
      const out = [];
      let cur = "";
      let q = false;
      for (let i = 0; i < line.length; i++) {
        const c = line[i];
        if (c === '"') {
          q = !q;
          continue;
        }
        if (c === "," && !q) {
          out.push(cur);
          cur = "";
          continue;
        }
        cur += c;
      }
      out.push(cur);
      return out;
    })
    .filter((r) => r.some((c) => c.trim()));

  const products = [];
  for (const r of rows.slice(2)) {
    const cat = (r[0] || "").trim();
    const name = (r[1] || "").trim();
    if (!["White Sella", "Golden Sella", "Steam Rice"].includes(cat)) continue;
    if (!name) continue;
    const desc = (r[15] || "").trim();
    const avg = (r[5] || "").trim();
    products.push({ cat, name, desc, avgLengthMm: avg });
  }
  return products;
}

async function main() {
  fs.mkdirSync(PUBLIC_DIR, { recursive: true });
  const csvPath = "/tmp/kb-rivca-sheet.csv";
  if (!fs.existsSync(csvPath)) {
    throw new Error(`Missing ${csvPath} — export the Google Sheet first`);
  }
  const sheetProducts = parseSheetProducts(csvPath);
  console.log(`Sheet products: ${sheetProducts.length}`);

  const prepared = [];
  for (const p of sheetProducts) {
    const key = `${p.cat}|${p.name}`;
    const map = IMAGE_MAP[key];
    if (!map) {
      console.warn("No image map for", key);
      continue;
    }
    const [kind, page] = map;
    const src = bestPdfImage(kind, page);
    if (!src) {
      console.warn("Missing source image", key, kind, page);
      continue;
    }
    const file = `${slugify(`${p.cat}-${p.name}`)}.jpg`;
    const dest = path.join(PUBLIC_DIR, file);
    resizeToPublic(src, dest);
    const fob = FOB_USD[p.name] || 800;
    const maxInr = Math.round(fob * USD_INR);
    const minInr = Math.round(fob * USD_INR * 0.95); // 5% portal discount
    const fullName =
      p.cat === "Steam Rice"
        ? p.name.includes("Steam") || p.name.includes("Raw")
          ? `Karm Baba ${p.name} Rice`
          : `Karm Baba ${p.name} Steam Rice`
        : `Karm Baba ${p.name}`;
    const descriptionParts = [
      p.desc,
      p.avgLengthMm ? `Average grain length: ${p.avgLengthMm} mm.` : "",
      `FOB Mundra reference: USD ${fob}/MT (approx ₹${maxInr}/MT).`,
      "Wholesale supply by Karm Baba Ventures Private Limited. Packing available in 25 kg bags / bulk.",
    ].filter(Boolean);

    prepared.push({
      name: fullName,
      variety: p.name,
      category: p.cat,
      description: descriptionParts.join(" "),
      minPrice: minInr,
      maxPrice: maxInr,
      unit: "MT",
      minOrder: 1,
      tags: [p.cat, p.name.split(" ")[0], "rice", "basmati", "export"].slice(0, 6),
      imageUrl: `/products/karm-baba-rice/${file}`,
      sourceImage: src,
    });
    console.log(`✓ ${fullName} ← ${path.basename(src)}`);
  }

  const prisma = new PrismaClient();
  let supplier = await prisma.supplier.findFirst({
    where: {
      companyName: { equals: "KARM BABA VENTURES PRIVATE LIMITED", mode: "insensitive" },
    },
  });
  if (!supplier) {
    supplier = await prisma.supplier.findFirst({
      where: { companyName: { contains: "KARM BABA VENTURES", mode: "insensitive" } },
    });
  }
  if (!supplier) throw new Error("Supplier KARM BABA VENTURES PRIVATE LIMITED not found");

  // Prefer Agriculture category for rice
  let category = await prisma.category.findFirst({
    where: { OR: [{ slug: "agriculture" }, { name: { contains: "Agri", mode: "insensitive" } }] },
  });
  if (!category) {
    category = await prisma.category.create({
      data: { name: "Agriculture", slug: "agriculture" },
    });
  }

  // Remove previous placeholder / older rice products for this supplier
  const old = await prisma.product.findMany({
    where: { supplierId: supplier.id },
    select: { id: true, name: true },
  });
  if (old.length) {
    const ids = old.map((o) => o.id);
    await prisma.review.deleteMany({ where: { productId: { in: ids } } });
    await prisma.rfq.updateMany({ where: { productId: { in: ids } }, data: { productId: null } });
    await prisma.product.deleteMany({ where: { id: { in: ids } } });
    console.log(`Removed ${old.length} old products from supplier #${supplier.id}`);
  }

  for (const p of prepared) {
    await prisma.product.create({
      data: {
        name: p.name,
        description: p.description,
        supplierId: supplier.id,
        categoryId: category.id,
        minPrice: p.minPrice,
        maxPrice: p.maxPrice,
        unit: p.unit,
        minOrder: p.minOrder,
        imageUrl: p.imageUrl,
        images: [p.imageUrl],
        inStock: true,
        featured: /1121|1509|Golden|Steam/i.test(p.name),
        tags: p.tags,
        rating: null,
        reviewCount: 0,
      },
    });
  }

  const mainProducts = [
    ...new Set(prepared.map((p) => p.category)),
    "Basmati Rice",
    "Non-Basmati Rice",
  ].slice(0, 5);

  await prisma.supplier.update({
    where: { id: supplier.id },
    data: {
      companyName: "KARM BABA VENTURES PRIVATE LIMITED",
      productCount: prepared.length,
      mainProducts,
      description:
        "Karm Baba Ventures Private Limited supplies premium White Sella, Golden Sella and Steam basmati / long-grain rice for wholesale and export. FOB Mundra pricing with portal bulk discounts.",
      verified: true,
      verificationStatus: "verified",
      verifiedAt: supplier.verifiedAt || new Date(),
      country: "India",
      location: supplier.location || "India",
    },
  });

  const listed = await prisma.product.findMany({
    where: { supplierId: supplier.id },
    select: { id: true, name: true, minPrice: true, maxPrice: true, imageUrl: true },
    orderBy: { name: "asc" },
  });

  console.log(
    JSON.stringify(
      {
        ok: true,
        supplierId: supplier.id,
        supplier: "KARM BABA VENTURES PRIVATE LIMITED",
        products: listed.length,
        sample: listed.slice(0, 5),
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
