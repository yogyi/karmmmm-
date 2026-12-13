/**
 * Add / refresh Karm Baba rice listings from the branded catalog PDF.
 *
 *   node --env-file=.env scripts/import-karmbaba-rice-catalog-pdf.mjs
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

const PDF_PATH =
  process.env.RICE_CATALOG_PDF ||
  "/Users/yogesh/Downloads/KARM BABA RICE (1).pdf";
const PUBLIC_DIR = path.join(
  root,
  "artifacts/karm-baba/public/products/karm-baba-rice",
);
const SUPPLIER_ID = 9;

function inrFromUsd(fobUsd, fobInr, usd) {
  return Math.round((fobInr / fobUsd) * usd);
}

function markets({ fobUsd, fobInr, exFactory, goldenSaudi, steamOrParboiled }) {
  const saudiUsd = goldenSaudi ? fobUsd + 30 : fobUsd;
  const europeUsd = fobUsd + 90;
  const usUsd = steamOrParboiled ? fobUsd + 120 : fobUsd;
  return [
    "@@markets",
    `India · Ex-factory||${exFactory}|Ex-works, India`,
    `FOB Mundra|${fobUsd}|${fobInr}|Base export`,
    goldenSaudi
      ? `Saudi Arabia|${saudiUsd}|${inrFromUsd(fobUsd, fobInr, saudiUsd)}|+USD 30`
      : `Saudi Arabia|${fobUsd}|${fobInr}|Same as FOB`,
    `Europe|${europeUsd}|${inrFromUsd(fobUsd, fobInr, europeUsd)}|+USD 90 Europe quality`,
    steamOrParboiled
      ? `United States|${usUsd}|${inrFromUsd(fobUsd, fobInr, usUsd)}|+USD 120 parboiled / steam`
      : `United States|${fobUsd}|${fobInr}|Same as FOB`,
    "@@end",
  ].join("\n");
}

function specsLine(s) {
  return [
    `Catalog specification: length ${s.length} mm, width ${s.width} mm, head rice ${s.head}, moisture ${s.moisture}, broken ${s.broken}, husk ${s.husk}.`,
    `Damaged and discoloured grain ${s.damaged}, foreign matter ${s.foreign}, black and tip black grain ${s.black}, red grain ${s.red}, green grain ${s.green}, immature grain ${s.immature}, other grain ${s.other}.`,
    `${s.extra} Whiteness (Kett) ${s.kett}, L/B ratio ${s.lb}, aroma ${s.aroma}.`,
  ].join(" ");
}

/** Catalog pages mapped onto existing listings, plus new Pusa varieties. */
const CATALOG = [
  {
    page: 1,
    file: "catalog-rh10-creamy-sella.jpg",
    matchName: "Karm Baba RH-10 White Sella",
    catalogName: "RH10 Creamy Sella Long Grain Rice",
    specs: {
      length: "7.45",
      width: "1.82",
      head: "99%",
      moisture: "13% max",
      broken: "1% max",
      husk: "nil",
      damaged: "0.2% max",
      foreign: "nil",
      black: "nil",
      red: "nil",
      green: "nil",
      immature: "1.5% max",
      other: "5% max",
      extra: "White bellies nil.",
      kett: "32 max",
      lb: "4.09 mm",
      aroma: "mild",
    },
  },
  {
    page: 2,
    file: "catalog-pusa-creamy-sella.jpg",
    create: true,
    name: "Karm Baba Pusa Creamy Sella Basmati Rice",
    catalogName: "Pusa Creamy Sella Basmati Rice",
    tags: ["White Sella", "Pusa", "rice", "basmati", "export"],
    fobUsd: 1053,
    fobInr: 97900,
    exFactory: 92400,
    season: "2025",
    lengthNote: "7.58",
    goldenSaudi: false,
    steamOrParboiled: true,
    featured: true,
    specs: {
      length: "7.58",
      width: "1.80",
      head: "99%",
      moisture: "13% max",
      broken: "1% max",
      husk: "nil",
      damaged: "2% max",
      foreign: "nil",
      black: "1% max",
      red: "nil",
      green: "nil",
      immature: "3% max",
      other: "5% max",
      extra: "White bellies 5% max.",
      kett: "32 max",
      lb: "4.21 mm",
      aroma: "mild",
    },
  },
  {
    page: 3,
    file: "catalog-pusa-raw.jpg",
    create: true,
    name: "Karm Baba Pusa Raw Basmati Rice",
    catalogName: "Pusa Raw Basmati Rice",
    tags: ["Raw Rice", "Pusa", "rice", "basmati", "export"],
    fobUsd: 1132,
    fobInr: 105250,
    exFactory: 99750,
    season: "2025",
    lengthNote: "7.57",
    goldenSaudi: false,
    steamOrParboiled: false,
    featured: true,
    specs: {
      length: "7.57",
      width: "1.76",
      head: "99%",
      moisture: "13% max",
      broken: "1% max",
      husk: "nil",
      damaged: "0.2% max",
      foreign: "nil",
      black: "nil",
      red: "nil",
      green: "nil",
      immature: "1.5% max",
      other: "4% max",
      extra: "White bellies nil.",
      kett: "38 max",
      lb: "4.30 mm",
      aroma: "mild",
    },
  },
  {
    page: 4,
    file: "catalog-rh10-golden-sella.jpg",
    matchName: "Karm Baba RH-10 Golden",
    catalogName: "RH10 Golden Sella Long Grain Rice",
    specs: {
      length: "7.45",
      width: "1.82",
      head: "99%",
      moisture: "13% max",
      broken: "1% max",
      husk: "nil",
      damaged: "0.2% max",
      foreign: "nil",
      black: "nil",
      red: "nil",
      green: "nil",
      immature: "1.5% max",
      other: "5% max",
      extra: "White bellies nil.",
      kett: "19 max",
      lb: "4.09 mm",
      aroma: "mild",
    },
  },
  {
    page: 5,
    file: "catalog-1401-pusa-steam.jpg",
    matchName: "Karm Baba 1401 Steam Rice",
    catalogName: "1401 Pusa Steam Basmati Rice",
    specs: {
      length: "7.75",
      width: "1.78",
      head: "99%",
      moisture: "13% max",
      broken: "1% max",
      husk: "nil",
      damaged: "2% max",
      foreign: "nil",
      black: "1% max",
      red: "nil",
      green: "nil",
      immature: "3% max",
      other: "5% max",
      extra: "Chalky grain 5% max.",
      kett: "32 max",
      lb: "4.35 mm",
      aroma: "mild",
    },
  },
  {
    page: 6,
    file: "catalog-1121-creamy-sella.jpg",
    matchName: "Karm Baba 1121 White Sella",
    catalogName: "1121 Creamy Sella Basmati Rice",
    specs: {
      length: "8.37",
      width: "1.88",
      head: "99%",
      moisture: "14% max",
      broken: "1% max",
      husk: "nil",
      damaged: "2% max",
      foreign: "nil",
      black: "1% max",
      red: "nil",
      green: "nil",
      immature: "3% max",
      other: "5% max",
      extra: "White bellies nil.",
      kett: "32 max",
      lb: "4.45 mm",
      aroma: "mild",
    },
  },
  {
    page: 7,
    file: "catalog-1121-steam.jpg",
    matchName: "Karm Baba 1121 Steam Rice",
    catalogName: "1121 Steam Basmati Rice",
    specs: {
      length: "8.35",
      width: "1.87",
      head: "99%",
      moisture: "14% max",
      broken: "1% max",
      husk: "nil",
      damaged: "2% max",
      foreign: "nil",
      black: "1% max",
      red: "nil",
      green: "nil",
      immature: "3% max",
      other: "5% max",
      extra: "White bellies nil.",
      kett: "32 max",
      lb: "4.47 mm",
      aroma: "mild",
    },
  },
  {
    page: 8,
    file: "catalog-1509-creamy-sella.jpg",
    matchName: "Karm Baba 1509 White Sella",
    catalogName: "1509 Creamy Sella Basmati Rice",
    specs: {
      length: "8.40",
      width: "1.86",
      head: "99%",
      moisture: "13% max",
      broken: "1% max",
      husk: "nil",
      damaged: "2% max",
      foreign: "nil",
      black: "1% max",
      red: "nil",
      green: "nil",
      immature: "3% max",
      other: "5% max",
      extra: "White bellies nil.",
      kett: "32 max",
      lb: "4.52 mm",
      aroma: "mild",
    },
  },
  {
    page: 9,
    file: "catalog-1509-golden-sella.jpg",
    matchName: "Karm Baba 1509 Golden Sella",
    catalogName: "1509 Golden Sella Basmati Rice",
    specs: {
      length: "8.38",
      width: "1.86",
      head: "99%",
      moisture: "13% max",
      broken: "1% max",
      husk: "nil",
      damaged: "2% max",
      foreign: "nil",
      black: "1% max",
      red: "nil",
      green: "nil",
      immature: "3% max",
      other: "5% max",
      extra: "White bellies nil.",
      kett: "19 max",
      lb: "4.51 mm",
      aroma: "mild",
    },
  },
  {
    page: 10,
    file: "catalog-1509-steam.jpg",
    matchName: "Karm Baba 1509 Steam Rice",
    catalogName: "1509 Steam Basmati Rice",
    specs: {
      length: "8.40",
      width: "1.87",
      head: "99%",
      moisture: "13% max",
      broken: "1% max",
      husk: "nil",
      damaged: "2% max",
      foreign: "nil",
      black: "1% max",
      red: "nil",
      green: "nil",
      immature: "3% max",
      other: "5% max",
      extra: "Chalky grain 6% max.",
      kett: "32 max",
      lb: "4.49 mm",
      aroma: "mild",
    },
  },
  {
    page: 11,
    file: "catalog-1718-golden-sella.jpg",
    matchName: "Karm Baba 1718 Golden Sella",
    catalogName: "1718 Golden Sella Basmati Rice",
    specs: {
      length: "8.35",
      width: "1.98",
      head: "99%",
      moisture: "13% max",
      broken: "1% max",
      husk: "nil",
      damaged: "0.2% max",
      foreign: "nil",
      black: "nil",
      red: "nil",
      green: "nil",
      immature: "1.5% max",
      other: "5% max",
      extra: "White bellies nil.",
      kett: "20 max",
      lb: "4.22 mm",
      aroma: "mild",
    },
  },
  {
    page: 12,
    file: "catalog-pusa-golden-sella.jpg",
    create: true,
    name: "Karm Baba Pusa Golden Sella Basmati Rice",
    catalogName: "Pusa Golden Sella Basmati Rice",
    tags: ["Golden Sella", "Pusa", "rice", "basmati", "export"],
    fobUsd: 1087,
    fobInr: 101050,
    exFactory: 95550,
    season: "2025",
    lengthNote: "7.57",
    goldenSaudi: false,
    steamOrParboiled: true,
    featured: true,
    specs: {
      length: "7.57",
      width: "1.76",
      head: "99%",
      moisture: "13% max",
      broken: "1% max",
      husk: "nil",
      damaged: "0.4% max",
      foreign: "nil",
      black: "nil",
      red: "nil",
      green: "nil",
      immature: "1.1% max",
      other: "3% max",
      extra: "White bellies nil.",
      kett: "23 max",
      lb: "4.30 mm",
      aroma: "mild",
    },
  },
  {
    page: 13,
    file: "catalog-1718-creamy-sella.jpg",
    matchName: "Karm Baba 1718 White Sella",
    catalogName: "1718 Creamy Sella Basmati Rice",
    specs: {
      length: "8.35",
      width: "1.98",
      head: "99%",
      moisture: "13% max",
      broken: "1% max",
      husk: "nil",
      damaged: "0.2% max",
      foreign: "nil",
      black: "nil",
      red: "nil",
      green: "nil",
      immature: "1.5% max",
      other: "5% max",
      extra: "White bellies nil.",
      kett: "32 max",
      lb: "4.22 mm",
      aroma: "mild",
    },
  },
  {
    page: 14,
    file: "catalog-1718-steam.jpg",
    matchName: "Karm Baba 1718 Steam Rice",
    catalogName: "1718 Steam Basmati Rice",
    specs: {
      length: "8.35",
      width: "1.98",
      head: "99%",
      moisture: "13% max",
      broken: "1% max",
      husk: "nil",
      damaged: "0.2% max",
      foreign: "nil",
      black: "nil",
      red: "nil",
      green: "nil",
      immature: "1.5% max",
      other: "5% max",
      extra: "Chalky grain 7% max.",
      kett: "32 max",
      lb: "4.22 mm",
      aroma: "mild",
    },
  },
  {
    page: 16,
    file: "catalog-1121-golden-sella.jpg",
    matchName: "Karm Baba 1121 Golden Sella",
    catalogName: "1121 Golden Sella Basmati Rice",
    specs: {
      length: "8.35",
      width: "1.87",
      head: "99%",
      moisture: "13% max",
      broken: "1% max",
      husk: "nil",
      damaged: "2% max",
      foreign: "nil",
      black: "1% max",
      red: "nil",
      green: "nil",
      immature: "3% max",
      other: "5% max",
      extra: "White bellies nil.",
      kett: "19 max",
      lb: "4.47 mm",
      aroma: "mild",
    },
  },
  {
    page: 17,
    file: "catalog-sugandha-creamy-sella.jpg",
    matchName: "Karm Baba Sugandha White Sella",
    catalogName: "Sugandha Creamy Sella Long Grain Rice",
    specs: {
      length: "7.90",
      width: "1.90",
      head: "99%",
      moisture: "13% max",
      broken: "1% max",
      husk: "nil",
      damaged: "0.2% max",
      foreign: "nil",
      black: "nil",
      red: "nil",
      green: "nil",
      immature: "1.5% max",
      other: "5% max",
      extra: "White bellies nil.",
      kett: "32 max",
      lb: "4.16 mm",
      aroma: "mild",
    },
  },
  {
    page: 18,
    file: "catalog-sugandha-golden-sella.jpg",
    matchName: "Karm Baba Sugandha Golden Sella",
    catalogName: "Sugandha Golden Sella Long Grain Rice",
    specs: {
      length: "7.90",
      width: "1.90",
      head: "99%",
      moisture: "13% max",
      broken: "1% max",
      husk: "nil",
      damaged: "0.2% max",
      foreign: "nil",
      black: "nil",
      red: "nil",
      green: "nil",
      immature: "1.5% max",
      other: "5% max",
      extra: "White bellies nil.",
      kett: "20 max",
      lb: "4.16 mm",
      aroma: "mild",
    },
  },
  {
    page: 19,
    file: "catalog-sugandha-steam.jpg",
    matchName: "Karm Baba Sugandha Steam Rice",
    catalogName: "Sugandha Steam Long Grain Rice",
    specs: {
      length: "7.90",
      width: "1.90",
      head: "99%",
      moisture: "13% max",
      broken: "1% max",
      husk: "nil",
      damaged: "0.2% max",
      foreign: "nil",
      black: "nil",
      red: "nil",
      green: "nil",
      immature: "1.5% max",
      other: "5% max",
      extra: "Chalky grain 5% max.",
      kett: "32 max",
      lb: "4.16 mm",
      aroma: "mild",
    },
  },
  {
    page: 20,
    file: "catalog-pr11-creamy-sella.jpg",
    matchName: "Karm Baba PR-11 White Sella",
    catalogName: "PR11 Creamy Sella Long Grain Rice",
    specs: {
      length: "6.80",
      width: "1.92",
      head: "99%",
      moisture: "13% max",
      broken: "1% max",
      husk: "nil",
      damaged: "0.2% max",
      foreign: "nil",
      black: "1%",
      red: "nil",
      green: "nil",
      immature: "2% max",
      other: "4% max",
      extra: "White bellies nil.",
      kett: "32 max",
      lb: "3.59 mm",
      aroma: "mild",
    },
  },
  {
    page: 21,
    file: "catalog-pr11-steam.jpg",
    matchName: "Karm Baba PR-11 Steam Rice",
    catalogName: "PR11 Steam Long Grain Rice",
    specs: {
      length: "6.80",
      width: "1.92",
      head: "99%",
      moisture: "13% max",
      broken: "1% max",
      husk: "nil",
      damaged: "0.2% max",
      foreign: "nil",
      black: "1%",
      red: "nil",
      green: "nil",
      immature: "2% max",
      other: "4% max",
      extra: "Chalky grain 4% max.",
      kett: "32 max",
      lb: "3.59 mm",
      aroma: "mild",
    },
  },
];

