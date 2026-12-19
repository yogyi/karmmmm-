/** Sample freight quotes from the 19 Dec 2026 Karm Baba rice sample rate card. */

export const KBV_DELIVERY_NAME = "Karm Baba Ventures Pvt. Ltd.";
export const KBV_DELIVERY_PROMISE = "Karm Baba Ventures Pvt Ltd will deliver ASAP";

/** Rest-of-India 250 g rate, used when the domestic destination is incomplete. */
export const DOMESTIC_AVG_PAISE = 18900;
/** Mean of listed overseas 250 g express rates, used for unlisted countries. */
export const INTERNATIONAL_AVG_PAISE = 176700;

export type SampleFreightQuote = {
  zone: "domestic" | "international";
  zoneLabel: string;
  amountPaise: number;
  amountLabel: string;
  basis: "location" | "average";
  country: string;
};

type RatePair = { g250: number; g500: number; label: string };

const INDIA_NAMES = new Set(["india", "in", "bharat", "republic of india"]);

const ZONE_A: RatePair = { g250: 12900, g500: 14900, label: "Zone A · North" };
const ZONE_B: RatePair = { g250: 16900, g500: 19900, label: "Zone B · Metro cities" };
const ZONE_C: RatePair = { g250: 18900, g500: 22900, label: "Zone C · Rest of India" };
const ZONE_D: RatePair = { g250: 29900, g500: 39900, label: "Zone D · Special zone" };

const GCC: RatePair = { g250: 190000, g500: 240000, label: "UAE and GCC" };
const OTHER_ME_CA: RatePair = { g250: 200000, g500: 250000, label: "Other Middle East and Central Asia" };
const SOUTH_SE_ASIA: RatePair = { g250: 140000, g500: 180000, label: "South and South-East Asia" };
const USA_CANADA: RatePair = { g250: 150000, g500: 190000, label: "USA and Canada" };
const UK_EUROPE: RatePair = { g250: 170000, g500: 220000, label: "UK and Europe" };
const AFRICA: RatePair = { g250: 210000, g500: 270000, label: "Africa" };
const OVERSEAS_AVG: RatePair = {
  g250: INTERNATIONAL_AVG_PAISE,
  g500: 225000,
  label: "International average",
};

const GCC_COUNTRIES = new Set([
  "united arab emirates",
  "uae",
  "dubai",
  "saudi arabia",
  "oman",
  "qatar",
  "kuwait",
  "bahrain",
]);

const OTHER_ME_CA_COUNTRIES = new Set([
  "iraq",
  "iran",
  "turkey",
  "afghanistan",
  "uzbekistan",
  "kazakhstan",
  "kyrgyzstan",
  "tajikistan",
  "turkmenistan",
  "jordan",
  "yemen",
  "lebanon",
  "syria",
  "israel",
  "palestine",
]);

const SOUTH_SE_ASIA_COUNTRIES = new Set([
  "nepal",
  "bangladesh",
  "sri lanka",
  "singapore",
  "malaysia",
  "thailand",
  "indonesia",
  "vietnam",
  "philippines",
  "bhutan",
  "maldives",
  "pakistan",
  "myanmar",
  "cambodia",
  "laos",
  "china",
  "hong kong",
  "japan",
  "south korea",
  "taiwan",
]);

const USA_CANADA_COUNTRIES = new Set(["united states", "usa", "us", "canada"]);

const UK_EUROPE_COUNTRIES = new Set([
  "united kingdom",
  "uk",
  "england",
  "scotland",
  "wales",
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
  "finland",
  "greece",
  "czech republic",
  "romania",
  "hungary",
]);

const AFRICA_COUNTRIES = new Set([
  "south africa",
  "nigeria",
  "kenya",
  "egypt",
  "ghana",
  "tanzania",
  "mauritius",
  "morocco",
  "ethiopia",
  "uganda",
  "algeria",
  "tunisia",
]);

const ZONE_A_STATES = new Set([
  "delhi",
  "nct of delhi",
  "new delhi",
  "haryana",
  "punjab",
  "chandigarh",
  "himachal pradesh",
  "himachal",
  "uttarakhand",
  "uttaranchal",
]);

const ZONE_D_STATES = new Set([
  "jammu and kashmir",
  "jammu & kashmir",
  "jammu kashmir",
  "ladakh",
  "andaman and nicobar",
  "andaman and nicobar islands",
  "andaman",
  "lakshadweep",
  "arunachal pradesh",
  "assam",
  "manipur",
  "meghalaya",
  "mizoram",
  "nagaland",
  "sikkim",
  "tripura",
]);

const METRO_CITIES = new Set([
  "mumbai",
  "bombay",
  "bengaluru",
  "bangalore",
  "hyderabad",
  "chennai",
  "madras",
  "kolkata",
  "calcutta",
  "ahmedabad",
  "amdavad",
  "pune",
  "poona",
]);

const METRO_PIN_PREFIXES = ["400", "411", "380", "500", "560", "600", "700"];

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

