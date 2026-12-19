/** Sample freight quotes: location slabs with domestic / international averages as fallback. */

export const KBV_DELIVERY_NAME = "Karm Baba Ventures Pvt. Ltd.";
export const KBV_DELIVERY_PROMISE = "Karm Baba Ventures Pvt Ltd will deliver ASAP";

export const DOMESTIC_AVG_PAISE = 14900; // ₹149
export const INTERNATIONAL_AVG_PAISE = 179900; // ₹1,799

export type SampleFreightQuote = {
  zone: "domestic" | "international";
  zoneLabel: string;
  amountPaise: number;
  amountLabel: string;
  basis: "location" | "average";
  country: string;
};

const INDIA_NAMES = new Set([
  "india",
  "in",
  "bharat",
  "republic of india",
]);

const MIDDLE_EAST = new Set([
  "united arab emirates",
  "uae",
  "dubai",
  "saudi arabia",
  "qatar",
  "oman",
  "kuwait",
  "bahrain",
  "iraq",
  "iran",
  "jordan",
  "yemen",
]);

const SOUTH_ASIA = new Set([
  "bangladesh",
  "nepal",
  "sri lanka",
  "bhutan",
  "maldives",
  "pakistan",
  "afghanistan",
]);

const EAST_ASIA = new Set([
  "singapore",
  "malaysia",
  "thailand",
  "indonesia",
  "vietnam",
  "philippines",
  "china",
  "hong kong",
  "japan",
  "south korea",
  "taiwan",
]);

const EUROPE = new Set([
  "united kingdom",
  "uk",
  "england",
  "germany",
  "france",
  "italy",
  "spain",
  "netherlands",
  "belgium",
  "switzerland",
  "sweden",
  "norway",
  "denmark",
  "ireland",
  "poland",
  "portugal",
  "austria",
]);

const AMERICAS = new Set([
  "united states",
  "usa",
  "us",
  "canada",
  "mexico",
  "brazil",
  "argentina",
  "chile",
]);

const AFRICA_OCEANIA = new Set([
  "australia",
  "new zealand",
  "south africa",
  "nigeria",
  "kenya",
  "egypt",
  "ghana",
  "tanzania",
  "mauritius",
]);

function norm(value: string | null | undefined): string {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

export function isIndiaCountry(country: string | null | undefined): boolean {
  const c = norm(country);
  return !c || INDIA_NAMES.has(c);
}

export function formatInrFromPaise(paise: number): string {
  const rupees = Math.round(paise) / 100;
  return `₹${rupees.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
}

export function makeSampleTrackingNumber(sampleId: number): string {
  return `KBV-SMP-${String(sampleId).padStart(6, "0")}`;
}

function indiaPincodeZone(pincode: string): { paise: number; label: string } | null {
  const pin = pincode.replace(/\D/g, "");
  if (!/^[1-9]\d{5}$/.test(pin)) return null;
  const prefix2 = pin.slice(0, 2);
  const prefix3 = pin.slice(0, 3);

  // Remote / islands / far North-East
  if (
    prefix2 === "79" ||
    prefix3 === "744" ||
    prefix3 === "682" ||
    prefix2 === "18" ||
    prefix2 === "19"
  ) {
    return { paise: 24900, label: "India remote" };
  }

  // Local NCR / Haryana / nearby
  if (["11", "12", "13", "14", "16"].includes(prefix2)) {
    return { paise: 7900, label: "India local" };
  }

  // North
  if (
    ["17", "20", "21", "22", "23", "24", "25", "26", "27", "28", "30", "31", "32", "33", "34"].includes(
      prefix2,
    )
  ) {
    return { paise: 11900, label: "India north" };
  }

  // West / central
  if (["36", "37", "38", "39", "40", "41", "42", "43", "44", "45", "46", "47", "48", "49"].includes(prefix2)) {
    return { paise: 14900, label: "India west / central" };
  }

  // Rest of India
  return { paise: 17900, label: "India rest" };
}

function internationalCountryRate(country: string): { paise: number; label: string } | null {
  const c = norm(country);
  if (!c) return null;
  if (SOUTH_ASIA.has(c)) return { paise: 89900, label: "South Asia" };
  if (MIDDLE_EAST.has(c)) return { paise: 129900, label: "Middle East" };
  if (EAST_ASIA.has(c)) return { paise: 159900, label: "East / Southeast Asia" };
  if (EUROPE.has(c)) return { paise: 199900, label: "Europe" };
  if (AMERICAS.has(c)) return { paise: 249900, label: "Americas" };
  if (AFRICA_OCEANIA.has(c)) return { paise: 229900, label: "Africa / Oceania" };
  return null;
}

function sampleGrams(quantity: number): number {
  const qty = Math.floor(quantity);
  // Legacy quotes sent 1–5 listing units; treat those as the 250 g sample pack.
  if (Number.isFinite(qty) && qty >= 1 && qty <= 5) return 250;
  if (!Number.isFinite(qty) || qty <= 0) return 250;
  return Math.max(250, Math.min(500, qty));
}

function withQuantity(basePaise: number, quantity: number, zone: "domestic" | "international"): number {
  const grams = sampleGrams(quantity);
  const extra = grams > 250 ? 1 : 0;
  const step = zone === "domestic" ? 2000 : 8000;
  return basePaise + extra * step;
}

export function quoteSampleFreight(input: {
  country?: string | null;
  state?: string | null;
  pincode?: string | null;
  quantity?: number | null;
}): SampleFreightQuote {
  const countryRaw = String(input.country || "India").trim() || "India";
  const quantity = Number(input.quantity ?? 250);
  const india = isIndiaCountry(countryRaw);

  if (india) {
    const located = indiaPincodeZone(String(input.pincode || ""));
    const base = located?.paise ?? DOMESTIC_AVG_PAISE;
    const amountPaise = withQuantity(base, quantity, "domestic");
    return {
      zone: "domestic",
      zoneLabel: located?.label ?? "India average",
      amountPaise,
      amountLabel: formatInrFromPaise(amountPaise),
      basis: located ? "location" : "average",
      country: "India",
    };
  }

  const located = internationalCountryRate(countryRaw);
  const base = located?.paise ?? INTERNATIONAL_AVG_PAISE;
  const amountPaise = withQuantity(base, quantity, "international");
  return {
    zone: "international",
    zoneLabel: located?.label ?? "International average",
    amountPaise,
    amountLabel: formatInrFromPaise(amountPaise),
    basis: located ? "location" : "average",
    country: countryRaw,
  };
}
