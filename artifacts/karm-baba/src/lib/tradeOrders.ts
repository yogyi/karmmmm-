async function tradeFetch<T>(path: string, token: string, init?: RequestInit): Promise<T> {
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

export type BulkOrder = {
  id: number;
  productId: number;
  productName: string;
  categoryName: string | null;
  supplierId: number;
  supplierName: string;
  buyerId: number;
  buyerName: string;
  buyerEmail: string;
  quantity: number;
  unit: string;
  minOrder: number;
  targetPrice: number | null;
  quotedUnitPrice: number | null;
  quotedTotal: number | null;
  quotedLeadDays: number | null;
  deliveryCity: string;
  deliveryState: string;
  deliveryPincode: string;
  neededBy: string | null;
  contactPhone: string;
  packagingNote: string | null;
  note: string | null;
  sellerMessage: string | null;
  status: string;
  createdAt: string;
  updatedAt: string;
};

export type FactoryVisit = {
  id: number;
  supplierId: number;
  supplierName: string;
  productId: number | null;
  productName: string | null;
  buyerId: number;
  buyerName: string;
  buyerEmail: string;
  contactName: string;
  contactPhone: string;
  city: string;
  preferredDate: string;
  alternateDate: string | null;
  scheduledAt: string | null;
  visitorCount: number;
  visitorNames: string;
  purpose: string;
  note: string | null;
  sellerMessage: string | null;
  status: string;
  createdAt: string;
  updatedAt: string;
};

export const BULK_STATUS_LABEL: Record<string, { label: string; className: string }> = {
  submitted: { label: "Submitted", className: "bg-yellow-100 text-yellow-800 border-yellow-200" },
  quoted: { label: "Quote ready", className: "bg-blue-100 text-blue-800 border-blue-200" },
  confirmed: { label: "Confirmed", className: "bg-indigo-100 text-indigo-800 border-indigo-200" },
  completed: { label: "Fulfilled", className: "bg-green-100 text-green-800 border-green-200" },
  declined: { label: "Declined", className: "bg-red-100 text-red-700 border-red-200" },
  cancelled: { label: "Cancelled", className: "bg-slate-100 text-slate-600 border-slate-200" },
};

export const VISIT_STATUS_LABEL: Record<string, { label: string; className: string }> = {
  requested: { label: "Requested", className: "bg-yellow-100 text-yellow-800 border-yellow-200" },
  confirmed: { label: "Confirmed", className: "bg-indigo-100 text-indigo-800 border-indigo-200" },
  completed: { label: "Completed", className: "bg-green-100 text-green-800 border-green-200" },
  declined: { label: "Declined", className: "bg-red-100 text-red-700 border-red-200" },
  cancelled: { label: "Cancelled", className: "bg-slate-100 text-slate-600 border-slate-200" },
};

export const VISIT_PURPOSE_LABEL: Record<string, string> = {
  quality_audit: "Quality audit",
  sample_review: "Sample review",
  bulk_negotiation: "Bulk negotiation",
  production_capacity: "Production capacity",
  plant_inspection: "Plant inspection",
};

export function formatDateLabel(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function listBulkOrders(token: string) {
  return tradeFetch<{ items: BulkOrder[]; total: number }>("/api/bulk-orders", token);
}

export function getBulkOrder(token: string, id: number) {
  return tradeFetch<BulkOrder>(`/api/bulk-orders/${id}`, token);
}

export function createBulkOrder(
  token: string,
  input: {
    productId: number;
    quantity: number;
    targetPrice?: number;
    deliveryCity: string;
    deliveryState: string;
    deliveryPincode: string;
    neededBy?: string;
    contactPhone: string;
    packagingNote?: string;
    note?: string;
    buyerName?: string;
  },
) {
  return tradeFetch<BulkOrder>("/api/bulk-orders", token, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function quoteBulkOrder(
  token: string,
  id: number,
  input: { unitPrice: number; leadDays: number; sellerMessage?: string },
) {
  return tradeFetch<BulkOrder>(`/api/bulk-orders/${id}/quote`, token, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function confirmBulkOrder(token: string, id: number) {
  return tradeFetch<BulkOrder>(`/api/bulk-orders/${id}/confirm`, token, { method: "POST" });
}

export function declineBulkOrder(token: string, id: number, sellerMessage?: string) {
  return tradeFetch<BulkOrder>(`/api/bulk-orders/${id}/decline`, token, {
    method: "POST",
    body: JSON.stringify({ sellerMessage }),
  });
}

export function cancelBulkOrder(token: string, id: number) {
  return tradeFetch<BulkOrder>(`/api/bulk-orders/${id}/cancel`, token, { method: "POST" });
}

export function completeBulkOrder(token: string, id: number) {
  return tradeFetch<BulkOrder>(`/api/bulk-orders/${id}/complete`, token, { method: "POST" });
}

export function listFactoryVisits(token: string) {
  return tradeFetch<{ items: FactoryVisit[]; total: number }>("/api/factory-visits", token);
}

export function getFactoryVisit(token: string, id: number) {
  return tradeFetch<FactoryVisit>(`/api/factory-visits/${id}`, token);
}

export function createFactoryVisit(
  token: string,
  input: {
    supplierId: number;
    productId?: number;
    contactName: string;
    contactPhone: string;
    city: string;
    preferredDate: string;
    alternateDate?: string;
    visitorCount: number;
    visitorNames: string;
    purpose: string;
    note?: string;
    buyerName?: string;
  },
) {
  return tradeFetch<FactoryVisit>("/api/factory-visits", token, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function confirmFactoryVisit(
  token: string,
  id: number,
  input: { scheduledDate: string; sellerMessage?: string },
) {
  return tradeFetch<FactoryVisit>(`/api/factory-visits/${id}/confirm`, token, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function declineFactoryVisit(token: string, id: number, sellerMessage?: string) {
  return tradeFetch<FactoryVisit>(`/api/factory-visits/${id}/decline`, token, {
    method: "POST",
    body: JSON.stringify({ sellerMessage }),
  });
}

export function cancelFactoryVisit(token: string, id: number) {
  return tradeFetch<FactoryVisit>(`/api/factory-visits/${id}/cancel`, token, { method: "POST" });
}

export function completeFactoryVisit(token: string, id: number) {
  return tradeFetch<FactoryVisit>(`/api/factory-visits/${id}/complete`, token, { method: "POST" });
}
