/**
 * Enable samples on commodity catalogs; keep cars/automotive off.
 *
 *   node --env-file=.env scripts/backfill-sample-eligibility.mjs
 */
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const require = createRequire(path.join(root, "lib/db/package.json"));
const { PrismaClient } = require("@prisma/client");

const prisma = new PrismaClient();

const ENABLE_SUPPLIER_NAMES = [
  "KARM BABA VENTURES PRIVATE LIMITED",
  "Shree Shyam Handloom",
  "Maharani",
  "Kabir International",
];

async function main() {
  const automotive = await prisma.category.findFirst({
    where: { slug: "automotive" },
    select: { id: true },
  });

  const suppliers = await prisma.supplier.findMany({
    where: {
      OR: ENABLE_SUPPLIER_NAMES.map((name) => ({
        companyName: { contains: name.split(" ")[0], mode: "insensitive" },
      })),
    },
    select: { id: true, companyName: true },
  });

  // Prefer exact / strong matches
  const enableIds = new Set();
  for (const s of suppliers) {
    const n = s.companyName.toUpperCase();
    if (
      n.includes("KARM BABA VENTURES") ||
      n.includes("SHREE SHYAM") ||
      n.includes("MAHARANI") ||
      n.includes("KABIR INTERNATIONAL")
    ) {
      enableIds.add(s.id);
    }
  }

  // Also force-enable supplier #9 if present
  enableIds.add(9);

  const enabled = await prisma.product.updateMany({
    where: {
      supplierId: { in: [...enableIds] },
      ...(automotive ? { categoryId: { not: automotive.id } } : {}),
      NOT: {
        OR: [
          { tags: { has: "car" } },
          { tags: { has: "automotive" } },
          { tags: { has: "new car" } },
        ],
      },
    },
    data: { samplesAllowed: true },
  });

  const disabledAuto = automotive
    ? await prisma.product.updateMany({
        where: { categoryId: automotive.id },
        data: { samplesAllowed: false },
      })
    : { count: 0 };

  const disabledTags = await prisma.product.updateMany({
    where: {
      OR: [
        { tags: { has: "car" } },
        { tags: { has: "automotive" } },
        { tags: { has: "new car" } },
      ],
    },
    data: { samplesAllowed: false },
  });

  console.log(
    JSON.stringify(
      {
        ok: true,
        enabledSuppliers: [...enableIds],
        samplesEnabled: enabled.count,
        automotiveDisabled: disabledAuto.count,
        carTaggedDisabled: disabledTags.count,
      },
      null,
      2,
    ),
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
