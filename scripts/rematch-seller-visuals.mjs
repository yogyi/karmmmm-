/**
 * Rematch seeded (and logo-less) sellers with:
 * - industry inferred from company name
 * - unique thematic DP + cover (Unsplash, locked to supplier id)
 * - natural ratings / review mix (not stuck on 4.0)
 *
 *   node --env-file=.env scripts/rematch-seller-visuals.mjs
 */
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const require = createRequire(path.join(root, "lib/db/package.json"));
const { PrismaClient } = require("@prisma/client");

/** @typedef {{ id: string, photos: string[], products: string[], bios: Function[], certs: string[][] }} Industry */

/** Curated Unsplash photo IDs — thematic + CDN-stable */
const PHOTOS = {
  food: [
    "1504674900247-0877df9cc836", "1546069901-ba9599a7e63c", "1567620905732-2d1ec7ab7445",
    "1512621776951-a57141f2eefd", "1498837167922-ddd27525d352", "1555939594-58d7cb561ad1",
    "1565299624946-b28f40a0ae38", "1476224203421-9ac39bcb3327", "1506368249639-73a05d4f4fba",
    "1414235077428-338989a2e8c0", "1556910103-1c0279a5debf", "1574484284002-952d92456975",
    "1601050690597-df0568f70950", "1596040033229-a9821f5cffe8", "1536304993881-ff6e9eefa2a6",
    "1615485290382-441e4d049cb5", "1563379926898-05f4575a45d8", "1482049016688-2d3e1b311543",
    "1505576391880-b3f9d713dc4f", "1540189549336-e9fbabd60b3e", "1550985546-57be0e814894",
    "1563379091339-03b21ab4a41f", "1576045057995-568f588f82fb", "1455619452474-d2be8b1e70cd",
    "1467003909585-2f8a7bd13bb4", "1516685018646-4470ce5209cd", "1547592180-85f173990554",
    "1608038226702-0f1c0b0a0a01", "1596797038530-2c107229654b", "1586201375761-83865001e31c",
  ],
  textile: [
    "1558171813-4c088753af8f", "1523381210434-271e8be1f32e", "1489987707025-afc232f7ea0f",
    "1441986300917-64674bd600d8", "1490481651871-ab68de25d43d", "1558618666-fcd25c85f82e",
    "1617038260897-41a1f14a8ca0", "1582735689369-4fe89db7110c", "1576566588028-4147f3842f27",
    "1620799140408-edc6dcb6d633", "1516762689617-e1cffcef479d", "1469334031218-e382a71b716b",
    "1503342217505-b0a15ec3261c", "1562157873-818bc0726f68", "1571945153237-4929e783af65",
    "1583743814966-8936f5b7be1a", "1596755094514-f87e34085b2c", "1602810316693-3667ba139190",
    "1618354691373-d851c5c3a990", "1621184455862-c163dfb30e0f", "1558769132-cb1aea458c5e",
    "1594938298603-c8148c4dae35", "1601924999985-f048e3d7b7f2", "1520006403909-838d6b92c22e",
  ],
  flooring: [
    "1615874959474-d609969a20ed", "1586023492125-27b2c045efd7", "1560185007-cde436f6a4d0",
    "1600210492486-724fe5c67fb0", "1600607687939-ce8a6c25118c", "1600566753190-17f0baa2a6c3",
    "1600585154340-be6161a56a0c", "1600047509807-ba8f99d2cdde", "1598928506311-c55ded91a20c",
    "1631679706909-1844bbd07221", "1618221195710-dd6b41faaea6", "1616486338812-3dadae4b4ace",
    "1600210492493-0946911123ea", "1493666438817-866a91353ca9", "1556912173-46c336c7fd55",
    "1581854715960-253c2c90e69a", "1600585154526-990dced4db0d", "1560184897-ae74f2a7f2b0",
  ],
  furniture: [
    "1555041469-a586c61ea9bc", "1493666438817-866a91353ca9", "1586023492125-27b2c045efd7",
    "1567538096630-e0c55ce6048f", "1616486338812-3dadae4b4ace", "1631679706909-1844bbd07221",
    "1618221195710-dd6b41faaea6", "1556228453-efd6c1ff04f6", "1615876232810-54b3093c5f0f",
    "1595428774221-ef5f6dba4e4f", "1505693416388-ac5ce068fe85", "1524758631624-e2822e304c36",
    "1538688525198-9b88f6f53126", "1540574163026-643ea20ade25", "1567016432779-094069958ea5",
    "1615874959474-d609969a20ed", "1497366216548-37526070297c", "1497366811353-6870744d04b2",
  ],
  electronics: [
    "1518770660439-4636190af475", "1550745165-9bc0b252726f", "1519389950473-47ba0277781c",
    "1563986768609-322da13575f3", "1581092160562-40aa08e78837", "1591799264318-7e6ef8ddb7ea",
    "1550009158-9ebf69173e03", "1573164713714-d95e436ab8d6", "1498049794561-7780e7231661",
    "1555661530-68c8e1729290", "1593640408182-31c70c8268f5", "1601524909162-ae8725290836",
    "1611078489935-0cb964de46d6", "1620712943543-bcc4688e7485", "1633356122544-f134324a6cee",
    "1517077304055-6d5c4c4a0a0a", "1588508069361-99ed9c0e7aea", "1550751827-4bd374c3f58b",
  ],
  medical: [
    "1576091160399-112ba8d25d1d", "1584820927498-cfe5211fd8bf", "1579684385127-1ef15d508118",
    "1581594693702-fbdc51b2763b", "1585435557343-3b092031a831", "1587854692152-cbe660dbcc88",
    "1576091160550-2173dba999ef", "1530497610245-94d3c16cda28", "1581056771107-24ca5f033842",
    "1579154204601-01588f351e67", "1584308666744-24d5c474f2ae", "1631815588090-d4bfec5b1ccb",
    "1666214280557-f1b5022eb634", "1582719471384-894fbb16e074", "1579684385127-1ef15d508118",
    "1516549655169-df83a0774514", "1576091160550-2173dba999ef", "1607616013951-0a0a0a0a0a01",
  ],
  auto: [
    "1492144534655-ae79c964c9d7", "1503376780353-7e6692767b70", "1494976388531-d1058494cdd8",
    "1549317661-bd32c8ce0db2", "1511919884226-fd3cad546d65", "1542362567-b07e5437cfa1",
    "1552519507-da3b142c6e3d", "1563720223185-11003d516935", "1605559424843-9e4c228bf1c2",
    "1619642751034-765dfdf7c58e", "1493238796680-ce022e38f0cd", "1486262715619-67b86eacbf67",
    "1492144534655-ae79c964c9d7", "1502877338531-0a0a0a0a0a01", "1558618666-fcd25c85cd3e",
  ],
  steel: [
    "1504328345606-18bbc8c9d7d1", "1565793298595-6a879b1d9592", "1581094794329-c8112a89af12",
    "1581092160562-40aa08e78837", "1565008447742-df7b29f5a1ee", "1581092918056-0c4c3acd3789",
    "1581092160607-ee22621b69ad", "1581094271901-8022df4466f9", "1504917590109-5cdbdc0a0a01",
    "1581093458791-9d42e3c0a001", "1513828586688-2da0e0e0a001", "1611273426858-450d8e3c9f01",
  ],
  chemical: [
    "1532187863486-abf9dbad1b69", "1581093588401-fbb62a02f120", "1582719471384-894fbb16e074",
    "1576086213369-97a306d36557", "1628595351029-c2bf9250770a", "1603126857599-f6e157fa2fe6",
    "1532094349884-543bc08b1590", "1559757148-5c350d0d3c56", "1581094271901-8022df4466f9",
    "1582719470254-802909a0b001", "1616401788630-0a0a0a0a0a01", "1532187863486-abf9dbad1b69",
  ],
  restaurant: [
    "1414235077428-338989a2e8c0", "1559339352-11d035aa65de", "1517248135467-4c7edcad34c4",
    "1555396273-367ea4eb4db5", "1466978913421-bad12350728b", "1556910103-1c0279a5debf",
    "1577219491135-ce391730fb2c", "1600565193348-f74bd3c7ccdf", "1560624052-449f5ddde068",
    "1550961851-0a0a0a0a0a01", "1414235077428-338989a2e8c0", "1559339352-11d035aa65de",
  ],
  trading: [
    "1586528116311-ad8dd3c8310d", "1566576912321-d58ddd7a6088", "1494412574643-ff11b0a5c1c3",
    "1587293852726-70cdb56c2866", "1441986300917-64674bd600d8", "1553413077-190dd305871c",
    "1578574577310-b2a0a0a0a001", "1566576719-0a0a0a0a0a01", "1605745340-97c81a0a0a01",
    "1586528116311-ad8dd3c8310d", "1494412574643-ff11b0a5c1c3", "1553413077-190dd305871c",
    "1587293852726-70cdb56c2866", "1441986300917-64674bd600d8", "1566576912321-d58ddd7a6088",
  ],
};

