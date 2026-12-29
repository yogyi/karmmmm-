import { carPriceKey, isAutomotiveProduct } from "./carOnRoadPrices";

export type TimeRange = [number, number];
export type DeliveryGroup = "rice" | "agri" | "textiles" | "home" | "auto_parts";
export type OverseasRegion = "gulf" | "east_africa" | "europe_uk" | "usa";

export const DELIVERY_GROUPS: { id: DeliveryGroup; label: string }[] = [
  { id: "rice", label: "Rice" },
  { id: "agri", label: "Other agri products" },
  { id: "textiles", label: "Textiles" },
  { id: "home", label: "Home, blankets & comforters" },
  { id: "auto_parts", label: "Auto parts & accessories" },
];

export const OVERSEAS_REGIONS: { id: OverseasRegion; label: string }[] = [
  { id: "gulf", label: "Gulf" },
  { id: "east_africa", label: "East Africa" },
  { id: "europe_uk", label: "Europe & UK" },
  { id: "usa", label: "USA" },
];

/** All values are in days. */
export const INDIA_SAMPLE_DAYS: Record<DeliveryGroup, TimeRange> = {
  rice: [5, 9],
  agri: [5, 10],
  textiles: [6, 12],
  home: [6, 12],
  auto_parts: [5, 8],
};

export const INDIA_BULK_DAYS: Record<DeliveryGroup, TimeRange> = {
  rice: [7, 15],
  agri: [10, 20],
  textiles: [20, 35],
  home: [15, 30],
  auto_parts: [10, 20],
};

export const OVERSEAS_SAMPLE_DAYS: Record<OverseasRegion, TimeRange> = {
  gulf: [7, 10],
  east_africa: [8, 12],
  europe_uk: [8, 14],
  usa: [9, 15],
};

/** By sea, to the destination port. */
export const OVERSEAS_BULK_DAYS: Record<OverseasRegion, Record<DeliveryGroup, TimeRange>> = {
  gulf: { rice: [19, 40], agri: [22, 45], auto_parts: [22, 45], home: [27, 55], textiles: [32, 60] },
  east_africa: { rice: [27, 50], agri: [30, 55], auto_parts: [30, 55], home: [35, 65], textiles: [40, 70] },
  europe_uk: { rice: [37, 65], agri: [40, 70], auto_parts: [40, 70], home: [45, 80], textiles: [50, 85] },
  usa: { rice: [47, 75], agri: [50, 80], auto_parts: [50, 80], home: [55, 90], textiles: [60, 95] },
};

export const HOME_TEST_DRIVE_DAYS: TimeRange = [2, 4];

const COUNTRY_REGION: Record<string, OverseasRegion> = {
  "United Arab Emirates": "gulf",
  "Saudi Arabia": "gulf",
  Qatar: "gulf",
  Oman: "gulf",
  Kuwait: "gulf",
  Bahrain: "gulf",
  Kenya: "east_africa",
  "United Kingdom": "europe_uk",
  Germany: "europe_uk",
  France: "europe_uk",
  "United States": "usa",
};

export function formatDays([min, max]: TimeRange) {
  return min === max ? `${min} days` : `${min}–${max} days`;
}

/** Long waits also show months, because "52–104 weeks" is hard to picture. */
export function formatWeeks([min, max]: TimeRange) {
  const weeks = min === max ? `${min} ${min === 1 ? "week" : "weeks"}` : `${min}–${max} weeks`;
  if (min < 13) return weeks;
  const from = Math.round(min / 4.345);
  const to = Math.round(max / 4.345);
  return `${weeks} (about ${from === to ? from : `${from}–${to}`} months)`;
}

type GroupProduct = {
  name: string;
  description?: string | null;
  tags?: string[] | null;
  categoryName?: string | null;
};

/** Cars have their own timelines, and categories outside the guide return null. */
export function deliveryGroup(product: GroupProduct): DeliveryGroup | null {
  if (product.categoryName === "Agriculture") {
    const text = [product.name, product.description, ...(product.tags ?? [])].join(" ");
    return /\brice\b|basmati/i.test(text) ? "rice" : "agri";
  }
  if (product.categoryName === "Home & Living") return "home";
  if (product.categoryName === "Textiles") {
    return /blanket|comforter|quilt/i.test(product.name) ? "home" : "textiles";
  }
  return null;
}

export function sampleDays(product: GroupProduct, country: string): TimeRange | null {
  const group = deliveryGroup(product);
  if (!group) return null;
  if (country === "India") return INDIA_SAMPLE_DAYS[group];
  const region = COUNTRY_REGION[country];
  return region ? OVERSEAS_SAMPLE_DAYS[region] : null;
}

export type CarDelivery = {
  /** Weeks, or null when the dealer has to confirm. */
  delhi: TimeRange | null;
  punjab: TimeRange | null;
  quicker?: boolean;
};

let cache: Promise<Record<string, CarDelivery>> | null = null;

export async function getCarDelivery(product: { name: string; categoryName?: string | null }) {
  if (!isAutomotiveProduct(product)) return null;
  if (!cache) {
    cache = fetch("/car-delivery-times.json")
      .then((res) => {
        if (!res.ok) throw new Error("Car delivery file missing");
        return res.json() as Promise<Record<string, CarDelivery>>;
      })
      .catch((error) => {
        cache = null;
        throw error;
      });
  }
  return (await cache)[carPriceKey(product.name)] ?? null;
}
