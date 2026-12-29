import { useCallback, useEffect, useState } from "react";
import { useLocation } from "wouter";
import { useAuth as useClerkAuth } from "@clerk/react";
import { ChevronLeft } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import {
  BULK_STATUS_LABEL,
  cancelBulkOrder,
  completeBulkOrder,
  confirmBulkOrder,
  declineBulkOrder,
  formatDateLabel,
  getBulkOrder,
  quoteBulkOrder,
  type BulkOrder,
} from "@/lib/tradeOrders";
import { bulkLabel, isFleetEnquiry, quantityLabel } from "@/lib/tradeLabels";

export function BulkOrderDetailPage({ params }: { params: { id: string } }) {
  const id = Number(params.id);
  const [, navigate] = useLocation();
  const { user, isLoggedIn, isLoaded, profileReady } = useAuth();
  const { getToken } = useClerkAuth();
  const isSeller = user?.role === "seller" || user?.role === "admin";
  const [row, setRow] = useState<BulkOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [unitPrice, setUnitPrice] = useState("");
  const [leadDays, setLeadDays] = useState("15");
  const [sellerMessage, setSellerMessage] = useState("");

  const load = useCallback(async () => {
    const token = await getToken();
    if (!token) throw new Error("Please sign in");
    const data = await getBulkOrder(token, id);
    setRow(data);
    setSellerMessage(data.sellerMessage ?? "");
  }, [getToken, id]);

  useEffect(() => {
    if (!isLoaded || !profileReady || !Number.isFinite(id)) return;
    if (!isLoggedIn) {
      setLoading(false);
      return;
    }
    setLoading(true);
    void load()
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load"))
      .finally(() => setLoading(false));
  }, [isLoaded, profileReady, isLoggedIn, id, load]);

  async function run(fn: (token: string) => Promise<BulkOrder>) {
    setBusy(true);
    setError("");
    try {
      const token = await getToken();
      if (!token) throw new Error("Please sign in");
      setRow(await fn(token));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed");
    } finally {
      setBusy(false);
    }
  }

  if (isLoaded && !isLoggedIn) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center">
        <p className="text-sm text-muted-foreground mb-4">Sign in to view this request.</p>
        <button type="button" onClick={() => navigate(`/login?mode=buyer&redirect=/bulk-orders/${id}`)} className="bg-primary text-white px-6 py-2.5 rounded-xl font-medium">
          Sign in
        </button>
      </div>
    );
  }

  if (loading) return <div className="max-w-3xl mx-auto px-4 py-10 animate-pulse h-64 bg-muted rounded-2xl" />;
  if (!row) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-10">
        <p className="text-sm text-red-600">{error || "Request not found"}</p>
      </div>
    );
  }

  const st = BULK_STATUS_LABEL[row.status] ?? BULK_STATUS_LABEL.submitted;
  const fleet = isFleetEnquiry(row);
  const isBuyerOwner = user?.id === row.buyerId;
  const isSupplierOwner = isSeller && user?.supplierId === row.supplierId;

  return (
    <div className="max-w-3xl mx-auto px-4 py-8">
      <button type="button" onClick={() => navigate("/bulk-orders")} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-6">
        <ChevronLeft size={16} /> {fleet ? "Fleet enquiries" : "Bulk orders"}
      </button>

      <div className="rounded-2xl border border-border bg-white p-6 space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-primary mb-1">{bulkLabel(fleet)} #{row.id}</p>
            <h1 className="font-heading text-2xl font-bold">{row.productName}</h1>
            <p className="text-sm text-muted-foreground mt-1">
              {quantityLabel(row)} · {row.supplierName}
              {row.categoryName ? ` · ${row.categoryName}` : ""}
            </p>
          </div>
          <span className={`text-xs font-bold px-2.5 py-1 rounded-full border ${st.className}`}>{st.label}</span>
        </div>

        <div className="grid sm:grid-cols-2 gap-4 text-sm">
          <div className="rounded-xl bg-muted/40 p-3">
            <p className="text-xs font-semibold text-muted-foreground mb-1">Delivery</p>
            <p>{row.deliveryCity}, {row.deliveryState} {row.deliveryPincode}</p>
            <p className="text-muted-foreground mt-1">Needed by {formatDateLabel(row.neededBy)}</p>
          </div>
          <div className="rounded-xl bg-muted/40 p-3">
            <p className="text-xs font-semibold text-muted-foreground mb-1">Commercials</p>
            <p>Target {row.targetPrice != null ? `₹${row.targetPrice.toLocaleString("en-IN")}` : "—"} / {fleet ? "vehicle" : row.unit}</p>
            <p className="mt-1">
              Quote {row.quotedUnitPrice != null ? `₹${row.quotedUnitPrice.toLocaleString("en-IN")}` : "pending"}
              {row.quotedTotal != null ? ` · total ₹${row.quotedTotal.toLocaleString("en-IN")}` : ""}
            </p>
            {row.quotedLeadDays ? <p className="text-muted-foreground mt-1">{fleet ? "Delivery time" : "Lead time"} {row.quotedLeadDays} days</p> : null}
          </div>
        </div>

        {row.note ? <p className="text-sm text-muted-foreground">{row.note}</p> : null}
        {row.packagingNote ? <p className="text-sm">{fleet ? "Vehicle preference" : "Packaging"}: {row.packagingNote}</p> : null}
        {row.sellerMessage ? <p className="text-sm rounded-xl bg-primary/5 p-3">{row.sellerMessage}</p> : null}
        {error ? <p className="text-sm text-red-600">{error}</p> : null}

        {isSupplierOwner && row.status === "submitted" ? (
          <div className="space-y-3 border-t border-border pt-4">
            <div className="grid sm:grid-cols-2 gap-3">
              <input className="kb-field" type="number" min={0} step="0.01" placeholder={fleet ? "Quoted price per vehicle" : "Quoted unit price"} value={unitPrice} onChange={(e) => setUnitPrice(e.target.value)} />
              <input className="kb-field" type="number" min={1} placeholder={fleet ? "Delivery days" : "Lead days"} value={leadDays} onChange={(e) => setLeadDays(e.target.value)} />
            </div>
            <textarea className="kb-field min-h-20" placeholder="Message to buyer" value={sellerMessage} onChange={(e) => setSellerMessage(e.target.value)} />
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={busy} className="kb-btn-primary px-4 py-2.5 text-sm" onClick={() => void run((token) => quoteBulkOrder(token, row.id, { unitPrice: Number(unitPrice), leadDays: Number(leadDays), sellerMessage }))}>
                Send quote
              </button>
              <button type="button" disabled={busy} className="border border-border px-4 py-2.5 rounded-xl text-sm font-semibold" onClick={() => void run((token) => declineBulkOrder(token, row.id, sellerMessage))}>
                Decline
              </button>
            </div>
          </div>
        ) : null}

        {isBuyerOwner && row.status === "quoted" ? (
          <div className="flex flex-wrap gap-2 border-t border-border pt-4">
            <button type="button" disabled={busy} className="kb-btn-primary px-4 py-2.5 text-sm" onClick={() => void run((token) => confirmBulkOrder(token, row.id))}>
              Confirm quote
            </button>
            <button type="button" disabled={busy} className="border border-border px-4 py-2.5 rounded-xl text-sm font-semibold" onClick={() => void run((token) => cancelBulkOrder(token, row.id))}>
              Cancel
            </button>
          </div>
        ) : null}

        {isBuyerOwner && row.status === "submitted" ? (
          <button type="button" disabled={busy} className="border border-border px-4 py-2.5 rounded-xl text-sm font-semibold" onClick={() => void run((token) => cancelBulkOrder(token, row.id))}>
            Cancel request
          </button>
        ) : null}

        {isSupplierOwner && row.status === "confirmed" ? (
          <button type="button" disabled={busy} className="kb-btn-primary px-4 py-2.5 text-sm" onClick={() => void run((token) => completeBulkOrder(token, row.id))}>
            {fleet ? "Mark delivered" : "Mark fulfilled"}
          </button>
        ) : null}
      </div>
    </div>
  );
}