/** Drop any placeholder / obviously fake IDs that slipped in */
for (const key of Object.keys(PHOTOS)) {
  PHOTOS[key] = [...new Set(PHOTOS[key])].filter(
    (id) => id.length > 20 && !/0a0a0a|0b0b0b|0e0a0a|0a0a01/.test(id),
  );
}

/** @type {Industry[]} */
const INDUSTRIES = [
  {
    id: "food",
    photos: PHOTOS.food,
    products: ["Rice", "Spices", "Pulses", "Edible Oils", "FMCG"],
    certs: [["FSSAI", "APEDA"], ["HACCP", "ISO 22000"], ["FSSAI"], ["APEDA", "Export House"]],
    bios: [
      (n, loc, y) => `${n} supplies food commodities from ${loc} — rice, spices and staples for wholesale buyers (${y}+ yrs).`,
      (n, loc, y) => `Food trading house in ${loc}. ${n} focuses on bulk FMCG and agri staples with ${y} years in the trade.`,
    ],
  },
  {
    id: "textile",
    photos: PHOTOS.textile,
    products: ["Cotton Fabric", "Yarn", "Garments", "Home Textiles"],
    certs: [["GOTS", "OEKO-TEX"], ["ISO 9001"], ["GOTS"], ["Export House"]],
    bios: [
      (n, loc, y) => `${n} is a textile supplier out of ${loc}, dealing in fabrics and garments for ${y}+ years.`,
      (n, loc, y) => `From ${loc}, ${n} wholesales cotton, yarn and apparel fabrics to domestic and export buyers.`,
    ],
  },
  {
    id: "flooring",
    photos: PHOTOS.flooring,
    products: ["Carpets", "Flooring", "Rugs", "Interior Finishes"],
    certs: [["ISO 9001"], ["CE"], ["Export House"], []],
    bios: [
      (n, loc, y) => `${n} specialises in carpets and flooring for projects across ${loc} (${y} years).`,
      (n, loc, y) => `Interior flooring supplier — ${n} (${loc}) — rugs, carpets and finishes for hospitality & residential.`,
    ],
  },
  {
    id: "furniture",
    photos: PHOTOS.furniture,
    products: ["Furniture", "Sofas", "Office Fit-outs", "Home Furnishings"],
    certs: [["ISO 9001"], ["Export House"], ["CE"], []],
    bios: [
      (n, loc, y) => `${n} manufactures and trades furniture from ${loc}, serving retailers and fit-out contractors for ${y}+ years.`,
    ],
  },
  {
    id: "electronics",
    photos: PHOTOS.electronics,
    products: ["LED Lighting", "Electrical Parts", "Cables", "Drivers"],
    certs: [["BIS", "CE"], ["CE", "RoHS"], ["ISO 9001"], ["BIS"]],
    bios: [
      (n, loc, y) => `${n} (${loc}) supplies LED and electrical components to contractors and distributors — ${y} years active.`,
    ],
  },
  {
    id: "medical",
    photos: PHOTOS.medical,
    products: ["Medical Supplies", "PPE", "Consumables", "Hospital Goods"],
    certs: [["ISO 13485"], ["CDSCO"], ["ISO 9001", "ISO 13485"], []],
    bios: [
      (n, loc, y) => `${n} provides medical and PPE wholesale from ${loc} with ${y}+ years serving clinics and distributors.`,
    ],
  },
  {
    id: "auto",
    photos: PHOTOS.auto,
    products: ["Auto Parts", "Spare Parts", "Lubricants"],
    certs: [["ISO 9001"], ["CE"], []],
    bios: [
      (n, loc, y) => `${n} is an auto-parts wholesaler in ${loc}, stocking spares for workshops and fleets (${y} yrs).`,
    ],
  },
  {
    id: "steel",
    photos: PHOTOS.steel,
    products: ["Steel", "Hardware", "Metals", "Fasteners"],
    certs: [["ISO 9001"], ["ISO 9001", "ISO 14001"], ["Export House"]],
    bios: [
      (n, loc, y) => `${n} deals in steel and industrial hardware from ${loc} — ${y}+ years supplying fabricators.`,
    ],
  },
  {
    id: "chemical",
    photos: PHOTOS.chemical,
    products: ["Chemicals", "Paints", "Polymers", "Solvents"],
    certs: [["ISO 9001"], ["ISO 14001"], []],
    bios: [
      (n, loc, y) => `${n} (${loc}) trades industrial chemicals and polymers for manufacturers — active ${y} years.`,
    ],
  },
  {
    id: "restaurant",
    photos: PHOTOS.restaurant,
    products: ["HORECA Supplies", "Kitchen Equipment", "Food Service"],
    certs: [["FSSAI"], ["ISO 22000"], []],
    bios: [
      (n, loc, y) => `${n} supports restaurants and catering groups in ${loc} with HORECA supplies (${y} yrs).`,
    ],
  },
  {
    id: "trading",
    photos: PHOTOS.trading,
    products: ["General Trading", "Import Goods", "Wholesale Merchandise"],
    certs: [["Export House"], ["ISO 9001"], [], ["KYC Verified"]],
    bios: [
      (n, loc, y) => `${n} is a general trading company in ${loc}, sourcing and supplying wholesale merchandise for ${y}+ years.`,
      (n, loc, y) => `Import–export trader based in ${loc}. ${n} moves bulk merchandise for regional distributors (${y} yrs).`,
    ],
  },
];

