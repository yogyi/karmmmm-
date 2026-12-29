import { calculateCarEmi } from "./carEmi";

export type CarPriceVariant = {
  name: string;
  fuel: string;
  transmission: string;
  tag: string;
  mileage: string;
  exShowroom: number;
  registration: number;
  registrationNote: string;
  insurance: number;
  others: number;
  otherItems: { label: string; amount: number }[];
  optional: number;
  onRoad: number;
  emi: number;
};

export type CarOnRoadPrice = {
  name: string;
  city: string;
  fuel: string;
  mileage: string;
  minOnRoad: number;
  maxOnRoad: number;
  minEmi: number;
  maxEmi: number;
  variants: CarPriceVariant[];
};

type PriceFile = {
  city: string;
  models: Record<string, CarOnRoadPrice>;
};

let cache: Promise<PriceFile> | null = null;

export function carPriceKey(name: string) {
  return name
    .replace(/^New\s+/i, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function isAutomotiveProduct(product: { categoryName?: string | null; categoryId?: number | null }) {
  return product.categoryId === 7 || product.categoryName === "Automotive";
}

export function formatInrAmount(amount: number) {
  return `₹${Math.round(amount).toLocaleString("en-IN")}`;
}

export function carVariantLabel(variant: Pick<CarPriceVariant, "name" | "fuel" | "transmission">) {
  return [variant.name, variant.fuel, variant.transmission].filter(Boolean).join(" · ");
}

export function usableMileage(value?: string | null) {
  const text = (value || "").trim();
  if (!text || /undefined/i.test(text)) return "";
  return text;
}

export function mileageLabel(mileage: string, fuel: string) {
  if (/km\/charge|\bkm\b/i.test(mileage) && !/kmpl|km\/kg/i.test(mileage)) return "Range";
  if (/electric/i.test(fuel) && !/kmpl|km\/kg/i.test(mileage)) return "Range";
  return "Mileage";
}

function publishedOnRoad(variant: CarPriceVariant) {
  const charges = variant.exShowroom + variant.registration + variant.insurance + variant.others;
  const optional = Math.max(0, variant.onRoad - charges);
  return {
    optional: variant.optional || optional,
    onRoad: optional > 0 ? charges : variant.onRoad,
  };
}

function cleanPrice(record: CarOnRoadPrice): CarOnRoadPrice {
  const variants = record.variants.map((variant) => {
    const published = publishedOnRoad(variant);
    return {
      ...variant,
      mileage: usableMileage(variant.mileage),
      optional: published.optional,
      onRoad: published.onRoad,
      emi: calculateCarEmi({ price: published.onRoad }).emi,
    };
  });
  const onRoadValues = variants.map((variant) => variant.onRoad);
  const emiValues = variants.map((variant) => variant.emi).filter((emi) => emi > 0);
  return {
    ...record,
    mileage: usableMileage(record.mileage),
    minOnRoad: Math.min(...onRoadValues),
    maxOnRoad: Math.max(...onRoadValues),
    minEmi: emiValues.length ? Math.min(...emiValues) : 0,
    maxEmi: emiValues.length ? Math.max(...emiValues) : 0,
    variants,
  };
}

export function startingEmi(record: CarOnRoadPrice | null | undefined) {
  return record?.minEmi && record.minEmi > 0 ? record.minEmi : 0;
}

export function carFitsEmiBudget(record: CarOnRoadPrice | null | undefined, budget: number) {
  const emi = startingEmi(record);
  return emi > 0 && emi <= budget;
}

export function loadCarOnRoadPrices() {
  if (!cache) {
    cache = fetch("/car-onroad-prices.json")
      .then((res) => {
        if (!res.ok) throw new Error("Car price file missing");
        return res.json() as Promise<PriceFile>;
      })
      .catch((error) => {
        cache = null;
        throw error;
      });
  }
  return cache;
}

export async function getCarOnRoadPrice(productName: string) {
  const file = await loadCarOnRoadPrices();
  const record = file.models[carPriceKey(productName)];
  return record ? cleanPrice(record) : null;
}

export async function countCarsWithinEmiBudget(budget: number, productNames?: string[]) {
  const file = await loadCarOnRoadPrices();
  const records = productNames
    ? productNames.map((name) => file.models[carPriceKey(name)]).filter(Boolean)
    : Object.values(file.models);
  return records.filter((record) => carFitsEmiBudget(cleanPrice(record), budget)).length;
}