function renderCatalogImages() {
  fs.mkdirSync(PUBLIC_DIR, { recursive: true });
  const jobs = CATALOG.map((item) => ({
    page: item.page,
    dest: path.join(PUBLIC_DIR, item.file),
  }));
  execFileSync(
    "python3",
    [
      "-c",
      `
import fitz
from PIL import Image
pdf = ${JSON.stringify(PDF_PATH)}
jobs = ${JSON.stringify(jobs)}
doc = fitz.open(pdf)
for job in jobs:
    page = doc[job["page"] - 1]
    pix = page.get_pixmap(matrix=fitz.Matrix(2.0, 2.0), alpha=False)
    im = Image.frombytes("RGB", (pix.width, pix.height), pix.samples)
    w, h = im.size
    # Keep the two catalog photos and the product title; drop the green footer.
    crop = im.crop((int(w * 0.03), int(h * 0.16), int(w * 0.97), int(h * 0.84)))
    crop.thumbnail((1200, 1200))
    crop.save(job["dest"], "JPEG", quality=86, optimize=True)
    print("saved", job["dest"])
`,
    ],
    { stdio: "inherit" },
  );
}

function withCatalogNote(description, catalogName, specs) {
  const note = `${catalogName}. ${specsLine(specs)}`;
  const text = description || "";
  if (text.includes(catalogName) && text.includes("Catalog specification:")) {
    return text;
  }
  const marker = "@@markets";
  const idx = text.indexOf(marker);
  if (idx >= 0) {
    return `${text.slice(0, idx).trim()}\n${note}\n${text.slice(idx)}`;
  }
  return `${text.trim()}\n${note}`.trim();
}