const NAME_RULES = [
  // Specific industries first — never match on LLC/Ltd/Pvt alone
  { re: /restaurant|cafe|hotel|hospitality|horeca|cater|grill/i, id: "restaurant" },
  { re: /carpet|floor(?:ing)?|rug|vinyl|laminate|berry\s*floor/i, id: "flooring" },
  { re: /furniture|furnish|sofa|interior|decor(?!ative)/i, id: "furniture" },
  { re: /textile|fabric|garment|cotton|yarn|apparel|cloth|linen|silk|fashion|wear|weaver|tailor/i, id: "textile" },
  { re: /led|electr|light(?:ing)?|cable|wire|pcb|electronic|solar|battery|tech\b|digital/i, id: "electronics" },
  { re: /pharma|medic(?:al|ine)?|surgical|ppe|glove|health|hospital|clinic|dental/i, id: "medical" },
  { re: /auto|spare|tyre|tire|motor|vehicle|garage|bike/i, id: "auto" },
  { re: /steel|metal|alloy|hardware|iron|pipe|aluminium|aluminum|cnc|machin|fabricat/i, id: "steel" },
  { re: /chem(?:ical)?|paint|plastic|polymer|solvent|resin|\bink\b/i, id: "chemical" },
  { re: /food|rice|spice|grain|agro|dairy|fmcg|grocery|beverage|oil|pulse|atta|flour|meat|seafood|fruit|vegetable|nadec|lezzet|chutney|sugar|tea|coffee|snack|bakery|wheat|maize|corn|kitchen/i, id: "food" },
  { re: /import|export|commerce|merchant|distrib|wholesale|shipping|logistics|cargo|\btrad(?:e|ing|er)?\b/i, id: "trading" },
];