function sampleGrams(quantity: number): number {
  const qty = Math.floor(quantity);
  if (Number.isFinite(qty) && qty >= 1 && qty <= 5) return 250;
  if (!Number.isFinite(qty) || qty <= 0) return 250;
  return Math.max(250, Math.min(500, qty));
}

function rateForGrams(pair: RatePair, quantity: number): number {
  const grams = sampleGrams(quantity);
  if (grams <= 250) return pair.g250;
  if (grams >= 500) return pair.g500;
  const mix = pair.g250 + ((pair.g500 - pair.g250) * (grams - 250)) / 250;
  return Math.round(mix / 100) * 100;
}

function indiaPin(pincode: string): string | null {
  const pin = pincode.replace(/\D/g, "");
  return /^[1-9]\d{5}$/.test(pin) ? pin : null;
}

function isLakshadweepPin(pin: string): boolean {
  const n = Number(pin);
  return n >= 682551 && n <= 682559;
}

function isWesternUpPin(pin: string): boolean {
  const prefix3 = pin.slice(0, 3);
  return ["201", "202", "203", "244", "245", "247", "250", "251"].includes(prefix3);
}

function isSpecialPin(pin: string): boolean {
  const prefix2 = pin.slice(0, 2);
  const prefix3 = pin.slice(0, 3);
  return (
    prefix2 === "18" ||
    prefix2 === "19" ||
    prefix2 === "78" ||
    prefix2 === "79" ||
    prefix3 === "744" ||
    isLakshadweepPin(pin)
  );
}

function isMetroPin(pin: string): boolean {
  return METRO_PIN_PREFIXES.includes(pin.slice(0, 3));
}

function isNorthPin(pin: string): boolean {
  const prefix2 = pin.slice(0, 2);
  return (
    ["11", "12", "13", "14", "15", "16", "17", "26"].includes(prefix2) ||
    isWesternUpPin(pin) ||
    prefix2 === "24" ||
    prefix2 === "25"
  );
}

function indiaZone(input: {
  state?: string | null;
  city?: string | null;
  pincode?: string | null;
}): { pair: RatePair; basis: "location" | "average" } {
  const state = norm(input.state);
  const city = norm(input.city);
  const pin = indiaPin(String(input.pincode || ""));

  if ((pin && isSpecialPin(pin)) || ZONE_D_STATES.has(state)) {
    return { pair: ZONE_D, basis: "location" };
  }
  if ((pin && isMetroPin(pin)) || METRO_CITIES.has(city)) {
    return { pair: ZONE_B, basis: "location" };
  }
  if (ZONE_A_STATES.has(state) || (state === "uttar pradesh" && pin && isWesternUpPin(pin))) {
    return { pair: ZONE_A, basis: "location" };
  }
  if (pin && isNorthPin(pin) && !state) {
    return { pair: ZONE_A, basis: "location" };
  }
  if (pin && isNorthPin(pin) && state !== "uttar pradesh") {
    return { pair: ZONE_A, basis: "location" };
  }
  if (state || pin) {
    return { pair: ZONE_C, basis: "location" };
  }
  return { pair: ZONE_C, basis: "average" };
}

function internationalCountryRate(country: string): RatePair | null {
  const c = norm(country);
  if (!c) return null;
  if (GCC_COUNTRIES.has(c)) return GCC;
  if (OTHER_ME_CA_COUNTRIES.has(c)) return OTHER_ME_CA;
  if (SOUTH_SE_ASIA_COUNTRIES.has(c)) return SOUTH_SE_ASIA;
  if (USA_CANADA_COUNTRIES.has(c)) return USA_CANADA;
  if (UK_EUROPE_COUNTRIES.has(c)) return UK_EUROPE;
  if (AFRICA_COUNTRIES.has(c)) return AFRICA;
  return null;
}

export function quoteSampleFreight(input: {
  country?: string | null;
  state?: string | null;
  city?: string | null;
  pincode?: string | null;
  quantity?: number | null;
}): SampleFreightQuote {
  const countryRaw = String(input.country || "India").trim() || "India";
  const quantity = Number(input.quantity ?? 250);
  const india = isIndiaCountry(countryRaw);

  if (india) {
    const located = indiaZone({
      state: input.state,
      city: input.city,
      pincode: input.pincode,
    });
    const amountPaise = rateForGrams(located.pair, quantity);
    return {
      zone: "domestic",
      zoneLabel: located.pair.label,
      amountPaise,
      amountLabel: formatInrFromPaise(amountPaise),
      basis: located.basis,
      country: "India",
    };
  }

  const located = internationalCountryRate(countryRaw);
  const pair = located ?? OVERSEAS_AVG;
  const amountPaise = rateForGrams(pair, quantity);
  return {
    zone: "international",
    zoneLabel: pair.label,
    amountPaise,
    amountLabel: formatInrFromPaise(amountPaise),
    basis: located ? "location" : "average",
    country: countryRaw,
  };
}