async function main() {
  if (!fs.existsSync(PDF_PATH)) {
    throw new Error(`Missing catalog PDF: ${PDF_PATH}`);
  }
  renderCatalogImages();

  const prisma = new PrismaClient();
  const supplier = await prisma.supplier.findUnique({ where: { id: SUPPLIER_ID } });
  if (!supplier) throw new Error("Karm Baba Ventures supplier #9 not found");

  const created = [];
  const updated = [];

  for (const item of CATALOG) {
    const imageUrl = `/products/karm-baba-rice/${item.file}`;
    if (item.create) {
      const existing = await prisma.product.findFirst({
        where: { supplierId: SUPPLIER_ID, name: item.name },
      });
      const description = [
        `${item.name}. ${item.catalogName}. New season price list, 6 December 2026, Karm Baba Ventures Pvt Ltd.`,
        `Crop season: ${item.season}.`,
        `Average grain length: ${item.lengthNote} mm.`,
        specsLine(item.specs),
        "Prices below are per MT for 25 kg / 30 kg BOPP packing. They are not CIF: ocean freight, inspection, and courier are extra. 1 kg and 5 kg 3D pouch adds USD 110/MT.",
        markets(item),
      ].join("\n");
      const data = {
        name: item.name,
        description,
        supplierId: SUPPLIER_ID,
        categoryId: 3,
        minPrice: item.exFactory,
        maxPrice: item.fobInr,
        unit: "MT",
        minOrder: 1,
        imageUrl,
        images: [imageUrl],
        inStock: true,
        featured: Boolean(item.featured),
        tags: item.tags,
      };
      if (existing) {
        await prisma.product.update({ where: { id: existing.id }, data });
        updated.push(item.name);
      } else {
        await prisma.product.create({ data });
        created.push(item.name);
      }
      continue;
    }

    const existing = await prisma.product.findFirst({
      where: { supplierId: SUPPLIER_ID, name: item.matchName },
    });
    if (!existing) {
      console.warn("Missing existing product", item.matchName);
      continue;
    }
    const primary =
      existing.imageUrl && !existing.imageUrl.includes("/catalog-")
        ? existing.imageUrl
        : imageUrl;
    const images = [primary, imageUrl, ...(existing.images || [])].filter(
      (src, i, arr) => src && arr.indexOf(src) === i,
    );
    await prisma.product.update({
      where: { id: existing.id },
      data: {
        imageUrl: primary,
        images,
        description: withCatalogNote(existing.description, item.catalogName, item.specs),
      },
    });
    updated.push(item.matchName);
  }

  const count = await prisma.product.count({ where: { supplierId: SUPPLIER_ID } });
  await prisma.supplier.update({
    where: { id: SUPPLIER_ID },
    data: { productCount: count },
  });

  const listed = await prisma.product.findMany({
    where: { supplierId: SUPPLIER_ID },
    select: { id: true, name: true, minPrice: true, maxPrice: true, imageUrl: true },
    orderBy: { name: "asc" },
  });
  console.log(
    JSON.stringify(
      {
        ok: true,
        created,
        updatedCount: updated.length,
        products: listed.length,
        names: listed.map((p) => p.name),
      },
      null,
      2,
    ),
  );
  await prisma.$disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