const REVIEWER_FIRST = [
  "Aisha", "Rahul", "Omar", "Priya", "Daniel", "Fatima", "Arjun", "Sara",
  "James", "Meera", "Hassan", "Nina", "Vikram", "Layla", "Sofia", "Imran",
  "Elena", "Karan", "Nora", "Youssef", "Ananya", "Marcus", "Hana", "Dev",
  "Ravi", "Leila", "Tom", "Zara", "Kabir", "Maya",
];
const REVIEWER_LAST = [
  "Khan", "Patel", "Sharma", "Ali", "Singh", "Garcia", "Ahmed", "Nair",
  "Brown", "Hassan", "Mishra", "Costa", "Miller", "Das", "Iqbal", "Fernandez",
  "Chen", "Rodriguez", "Kapoor", "Mensah",
];

const RESPONSE_TIMES = ["< 1h", "< 2h", "< 3h", "< 4h", "< 6h", "< 12h", "Same day"];
const EMPLOYEE_BUCKETS = ["1-10", "11-50", "51-200", "201-500", "501-1000"];

/** Weighted stars — marketplace skew high, not flat 4.0 */
const STAR_WEIGHTS = [
  [5, 38],
  [4, 32],
  [3, 18],
  [2, 8],
  [1, 4],
];

function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function pick(arr, h) {
  if (!arr || arr.length === 0) return null;
  return arr[Math.abs(h) % arr.length];
}

