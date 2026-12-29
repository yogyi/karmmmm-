export type SampleOrder = {
  id: number;
  productId: number;
  productName: string;
  supplierId: number;
  supplierName: string;
  buyerId: number;
  buyerName: string;
  buyerEmail: string;
  quantity: number;
  unit: string;
  note: string | null;
  shipName: string;
  shipPhone: string;
  shipAddress: string;
  shipCity: string;
  shipState: string;
  shipPincode: string;
  shipCountry: string;
  status: string;
  sellerMessage: string | null;
  courierName: string | null;
  trackingNumber: string | null;
  freightZone: string | null;
  freightPaise: number | null;
  freightLabel: string | null;
  paymentStatus: string;
  razorpayOrderId: string | null;
  razorpayPaymentId: string | null;
  paidAt: string | null;
  deliveryPartner: string;
  deliveryPromise: string | null;
  shippedAt: string | null;
  deliveredAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type SampleFreightQuote = {
  zone: "domestic" | "international";
  zoneLabel: string;
  amountPaise: number;
  amountLabel: string;
  basis: "location" | "average";
  country: string;
};

export type CreateSampleOrderInput = {
  productId: number;
  /** Grams; left out for fabric swatches. */
  quantity?: number;
  note?: string;
  buyerName?: string;
  shipName: string;
  shipPhone: string;
  shipPhoneDial?: string;
  shipAddress: string;
  shipCity: string;
  shipState: string;
  shipPincode: string;
  shipCountry: string;
};

async function sampleFetch<T>(
  path: string,
  token: string,
  init?: RequestInit,
): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...(init?.headers ?? {}),
    },
  });
  const text = await res.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  if (!res.ok) {
    const err =
      body && typeof body === "object" && body !== null && "error" in body
        ? String((body as { error: string }).error)
        : `HTTP ${res.status}`;
    throw new Error(err);
  }
  return body as T;
}

export function listSampleOrders(token: string, status?: string) {
  const q = status ? `?status=${encodeURIComponent(status)}` : "";
  return sampleFetch<{ items: SampleOrder[]; total: number }>(
    `/api/sample-orders${q}`,
    token,
  );
}

export function getSampleOrder(token: string, id: number) {
  return sampleFetch<SampleOrder>(`/api/sample-orders/${id}`, token);
}

export function quoteSampleFreight(
  token: string,
  data: { country: string; state: string; city: string; pincode: string; quantity: number },
) {
  return sampleFetch<SampleFreightQuote>(`/api/sample-orders/freight-quote`, token, {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export function createSampleOrder(token: string, data: CreateSampleOrderInput) {
  return sampleFetch<SampleOrder>(`/api/sample-orders`, token, {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export function cancelSampleOrder(token: string, id: number) {
  return sampleFetch<SampleOrder>(`/api/sample-orders/${id}/cancel`, token, {
    method: "POST",
    body: "{}",
  });
}

export function acceptSampleOrder(token: string, id: number, message?: string) {
  return sampleFetch<SampleOrder>(`/api/sample-orders/${id}/accept`, token, {
    method: "POST",
    body: JSON.stringify({ message }),
  });
}

export function rejectSampleOrder(token: string, id: number, message?: string) {
  return sampleFetch<SampleOrder>(`/api/sample-orders/${id}/reject`, token, {
    method: "POST",
    body: JSON.stringify({ message }),
  });
}

export function shipSampleOrder(
  token: string,
  id: number,
  courierName: string,
  trackingNumber: string,
) {
  return sampleFetch<SampleOrder>(`/api/sample-orders/${id}/ship`, token, {
    method: "POST",
    body: JSON.stringify({ courierName, trackingNumber }),
  });
}

export function deliverSampleOrder(token: string, id: number) {
  return sampleFetch<SampleOrder>(`/api/sample-orders/${id}/deliver`, token, {
    method: "POST",
    body: "{}",
  });
}

export const SAMPLE_STATUS_LABEL: Record<
  string,
  { label: string; className: string }
> = {
  awaiting_payment: {
    label: "Pay freight",
    className: "bg-orange-100 text-orange-800 border-orange-200",
  },
  pending: {
    label: "Pending",
    className: "bg-yellow-100 text-yellow-800 border-yellow-200",
  },
  accepted: {
    label: "Accepted",
    className: "bg-blue-100 text-blue-800 border-blue-200",
  },
  shipped: {
    label: "Shipped",
    className: "bg-indigo-100 text-indigo-800 border-indigo-200",
  },
  delivered: {
    label: "Delivered",
    className: "bg-green-100 text-green-800 border-green-200",
  },
  rejected: {
    label: "Rejected",
    className: "bg-red-100 text-red-700 border-red-200",
  },
  cancelled: {
    label: "Cancelled",
    className: "bg-slate-100 text-slate-600 border-slate-200",
  },
};

export const SAMPLE_GRAM_MIN = 250;
export const SAMPLE_GRAM_MAX = 500;
export const SAMPLE_GRAM_UNIT = "g";

export function sampleSizeLabel(row: Pick<SampleOrder, "quantity" | "unit">): string {
  return row.unit === "swatch" ? "Fabric swatch" : `${row.quantity} ${row.unit}`;
}

export function clampSampleGrams(value: number): number {
  const grams = Math.round(Number(value) || SAMPLE_GRAM_MIN);
  return Math.max(SAMPLE_GRAM_MIN, Math.min(SAMPLE_GRAM_MAX, grams));
}

export const SAMPLE_COUNTRIES = [
  "India",
  "United Arab Emirates",
  "Saudi Arabia",
  "Qatar",
  "Oman",
  "Kuwait",
  "Bahrain",
  "Bangladesh",
  "Nepal",
  "Sri Lanka",
  "Singapore",
  "Malaysia",
  "Thailand",
  "Indonesia",
  "China",
  "Japan",
  "United Kingdom",
  "Germany",
  "France",
  "United States",
  "Canada",
  "Australia",
  "South Africa",
  "Nigeria",
  "Kenya",
  "Other",
];
