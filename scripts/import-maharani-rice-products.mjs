/**
 * Import Maharani collection products (maharanirice.in) with local images
 * under supplier "Maharani Rice".
 *
 *   node --env-file=.env scripts/import-maharani-rice-products.mjs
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
  "artifacts/karm-baba/public/products/maharani-rice",
);
const PICKED_PATH = "/tmp/maharani-picked.json";
const SUPPLIER_NAME = "Maharani Rice";
const SUPPLIER_SLUG = "maharani-rice";

function slugify(s) {
  return String(s)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
}

function download(url, dest) {
  execFileSync(
    "curl",
    ["-sL", "-A", "Mozilla/5.0", "--fail", "-o", dest, url],
    { stdio: ["ignore", "pipe", "pipe"] },
  );
}

function toJpeg(src, dest) {
  // Fit full packaging into a square canvas (contain + pad) so catalog
  // object-fit:contain/cover never crops brand, weight, or bag edges.
  execFileSync(
    "python3",
    [
      "-c",
      `
from PIL import Image
import statistics
src=${JSON.stringify(src)}
dest=${JSON.stringify(dest)}

def is_near_white(px, thr=245):
    if len(px) == 4 and px[3] < 12: return True
    return px[0] >= thr and px[1] >= thr and px[2] >= thr

def trim_white(im, thr=245, pad=8):
    im = im.convert('RGBA'); w, h = im.size; px = im.load()
    def row_empty(y):
        return all(is_near_white(px[x, y], thr) for x in range(w))
    def col_empty(x, top, bottom):
        return all(is_near_white(px[x, y], thr) for y in range(top, bottom+1))
    top=0
    while top < h and row_empty(top): top += 1
    bottom=h-1
    while bottom > top and row_empty(bottom): bottom -= 1
    left=0
    while left < w and col_empty(left, top, bottom): left += 1
    right=w-1
    while right > left and col_empty(right, top, bottom): right -= 1
    if right-left < 8 or bottom-top < 8: return im.convert('RGB')
    left=max(0,left-pad); top=max(0,top-pad)
    right=min(w-1,right+pad); bottom=min(h-1,bottom+pad)
    return im.crop((left, top, right+1, bottom+1)).convert('RGB')

def crop_side_banner(im):
    """Remove right marketing panels (solid strip or detached label)."""
    im = im.convert('RGB'); w, h = im.size
    if w < 500 or h < 500: return im
    px = im.load()
    ys = [int(h * r) for r in (0.15, 0.3, 0.45, 0.6, 0.75, 0.9)]
    def white_ratio(x, thr=250):
        return sum(1 for y in ys if px[x,y][0]>=thr and px[x,y][1]>=thr and px[x,y][2]>=thr) / len(ys)
    def has_content(x):
        return white_ratio(x) < 0.7
    # Detached panel: bag | white gutter | panel
    x = w - 1
    while x > int(w * 0.5) and not has_content(x): x -= 1
    panel_right = x
    while x > int(w * 0.5) and has_content(x): x -= 1
    panel_left = x + 1
    while x > int(w * 0.45) and not has_content(x): x -= 1
    bag_right = x
    panel_w = panel_right - panel_left + 1
    gutter = panel_left - bag_right
    if 0.08 * w <= panel_w <= 0.4 * w and gutter >= 8:
        cut = bag_right + max(4, gutter // 2)
        return im.crop((0, 0, cut, h))
    # Attached solid-color strip (variance heuristic)
    strip_xs = []
    for x in range(w - 1, int(w * 0.55), -1):
        rs, gs, bs = [], [], []
        step = max(1, h // 80)
        for y in range(0, h, step):
            r, g, b = px[x, y]
            if r >= 245 and g >= 245 and b >= 245: continue
            rs.append(r); gs.append(g); bs.append(b)
        if len(rs) < 10: continue
        if (statistics.pstdev(rs) + statistics.pstdev(gs) + statistics.pstdev(bs)) / 3 < 28:
            strip_xs.append(x)
        else:
            break
    if len(strip_xs) >= int(w * 0.08):
        cut = min(strip_xs) - 4
        strip_w = w - cut
        if 0.08 * w <= strip_w <= 0.40 * w and cut > w * 0.45:
            return im.crop((0, 0, cut, h))
    return im

def fit_square(im, size=1200, bg=(248,250,252)):
    im=im.convert('RGB'); margin=0.04
    max_inner=int(size*(1-2*margin))
    ratio=min(max_inner/im.width, max_inner/im.height)
    nw=max(1,int(im.width*ratio)); nh=max(1,int(im.height*ratio))
    resized=im.resize((nw,nh), Image.Resampling.LANCZOS)
    canvas=Image.new('RGB',(size,size),bg)
    canvas.paste(resized, ((size-nw)//2,(size-nh)//2))
    return canvas

im=Image.open(src)
im=crop_side_banner(im)
im=trim_white(im)
im=fit_square(im, 1200)
im.save(dest, 'JPEG', quality=88, optimize=True)
print('ok')
`,
    ],
    { stdio: ["ignore", "pipe", "inherit"] },
  );
}

function guessUnit(name) {
  const m = String(name).match(/(\d+)\s*kg/i);
  if (m) return `${m[1]} kg bag`;
  if (/pack of/i.test(name)) return "pack";
  return "pack";
}

function displayName(name) {
  const n = String(name).trim();
  if (/^maharani\b/i.test(n)) return n;
  return `Maharani ${n}`;
}

async function main() {
  if (!fs.existsSync(PICKED_PATH)) {
    throw new Error(`Missing ${PICKED_PATH} — scrape collection first`);
  }
  const picked = JSON.parse(fs.readFileSync(PICKED_PATH, "utf8"));
  fs.mkdirSync(PUBLIC_DIR, { recursive: true });
  const tmpDir = "/tmp/maharani-img-raw";
  fs.mkdirSync(tmpDir, { recursive: true });

  const prepared = [];
  for (const p of picked) {
    if (!p.images?.length) {
      console.warn("No images for", p.name);
      continue;
    }
    const base = slugify(p.slug || p.name);
    const localImages = [];
    for (let i = 0; i < p.images.length; i++) {
      const url = p.images[i];
      const ext = (path.extname(new URL(url).pathname) || ".jpg")
        .toLowerCase()
        .replace(/[^a-z0-9.]/g, "");
      const raw = path.join(tmpDir, `${base}-${i}${ext || ".jpg"}`);
      const file = `${base}${i === 0 ? "" : `-${i}`}.jpg`;
      const dest = path.join(PUBLIC_DIR, file);
      try {
        if (!fs.existsSync(raw) || fs.statSync(raw).size < 1000) {
          console.log(`↓ ${p.name} img${i}`);
          download(url, raw);
        }
        toJpeg(raw, dest);
        localImages.push(`/products/maharani-rice/${file}`);
      } catch (e) {
        console.warn(`Image failed ${url}:`, e.message || e);
      }
    }
    if (!localImages.length) {
      console.warn("Skipping (no local images)", p.name);
      continue;
    }

    const sale = Number(p.price) || 0;
    const regular = Number(p.regularPrice) || sale;
    const minPrice = Math.round(Math.min(sale, regular) || sale || 1);
    const maxPrice = Math.round(Math.max(sale, regular) || minPrice);

    const descParts = [
      p.description || "",
      `Retail reference from Maharani Rice (maharanirice.in): ₹${minPrice}${
        maxPrice > minPrice ? `–₹${maxPrice}` : ""
      }.`,
      "Wholesale / bulk enquiry welcome on Karm Baba Mart.",
    ].filter(Boolean);

    prepared.push({
      name: displayName(p.name),
      description: descParts.join(" ").slice(0, 2000),
      minPrice,
      maxPrice,
      unit: guessUnit(p.name),
      minOrder: 1,
      imageUrl: localImages[0],
      images: localImages,
      tags: ["Maharani", "rice", "basmati", "India"].slice(0, 6),
      featured: /1121|Gold|Supreme|Royal|Diabetic/i.test(p.name),
    });
    console.log(`✓ ${prepared.at(-1).name} | ₹${minPrice}–${maxPrice} | ${localImages.length} img`);
  }

  if (!prepared.length) throw new Error("No products prepared");

  const prisma = new PrismaClient();
  let supplier = await prisma.supplier.findFirst({
    where: {
      OR: [
        { companyName: { equals: SUPPLIER_NAME, mode: "insensitive" } },
        { slug: SUPPLIER_SLUG },
        { companyName: { contains: "Maharani Rice", mode: "insensitive" } },
      ],
    },
  });

  const now = new Date();
  if (!supplier) {
    let slug = SUPPLIER_SLUG;
    const clash = await prisma.supplier.findFirst({ where: { slug } });
    if (clash) slug = `${SUPPLIER_SLUG}-${Date.now().toString(36)}`;

    supplier = await prisma.supplier.create({
      data: {
        companyName: SUPPLIER_NAME,
        legalName: SUPPLIER_NAME,
        slug,
        description:
          "Maharani Rice — premium basmati rice brand. Products mirrored from maharanirice.in for wholesale enquiry on Karm Baba Mart.",
        location: "India",
        country: "India",
        website: "https://maharanirice.in/",
        contactPerson: "Maharani Rice",
        contactEmail: "seller.maharani-rice@sellers.karmbaba.local",
        verificationStatus: "verified",
        verificationStep: 5,
        verified: true,
        gstVerified: false,
        verifiedAt: now,
        rating: 4.7,
        responseRate: 92,
        responseTime: "< 6h",
        mainProducts: ["Basmati Rice", "Maharani Rice"],
        certifications: ["Brand Catalog"],
        productCount: 0,
      },
    });

    await prisma.shopSubscription.create({
      data: {
        supplierId: supplier.id,
        planCode: "free",
        status: "active",
        region: "inr",
      },
    });

    const email = "seller.maharani-rice@sellers.karmbaba.local";
    const existingUser = await prisma.user.findFirst({ where: { email } });
    if (!existingUser) {
      await prisma.user.create({
        data: {
          name: SUPPLIER_NAME,
          email,
          password: null,
          role: "seller",
          company: SUPPLIER_NAME,
          supplierId: supplier.id,
          onboardingCompleted: true,
        },
      });
    } else if (!existingUser.supplierId) {
      await prisma.user.update({
        where: { id: existingUser.id },
        data: { supplierId: supplier.id, role: "seller", company: SUPPLIER_NAME },
      });
    }
    console.log(`Created supplier #${supplier.id} ${SUPPLIER_NAME}`);
  } else {
    console.log(`Using existing supplier #${supplier.id} ${supplier.companyName}`);
  }

  let category = await prisma.category.findFirst({
    where: {
      OR: [
        { slug: "agriculture" },
        { name: { contains: "Agri", mode: "insensitive" } },
      ],
    },
  });
  if (!category) {
    category = await prisma.category.create({
      data: { name: "Agriculture", slug: "agriculture" },
    });
  }

  const old = await prisma.product.findMany({
    where: { supplierId: supplier.id },
    select: { id: true, name: true },
  });
  if (old.length) {
    const ids = old.map((o) => o.id);
    await prisma.review.deleteMany({ where: { productId: { in: ids } } });
    await prisma.rfq.updateMany({
      where: { productId: { in: ids } },
      data: { productId: null },
    });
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
        images: p.images,
        inStock: true,
        featured: p.featured,
        tags: p.tags,
        rating: null,
        reviewCount: 0,
      },
    });
  }

  await prisma.supplier.update({
    where: { id: supplier.id },
    data: {
      companyName: SUPPLIER_NAME,
      productCount: prepared.length,
      mainProducts: ["Basmati Rice", "Maharani Rice", "Steam Rice"],
      description:
        "Maharani Rice supplies premium basmati varieties including 1121, Supreme, Gold Label, Royal, Brown, and diabetic-friendly rice. Catalog sourced from maharanirice.in.",
      website: "https://maharanirice.in/",
      verified: true,
      verificationStatus: "verified",
      verifiedAt: supplier.verifiedAt || now,
      country: "India",
      location: supplier.location || "India",
    },
  });

  const listed = await prisma.product.findMany({
    where: { supplierId: supplier.id },
    select: {
      id: true,
      name: true,
      minPrice: true,
      maxPrice: true,
      imageUrl: true,
      unit: true,
    },
    orderBy: { name: "asc" },
  });

  console.log(
    JSON.stringify(
      {
        ok: true,
        supplierId: supplier.id,
        supplier: SUPPLIER_NAME,
        products: listed.length,
        listed,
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