function weightedStar(h) {
  const total = STAR_WEIGHTS.reduce((s, [, w]) => s + w, 0);
  let r = h % total;
  for (const [star, w] of STAR_WEIGHTS) {
    if (r < w) return star;
    r -= w;
  }
  return 4;
}

function industryFor(name) {
  for (const rule of NAME_RULES) {
    if (rule.re.test(name)) {
      return INDUSTRIES.find((i) => i.id === rule.id) || INDUSTRIES[INDUSTRIES.length - 1];
    }
  }
  return INDUSTRIES.find((i) => i.id === "trading");
}

function monogram(name) {
  const parts = name.replace(/[^a-zA-Z0-9\s]/g, " ").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "KB";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

const INDUSTRY_TAGS = {
  food: "food,spices,grocery,market",
  textile: "textile,fabric,cotton,garment",
  flooring: "carpet,floor,rug,interior",
  furniture: "furniture,sofa,interior,wood",
  electronics: "electronics,circuit,led,technology",
  medical: "medical,hospital,pharmacy,healthcare",
  auto: "automotive,car,engine,garage",
  steel: "steel,metal,factory,industrial",
  chemical: "chemical,laboratory,industry,paint",
  restaurant: "restaurant,kitchen,chef,hospitality",
  trading: "warehouse,shipping,cargo,logistics",
};

function unsplash(photoId, w, h, seed) {
  return `https://images.unsplash.com/photo-${photoId}?auto=format&fit=crop&w=${w}&h=${h}&q=80&sig=${seed}`;
}

function photoPick(industry, supplierId, salt) {
  const pool = industry.photos?.length ? industry.photos : PHOTOS.trading;
  const h = hash(`${supplierId}|${salt}|${industry.id}`);
  return pool[h % pool.length];
}

/** Unique Picsum /id/N — call sites should prefer scripts/fix-broken-logos.mjs for 1:1 assignment */
function logoUrl(_industry, id) {
  const n = 10 + ((Number(id) * 17) % 900);
  return `https://picsum.photos/id/${n}/256/256`;
}

function coverUrl(_industry, id) {
  const n = 10 + ((Number(id) * 31 + 400) % 900);
  return `https://picsum.photos/id/${n}/1200/480`;
}

/** Initials fallback for user avatar / broken image */
function logoFallback(company, id) {
  const colors = [
    "FF7A00", "0F766E", "1D4ED8", "B45309", "7C3AED", "BE123C",
    "0369A1", "15803D", "C2410C", "4F46E5", "0E7490", "A16207",
    "9F1239", "115E59", "1E3A8A", "854D0E", "6B21A8", "9A3412",
  ];
  const bg = colors[id % colors.length];
  const name = encodeURIComponent(monogram(company) || `S${id}`);
  return `https://ui-avatars.com/api/?name=${name}&background=${bg}&color=fff&size=256&bold=true&format=png&rounded=false`;
}

function reviewerName(h) {
  return `${pick(REVIEWER_FIRST, h)} ${pick(REVIEWER_LAST, hash(`ln:${h}`))}`;
}

function daysAgo(n) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  d.setHours(10 + (n % 8), n % 60, 0, 0);
  return d;
}

const REVIEW_LINES = {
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
  1: [
    "Hard to get updates; had to escalate for a reply.",
  ],
};

