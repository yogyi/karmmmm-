import { toNumber, type Prisma } from "@workspace/db";

export type SupplierRow = Prisma.SupplierGetPayload<object>;

/** Columns safe to expose on public list/detail/share cards. */
export const PUBLIC_SUPPLIER_SELECT = {
  id: true,
  slug: true,
  companyName: true,
  description: true,
  location: true,
  country: true,
  city: true,
  state: true,
  logoUrl: true,
  gstin: true,
  coverUrl: true,
  videoUrl: true,
  shareImageUrl: true,
  /** Kept for ordering; public `verified` is computed from GST checks below. */
  verified: true,
  gstVerified: true,
  gstLiveVerifiedAt: true,
  gstCertificateOcrVerifiedAt: true,
  yearsInBusiness: true,
  employeeCount: true,
  mainProducts: true,
  certifications: true,
  rating: true,
  reviewCount: true,
  productCount: true,
  responseRate: true,
  responseTime: true,
  website: true,
  createdAt: true,
} as const satisfies Prisma.SupplierSelect;

export type PublicSupplierRow = Prisma.SupplierGetPayload<{
  select: typeof PUBLIC_SUPPLIER_SELECT;
}>;

/**
 * Public "Verified" badge = live GSTIN check passed, or GST certificate OCR passed.
 * Typing a GSTIN without a successful GSTN lookup does not grant this badge.
 */
export function hasGstApiVerifiedBadge(s: {
  gstVerified?: boolean | null;
  gstLiveVerifiedAt?: Date | string | null;
  gstCertificateOcrVerifiedAt?: Date | string | null;
}): boolean {
  if (s.gstCertificateOcrVerifiedAt != null) return true;
  return s.gstVerified === true && s.gstLiveVerifiedAt != null;
}

/** Prisma where-clause for suppliers that earned the GST Verified badge. */
export const GST_API_VERIFIED_WHERE: Prisma.SupplierWhereInput = {
  OR: [
    { gstCertificateOcrVerifiedAt: { not: null } },
    { gstVerified: true, gstLiveVerifiedAt: { not: null } },
  ],
};

const SENSITIVE_KEYS = [
  "pan",
  "aadhaarDocumentUrl",
  "businessRegistrationDocumentUrl",
  "businessRegistrationNumber",
  "contactPhone",
  "contactEmail",
  "contactPerson",
  "bankAccountName",
  "bankIfsc",
  "bankAccountNumber",
  "gstVerified",
  "gstLiveVerifiedAt",
  "gstCertificateOcrVerifiedAt",
  "gstCertificateDocumentUrl",
] as const;

/** Owner/admin DTO — includes verification + payout fields (never OTP secrets). */
export function mapOwnerSupplier(s: SupplierRow) {
  const { businessEmailOtpHash: _omit, ...rest } = s;
  void _omit;
  return {
    ...rest,
    rating: toNumber(s.rating) ?? 0,
    responseRate: toNumber(s.responseRate),
    mainProducts: s.mainProducts ?? [],
    certifications: s.certifications ?? [],
    createdAt: s.createdAt.toISOString(),
    verifiedAt: s.verifiedAt ? s.verifiedAt.toISOString() : null,
    gstLiveVerifiedAt: s.gstLiveVerifiedAt ? s.gstLiveVerifiedAt.toISOString() : null,
    gstCertificateOcrVerifiedAt: s.gstCertificateOcrVerifiedAt
      ? s.gstCertificateOcrVerifiedAt.toISOString()
      : null,
    /** Public badge eligibility (live GSTIN or certificate OCR). Distinct from KYC `verificationStatus`. */
    gstBadge: hasGstApiVerifiedBadge(s),
    businessEmailOtpExpiresAt: s.businessEmailOtpExpiresAt
      ? s.businessEmailOtpExpiresAt.toISOString()
      : null,
  };
}

/** Public-safe card fields — never includes PAN / bank / phones. */
export function mapPublicSupplier(s: PublicSupplierRow | SupplierRow) {
  return {
    id: s.id,
    slug: s.slug,
    companyName: s.companyName,
    description: s.description,
    location: s.location,
    country: s.country,
    city: "city" in s ? s.city : null,
    state: "state" in s ? s.state : null,
    logoUrl: s.logoUrl,
    gstin: "gstin" in s ? s.gstin : null,
    coverUrl: s.coverUrl,
    videoUrl: "videoUrl" in s ? s.videoUrl : null,
    shareImageUrl: "shareImageUrl" in s ? s.shareImageUrl : null,
    verified: hasGstApiVerifiedBadge(s),
    yearsInBusiness: s.yearsInBusiness,
    employeeCount: s.employeeCount,
    mainProducts: s.mainProducts ?? [],
    certifications: s.certifications ?? [],
    rating: toNumber(s.rating) ?? 0,
    reviewCount: s.reviewCount,
    productCount: s.productCount,
    responseRate: toNumber(s.responseRate),
    responseTime: s.responseTime,
    website: "website" in s ? s.website : null,
    createdAt: s.createdAt.toISOString(),
  };
}

/** Test helper — ensures a mapped public DTO never carries secrets. */
export function assertNoSensitiveSupplierFields(dto: Record<string, unknown>): void {
  for (const key of SENSITIVE_KEYS) {
    if (key in dto && dto[key] != null) {
      throw new Error(`Public supplier DTO leaked sensitive field: ${key}`);
    }
  }
}
