/**
 * List popular NEW Indian cars with indicative ex-showroom prices.
 * Photos are freely licensed Wikimedia Commons files stored under
 * artifacts/karm-baba/public/products/cars/
 * Catalog is brand-new / factory-fresh only — no used or pre-owned cars.
 *
 *   node --env-file=.env scripts/import-car-catalog.mjs
 */
import { createRequire } from "node:module";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const require = createRequire(path.join(root, "lib/db/package.json"));
const { PrismaClient } = require("@prisma/client");

const SUPPLIER_NAME = "Karm Baba Auto Catalog";
const SUPPLIER_SLUG = "karm-baba-auto-catalog";
const PUBLIC_DIR = path.join(root, "artifacts/karm-baba/public/products/cars");

const cars = [
  { model: "Maruti Suzuki Alto K10", file: "alto.jpg", min: 370000, max: 545000, credit: "Photo: Vis M, CC BY-SA 4.0, via Wikimedia Commons.", tags: ["Maruti", "Alto", "hatchback"] },
  { model: "Maruti Suzuki Wagon R", file: "wagonr.jpg", min: 499000, max: 724000, credit: "Photo: TTTNIS, CC0, via Wikimedia Commons.", tags: ["Maruti", "Wagon R", "hatchback"] },
  { model: "Maruti Suzuki Swift", file: "swift-alt.jpg", min: 584000, max: 896000, credit: "Photo: Alexander Migl, CC BY-SA 4.0, via Wikimedia Commons.", tags: ["Maruti", "Swift", "hatchback"] },
  { model: "Maruti Suzuki Baleno", file: "baleno.jpg", min: 599000, max: 999000, credit: "Photo: Milind Kwatra, CC BY 3.0, via Wikimedia Commons.", tags: ["Maruti", "Baleno", "hatchback"] },
  { model: "Maruti Suzuki Dzire", file: "dzire.jpg", min: 634000, max: 944000, credit: "Photo: Ethan Llamas, CC BY-SA 4.0, via Wikimedia Commons.", tags: ["Maruti", "Dzire", "sedan"] },
  { model: "Maruti Suzuki Fronx", file: "fronx.png", min: 695000, max: 1194000, credit: "Photo: HARSHIT 0008, CC BY 3.0, via Wikimedia Commons.", tags: ["Maruti", "Fronx", "SUV"] },
  { model: "Maruti Suzuki Brezza", file: "brezza.jpg", min: 755000, max: 1360000, credit: "Photo: Blthippeswamy, CC0, via Wikimedia Commons.", tags: ["Maruti", "Brezza", "SUV"] },
  { model: "Maruti Suzuki Ertiga", file: "ertiga.jpg", min: 895000, max: 1319000, credit: "Photo: Akashpbrahmavar, CC0, via Wikimedia Commons.", tags: ["Maruti", "Ertiga", "MPV"] },
  { model: "Hyundai Grand i10 Nios", file: "nios.jpg", min: 560000, max: 811000, credit: "Photo: AIMHO'S REBELLION 8490s, CC BY-SA 4.0, via Wikimedia Commons.", tags: ["Hyundai", "Grand i10 Nios", "hatchback"] },
  { model: "Hyundai Aura", file: "aura.png", min: 600000, max: 869000, credit: "Photo: Auto Zuto, CC BY-SA 4.0, via Wikimedia Commons.", tags: ["Hyundai", "Aura", "sedan"] },
  { model: "Hyundai Exter", file: "exter.jpg", min: 581000, max: 950000, credit: "Photo: Dibyam Das, CC BY 4.0, via Wikimedia Commons.", tags: ["Hyundai", "Exter", "SUV"] },
  { model: "Hyundai i20", file: "i20.jpg", min: 600000, max: 1164000, credit: "Photo: Alexander-93, CC BY-SA 4.0, via Wikimedia Commons.", tags: ["Hyundai", "i20", "hatchback"] },
  { model: "Hyundai Venue", file: "venue.jpg", min: 800000, max: 1565000, credit: "Photo: Ethan Llamas, CC BY-SA 4.0, via Wikimedia Commons.", tags: ["Hyundai", "Venue", "SUV"] },
  { model: "Hyundai Creta", file: "creta.jpg", min: 1091000, max: 2014000, credit: "Photo: Dairokkan9, CC BY-SA 4.0, via Wikimedia Commons.", tags: ["Hyundai", "Creta", "SUV"] },
  { model: "Tata Tiago", file: "tiago.jpg", min: 457000, max: 782000, credit: "Photo: El monty, CC BY-SA 4.0, via Wikimedia Commons.", tags: ["Tata", "Tiago", "hatchback"] },
  { model: "Tata Altroz", file: "altroz.jpg", min: 630000, max: 1051000, credit: "Photo: Alexander Migl, CC BY-SA 4.0, via Wikimedia Commons.", tags: ["Tata", "Altroz", "hatchback"] },
  { model: "Tata Punch", file: "punch.png", min: 600000, max: 1032000, credit: "Photo: Athira Murali, CC BY 3.0, via Wikimedia Commons.", tags: ["Tata", "Punch", "SUV"] },
  { model: "Tata Nexon", file: "nexon.jpg", min: 745000, max: 1457000, credit: "Photo: Dairokkan9, CC BY-SA 4.0, via Wikimedia Commons.", tags: ["Tata", "Nexon", "SUV"] },
  { model: "Tata Curvv", file: "curvv.png", min: 1000000, max: 1910000, credit: "Photo: Manish Bhardwaj, CC BY 3.0, via Wikimedia Commons.", tags: ["Tata", "Curvv", "SUV"] },
  { model: "Tata Harrier", file: "harrier.jpg", min: 1400000, max: 2669000, credit: "Photo: Autopareri, CC BY-SA 4.0, via Wikimedia Commons. Representative photo of the Harrier, shown as the Buzzard Sport.", tags: ["Tata", "Harrier", "SUV"] },
  { model: "Mahindra Bolero", file: "bolero.jpg", min: 857000, max: 999000, credit: "Photo: RaNK001, CC BY-SA 3.0, via Wikimedia Commons.", tags: ["Mahindra", "Bolero", "SUV"] },
  { model: "Mahindra XUV 3XO", file: "xuv3xo.jpg", min: 779000, max: 1504000, credit: "Photo: Sreedit, CC0, via Wikimedia Commons.", tags: ["Mahindra", "XUV 3XO", "SUV"] },
  { model: "Mahindra Thar", file: "thar.jpg", min: 1032000, max: 1899000, credit: "Photo: Ank Kumar, CC BY-SA 4.0, via Wikimedia Commons.", tags: ["Mahindra", "Thar", "SUV"] },
  { model: "Mahindra Thar ROXX", file: "thar-roxx.jpg", min: 1252000, max: 2352000, credit: "Photo: The Drivers Hub, CC BY 4.0, via Wikimedia Commons.", tags: ["Mahindra", "Thar ROXX", "SUV"] },
  { model: "Mahindra Scorpio N", file: "scorpio-n.jpg", min: 1369000, max: 2549000, credit: "Photo: LuvsMG481, CC BY-SA 4.0, via Wikimedia Commons.", tags: ["Mahindra", "Scorpio N", "SUV"] },
  { model: "Mahindra XUV700", file: "xuv700.jpg", min: 1366000, max: 2618000, credit: "Photo: Ank Kumar, CC BY-SA 4.0, via Wikimedia Commons.", tags: ["Mahindra", "XUV700", "SUV"] },
  { model: "Honda City", file: "city.jpg", min: 1228000, max: 1635000, credit: "Photo: Dairokkan9, CC BY-SA 4.0, via Wikimedia Commons.", tags: ["Honda", "City", "sedan"] },
  { model: "Kia Sonet", file: "sonet.png", min: 745000, max: 1447000, credit: "Photo: DriveSpark, CC BY 3.0, via Wikimedia Commons.", tags: ["Kia", "Sonet", "SUV"] },
  { model: "Kia Seltos", file: "seltos.jpg", min: 1125000, max: 2202000, credit: "Photo: Ganesh Mohan T, CC BY-SA 4.0, via Wikimedia Commons.", tags: ["Kia", "Seltos", "SUV"] },
  { model: "Toyota Innova Crysta", file: "innova.jpg", min: 1995000, max: 2710000, credit: "Photo: Premnath Kudva, CC BY-SA 4.0, via Wikimedia Commons.", tags: ["Toyota", "Innova Crysta", "MPV"] },
  { model: "Toyota Fortuner", file: "fortuner-alt.jpg", min: 3511000, max: 5097000, credit: "Photo: Ethan Llamas, CC BY-SA 4.0, via Wikimedia Commons.", tags: ["Toyota", "Fortuner", "SUV"] },
];