async function main() {
  const prisma = new PrismaClient();

  const suppliers = await prisma.supplier.findMany({
    where: {
      OR: [
        { logoUrl: null },
        { logoUrl: "" },
        { logoUrl: { contains: "dicebear.com" } },
        { logoUrl: { contains: "ui-avatars.com" } },
        { logoUrl: { contains: "loremflickr.com" } },
        { logoUrl: { contains: "images.unsplash.com" } },
        { users: { some: { email: { endsWith: "@sellers.karmbaba.local" } } } },
      ],
    },
    include: { users: { take: 1, select: { id: true, name: true } } },
    orderBy: { id: "asc" },
  });

  console.log(`Rematching visuals for ${suppliers.length} suppliers…`);
  console.log(
    "Photo pools:",
    Object.fromEntries(INDUSTRIES.map((i) => [i.id, i.photos.length])),
  );

  const ids = suppliers.map((s) => s.id);
  if (ids.length) {
    const del = await prisma.review.deleteMany({ where: { supplierId: { in: ids } } });
    console.log(`Cleared ${del.count} old reviews`);
  }

  let updated = 0;
  let reviewsCreated = 0;

  for (const s of suppliers) {
    const h = hash(`${s.id}:${s.companyName}`);
    const industry = industryFor(s.companyName);
    const loc = s.location || s.country || "India";
    const yrs = 4 + (h % 26);
    const products = industry.products.slice(0, 2 + (h % 3));
    const bioFn = pick(industry.bios, h);
    const description = bioFn(s.companyName, loc, yrs);
    const certs = pick(industry.certs, h >> 2);
    const employees = pick(EMPLOYEE_BUCKETS, h >> 3);
    const responseTime = pick(RESPONSE_TIMES, h >> 4);
    const responseRate = 78 + (h % 21);

    const logo = logoUrl(industry, s.id, s.companyName);
    const cover = coverUrl(industry, s.id, s.companyName);

    // 6–32 reviews so averages vary naturally (not stuck on 4.0)
    const reviewN = 6 + (h % 27);
    const reviewRows = [];
    let sum = 0;
    for (let i = 0; i < reviewN; i++) {
      const rh = hash(`${s.id}|rev|${i}|${s.companyName}`);
      const rating = weightedStar(rh);
      sum += rating;
      const lines = REVIEW_LINES[rating];
      const comment = pick(lines, rh >> 2);
      reviewRows.push({
        supplierId: s.id,
        reviewerName: reviewerName(rh),
        rating,
        comment,
        createdAt: daysAgo(5 + ((rh % 500) + i * 3)),
      });
    }
    const avg = Math.round((sum / reviewN) * 10) / 10;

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
        employeeCount: employees,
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
        data: {
          avatarUrl: logoFallback(user.name || s.companyName, s.id),
        },
      });
    }

    updated++;
    if (updated % 50 === 0) console.log(`… ${updated}/${suppliers.length}`);
  }

  const stillMissing = await prisma.supplier.findMany({
    where: { OR: [{ logoUrl: null }, { logoUrl: "" }] },
    select: { id: true, companyName: true },
  });
  for (const s of stillMissing) {
    const industry = industryFor(s.companyName);
    await prisma.supplier.update({
      where: { id: s.id },
      data: {
        logoUrl: logoUrl(industry, s.id),
        coverUrl: coverUrl(industry, s.id),
        shareImageUrl: coverUrl(industry, s.id),
      },
    });
  }

  // Prefer fix-broken-logos.mjs after rematch for guaranteed 1:1 unique DPs

  const rated = await prisma.supplier.findMany({
    where: { id: { in: ids } },
    select: { rating: true },
  });
  const ratingBuckets = {};
  for (const row of rated) {
    const key = Number(row.rating).toFixed(1);
    ratingBuckets[key] = (ratingBuckets[key] || 0) + 1;
  }

  const sample = await prisma.supplier.findMany({
    where: { id: { in: ids.slice(0, 8) } },
    select: {
      id: true,
      companyName: true,
      logoUrl: true,
      coverUrl: true,
      rating: true,
      reviewCount: true,
      mainProducts: true,
      description: true,
    },
  });

  const topRatings = Object.entries(ratingBuckets)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12);

  console.log(
    JSON.stringify(
      {
        ok: true,
        updated,
        reviewsCreated,
        filledMissingLogos: stillMissing.length,
        topRatings,
        sample,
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
