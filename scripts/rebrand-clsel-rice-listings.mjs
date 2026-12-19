/**
 * Rebrand Chaman Lal Setia rice listings away from NM Foods / Awam pack shots.
 *
 *   node --env-file=.env scripts/rebrand-clsel-rice-listings.mjs
 */
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const require = createRequire(path.join(root, "lib/db/package.json"));
const { PrismaClient } = require("@prisma/client");

const SUPPLIER_ID = 627;
const IMG = (file) => `/products/chaman-lal-setia/${file}`;

/** Retail / branded SKUs: Maharani packs from CLSEL's flagship brand. */
const BRANDED = {
  326: {
    name: "Maharani 1121 Extra Long Grain XXXL Basmati Rice",
    image: IMG("maharani-1121-30kg.jpg"),
  },
  327: {
    name: "Maharani 1121 Extra Long Grain XXXL Basmati Rice (5kg-11Lbs)",
    image: IMG("maharani-1121-5kg.jpg"),
  },
  329: {
    name: "Maharani 1121 Golden Sella XXXL Basmati Rice",
    image: IMG("maharani-golden-sella-30kg.jpg"),
  },
  330: {
    name: "Maharani 1121 Golden Sella XXXL Basmati Rice (5kg-11Lbs)",
    image: IMG("maharani-golden-sella-5kg.jpg"),
  },
  345: {
    name: "Maharani Biryani XXXL Basmati Rice",
    image: IMG("maharani-biryani-30kg.jpg"),
  },
  346: {
    name: "Maharani Biryani XXXL Basmati Rice (5kg-11Lbs)",
    image: IMG("maharani-biryani-5kg.jpg"),
  },
  347: {
    name: "Maharani Everyday Basmati Rice",
    image: IMG("maharani-everyday-30kg.jpg"),
  },
  348: {
    name: "Maharani Everyday Basmati Rice (5kg-11Lbs)",
    image: IMG("maharani-everyday-5kg.jpg"),
  },
  351: {
    name: "Maharani Mini Mongra Basmati Rice",
    image: IMG("maharani-mini-mongra-30kg.jpg"),
  },
  352: {
    name: "Maharani Mini Mongra Basmati Rice (5kg-11Lbs)",
    image: IMG("maharani-mini-mongra-5kg.jpg"),
  },
  353: {
    name: "Maharani Royal Basmati Rice",
    image: IMG("maharani-royal-basmati-rice.jpg"),
  },
  362: {
    name: "Maharani Premium XXXL Basmati Rice",
    image: IMG("maharani-premium-30kg.jpg"),
  },
};

function cleanCopy(text) {
  return String(text || "")
    .replace(/\s*Source:\s*(https?:\/\/)?(www\.)?nmfoodimpex\.com\.?/gi, "")
    .replace(/[“"']?\s*Awam\s*[”"']?/gi, "Maharani")
    .replace(/\bNM\s*FOODIMPEX(?:\s+Pvt\.?\s*Ltd\.?)?\b/gi, "Chaman Lal Setia Exports Limited")
    .replace(/\bNM\s*Foodimpex\b/gi, "Chaman Lal Setia Exports Limited")
    .replace(/\bNM\s*Foods?\b/gi, "Chaman Lal Setia Exports Limited")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function grainImage(imageUrl) {
  const file = path.basename(imageUrl || "");
  if (!file || file.startsWith("nm-food") || /xxxl|everyday|mongra|premium|royal/i.test(file)) {
    return null;
  }
  return IMG(file);
}

async function main() {
  const prisma = new PrismaClient();
  const products = await prisma.product.findMany({
    where: { supplierId: SUPPLIER_ID },
    select: { id: true, name: true, description: true, imageUrl: true, tags: true },
  });

  let updated = 0;
  for (const product of products) {
    const branded = BRANDED[product.id];
    const imageUrl = branded?.image || grainImage(product.imageUrl);
    if (!imageUrl) {
      throw new Error(`No replacement image for product ${product.id} ${product.name} (${product.imageUrl})`);
    }
    const name = branded?.name || product.name;
    const tags = [...new Set([...(product.tags || []), "Chaman Lal Setia", ...(branded ? ["Maharani"] : [])])];
    await prisma.product.update({
      where: { id: product.id },
      data: {
        name,
        description: cleanCopy(product.description),
        imageUrl,
        images: [imageUrl],
        tags,
      },
    });
    updated += 1;
  }

  const cover = BRANDED[327].image;
  await prisma.supplier.update({
    where: { id: SUPPLIER_ID },
    data: { coverUrl: cover },
  });

  const leftover = await prisma.product.findMany({
    where: {
      supplierId: SUPPLIER_ID,
      OR: [
        { imageUrl: { contains: "nm-foodimpex" } },
        { name: { contains: "Awam", mode: "insensitive" } },
        { description: { contains: "Awam", mode: "insensitive" } },
        { description: { contains: "NM Food", mode: "insensitive" } },
      ],
    },
    select: { id: true, name: true, imageUrl: true },
  });

  console.log(JSON.stringify({ ok: leftover.length === 0, updated, leftover }, null, 2));
  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
