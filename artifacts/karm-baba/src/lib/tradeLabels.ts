import { isAutomotiveProduct } from "./carOnRoadPrices";

/** Automotive listings use fleet enquiries and dealer visits; other categories use bulk orders and factory visits. */
export const AUTOMOTIVE_PARAM = "category=automotive";

export function isAutomotiveSearch(search: URLSearchParams) {
  return search.get("category") === "automotive";
}

export const DEALER_VISIT_PURPOSE_LABEL: Record<string, string> = {
  vehicle_inspection: "Vehicle inspection",
  test_drive: "Test drive",
  fleet_discussion: "Fleet discussion",
  price_negotiation: "Price negotiation",
  finance_paperwork: "Finance and paperwork",
};

export const FACTORY_VISIT_PURPOSE_LABEL: Record<string, string> = {
  plant_inspection: "Plant inspection",
  quality_audit: "Quality audit",
  sample_review: "Sample review",
  bulk_negotiation: "Bulk negotiation",
  production_capacity: "Production capacity",
};

export function visitPurposeLabel(purpose: string) {
  return DEALER_VISIT_PURPOSE_LABEL[purpose] ?? FACTORY_VISIT_PURPOSE_LABEL[purpose] ?? purpose;
}

export function isFleetEnquiry(row: { categoryName: string | null }) {
  return isAutomotiveProduct(row);
}

export function isDealerVisit(row: { purpose: string }) {
  return row.purpose in DEALER_VISIT_PURPOSE_LABEL;
}

export function bulkLabel(automotive: boolean) {
  return automotive ? "Fleet enquiry" : "Bulk order";
}

export function visitLabel(automotive: boolean) {
  return automotive ? "Dealer visit" : "Factory visit";
}

export function quantityLabel(row: { quantity: number; unit: string; categoryName: string | null }) {
  if (!isFleetEnquiry(row)) return `${row.quantity} ${row.unit}`;
  return `${row.quantity} ${row.quantity === 1 ? "vehicle" : "vehicles"}`;
}
