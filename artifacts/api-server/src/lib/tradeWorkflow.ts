export const BULK_ORDER_STATUSES = [
  "submitted",
  "quoted",
  "confirmed",
  "completed",
  "declined",
  "cancelled",
] as const;

export type BulkOrderStatus = (typeof BULK_ORDER_STATUSES)[number];

export const FACTORY_VISIT_STATUSES = [
  "requested",
  "confirmed",
  "completed",
  "declined",
  "cancelled",
] as const;

export type FactoryVisitStatus = (typeof FACTORY_VISIT_STATUSES)[number];

export const FACTORY_VISIT_PURPOSES = [
  "quality_audit",
  "sample_review",
  "bulk_negotiation",
  "production_capacity",
  "plant_inspection",
  // Dealer visits (automotive)
  "vehicle_inspection",
  "test_drive",
  "fleet_discussion",
  "price_negotiation",
  "finance_paperwork",
] as const;

export type FactoryVisitPurpose = (typeof FACTORY_VISIT_PURPOSES)[number];

export function isFactoryVisitPurpose(value: string): value is FactoryVisitPurpose {
  return (FACTORY_VISIT_PURPOSES as readonly string[]).includes(value);
}

export function parsePositiveInt(value: unknown): number | null {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return null;
  const i = Math.floor(n);
  return i > 0 ? i : null;
}

export function parseOptionalMoney(value: unknown): number | null | undefined {
  if (value == null || value === "") return null;
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n) || n < 0) return undefined;
  return Math.round(n * 100) / 100;
}

export function parseDateOnly(value: unknown): Date | null {
  if (typeof value !== "string") return null;
  const raw = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
  const date = new Date(`${raw}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function todayUtcDate(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

export function normalizeContactPhone(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const digits = value.replace(/[^\d+]/g, "");
  const compact = digits.startsWith("+") ? `+${digits.slice(1).replace(/\D/g, "")}` : digits.replace(/\D/g, "");
  const national = compact.startsWith("+") ? compact.slice(1) : compact;
  if (national.length < 8 || national.length > 15) return null;
  return compact.startsWith("+") ? compact : national;
}

export function canBuyerCancelBulk(status: string): boolean {
  return status === "submitted" || status === "quoted";
}

export function canSellerQuoteBulk(status: string): boolean {
  return status === "submitted";
}

export function canBuyerConfirmBulk(status: string): boolean {
  return status === "quoted";
}

export function canSellerDeclineBulk(status: string): boolean {
  return status === "submitted" || status === "quoted";
}

export function canSellerCompleteBulk(status: string): boolean {
  return status === "confirmed";
}

export function canBuyerCancelVisit(status: string): boolean {
  return status === "requested" || status === "confirmed";
}

export function canSellerConfirmVisit(status: string): boolean {
  return status === "requested";
}

export function canSellerDeclineVisit(status: string): boolean {
  return status === "requested" || status === "confirmed";
}

export function canSellerCompleteVisit(status: string): boolean {
  return status === "confirmed";
}

export function buyerDisplayName(
  dbUser: { name: string | null; company: string | null },
  fallback?: string,
): string {
  const placeholderNames = new Set(["buyer", "seller", "user", "admin", ""]);
  const fromProfile = (dbUser.name ?? "").trim();
  const fromForm = (fallback ?? "").trim();
  const fromCompany = (dbUser.company ?? "").trim();
  return (
    (fromProfile && !placeholderNames.has(fromProfile.toLowerCase())
      ? fromProfile
      : null) ||
    (fromForm && !placeholderNames.has(fromForm.toLowerCase()) ? fromForm : null) ||
    fromCompany ||
    fromProfile ||
    fromForm ||
    "Buyer"
  );
}