function priceText(min, max) {
  const lakh = (n) => (n / 100000).toFixed(2).replace(/\.00$/, "");
  return `₹${lakh(min)}–${lakh(max)} lakh`;
}

function listingName(model) {
  return `New ${model}`;
}

async function main() {
  for (const car of cars) {
    const filePath = path.join(PUBLIC_DIR, car.file);
    if (!fs.existsSync(filePath)) {
      throw new Error(`Missing image ${car.file}`);
    }
  }

  const prisma = new PrismaClient();
  const now = new Date();
  const supplierDescription =
    "Brand-new passenger cars only — no used or pre-owned vehicles. Listings show indicative India ex-showroom prices for new factory models. Prices exclude registration and insurance, and vary by variant, city, and authorised seller.";

  let supplier = await prisma.supplier.findFirst({
    where: { OR: [{ slug: SUPPLIER_SLUG }, { companyName: SUPPLIER_NAME }] },
  });

  if (!supplier) {
    supplier = await prisma.supplier.create({
      data: {
        companyName: SUPPLIER_NAME,
        legalName: SUPPLIER_NAME,
        slug: SUPPLIER_SLUG,
        description: supplierDescription,
        location: "India",
        country: "India",
        contactPerson: SUPPLIER_NAME,
        contactEmail: "seller.karm-baba-auto-catalog@sellers.karmbaba.local",
        verificationStatus: "verified",
        verificationStep: 5,
        verified: true,
        verifiedAt: now,
        rating: 4.5,
        responseRate: 90,
        responseTime: "< 8h",
        mainProducts: ["New Cars", "Passenger Vehicles"],
        certifications: ["Catalog"],
        productCount: 0,
        coverUrl: "/products/cars/creta.jpg",
      },
    });
    await prisma.shopSubscription.create({
      data: { supplierId: supplier.id, planCode: "free", status: "active", region: "inr" },
    });
  } else {
    await prisma.supplier.update({
      where: { id: supplier.id },
      data: {
        description: supplierDescription,
        mainProducts: ["New Cars", "Passenger Vehicles"],
      },
    });
  }

  const category = await prisma.category.findFirst({ where: { slug: "automotive" } });
  if (!category) throw new Error("Automotive category missing");

  let created = 0;
  let updated = 0;
  for (const [index, car] of cars.entries()) {
    const name = listingName(car.model);
    const imageUrl = `/products/cars/${car.file}`;
    const description = `Brand-new ${car.model} — new car listing only, not used or pre-owned. Indicative India ex-showroom price for a new vehicle: ${priceText(car.min, car.max)}. Price varies by variant and city, and excludes registration and insurance. ${car.credit}`;
    const existing = await prisma.product.findFirst({
      where: {
        supplierId: supplier.id,
        OR: [
          { name },
          { name: car.model },
          { imageUrl },
          { images: { has: imageUrl } },
        ],
      },
    });
    const data = {
      name,
      description,
      supplierId: supplier.id,
      categoryId: category.id,
      minPrice: car.min,
      maxPrice: car.max,
      unit: "unit",
      minOrder: 1,
      imageUrl,
      images: [imageUrl],
      inStock: true,
      featured: index < 6,
      tags: ["new", "brand-new", "new car", "car", "automotive", ...car.tags],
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
    data: { productCount, mainProducts: ["New Cars", "Passenger Vehicles"] },
  });
  const categoryCount = await prisma.product.count({ where: { categoryId: category.id } });
  await prisma.category.update({
    where: { id: category.id },
    data: { productCount: categoryCount },
  });

  const listed = await prisma.product.findMany({
    where: { supplierId: supplier.id },
    select: { id: true, name: true, minPrice: true, maxPrice: true, imageUrl: true, tags: true },
    orderBy: { id: "asc" },
  });
  console.log(JSON.stringify({ ok: true, supplierId: supplier.id, created, updated, productCount, categoryCount, listed }, null, 2));
  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
