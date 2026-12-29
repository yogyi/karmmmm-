import { useCallback, useEffect, useState } from "react";
import { useLocation } from "wouter";
import { useAuth as useClerkAuth } from "@clerk/react";
import { ChevronLeft, Package, Truck } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import {
  acceptSampleOrder,
  cancelSampleOrder,
  deliverSampleOrder,
  getSampleOrder,
  rejectSampleOrder,
  SAMPLE_STATUS_LABEL,
  sampleSizeLabel,
  shipSampleOrder,
  type SampleOrder,
} from "@/lib/sampleOrders";
import { useGetProduct } from "@workspace/api-client-react";
import { formatDays, sampleDays } from "@/lib/deliveryTimes";
import { paySampleFreight } from "@/lib/sampleFreightPayment";

export function SampleOrderDetailPage({ params }: { params: { id: string } }) {
  const id = Number(params.id);
  const [, navigate] = useLocation();
  const { user, isLoggedIn, isLoaded, profileReady } = useAuth();
  const { getToken } = useClerkAuth();
  const isSeller = user?.role === "seller" || user?.role === "admin";
  const [row, setRow] = useState<SampleOrder | null>(null);
  const { data: product } = useGetProduct(row?.productId ?? 0, { query: { enabled: !!row?.productId } as never });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [courierName, setCourierName] = useState("");
  const [trackingNumber, setTrackingNumber] = useState("");

  const load = useCallback(async () => {
    const token = await getToken();
    if (!token) throw new Error("Please sign in");
    const data = await getSampleOrder(token, id);
    setRow(data);
    setCourierName(data.courierName ?? "");
    setTrackingNumber(data.trackingNumber ?? "");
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

  async function runAction(fn: () => Promise<SampleOrder>) {
    setBusy(true);
    setError("");
    try {
      const updated = await fn();
      setRow(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed");
    } finally {
      setBusy(false);
    }
  }

  if (isLoaded && !isLoggedIn) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center">
        <p className="text-sm text-muted-foreground mb-4">Sign in to view this sample order.</p>
        <button
          type="button"
          onClick={() => navigate(`/login?mode=buyer&redirect=/sample-orders/${id}`)}
          className="bg-primary text-white px-6 py-2.5 rounded-xl font-medium"
        >
          Sign in
        </button>
      </div>
    );
  }

  if (loading) {
    return <div className="max-w-3xl mx-auto px-4 py-10 animate-pulse h-64 bg-muted rounded-2xl" />;
  }

  if (!row) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-10">
        <p className="text-sm text-red-600">{error || "Sample order not found"}</p>
        <button type="button" onClick={() => navigate("/sample-orders")} className="mt-4 text-primary text-sm">
          Back to samples
        </button>
      </div>
    );
  }

  const st = SAMPLE_STATUS_LABEL[row.status] ?? SAMPLE_STATUS_LABEL.pending;
  const sampleTime = product ? sampleDays(product, row.shipCountry) : null;
  const isBuyerOwner = user?.id === row.buyerId;
  const isSupplierOwner =
    isSeller && user?.supplierId != null && user.supplierId === row.supplierId;

  return (
    <div className="max-w-3xl mx-auto px-4 py-8">
      <button
        type="button"
        onClick={() => navigate("/sample-orders")}
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-6"
      >
        <ChevronLeft size={16} /> Sample orders
      </button>

      <div className="rounded-2xl border border-border bg-white p-6 space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-primary mb-1">
              Sample #{row.id}
            </p>
            <h1 className="font-heading text-2xl font-bold">{row.productName}</h1>
            <p className="text-sm text-muted-foreground mt-1">
              {sampleSizeLabel(row)} · {row.supplierName}
            </p>
          </div>
          <span className={`text-xs font-bold px-2.5 py-1 rounded-full border ${st.className}`}>
            {st.label}
          </span>
        </div>

        <div className="grid sm:grid-cols-2 gap-4 text-sm">
          <div className="rounded-xl bg-muted/40 p-3">
            <p className="text-xs font-semibold text-muted-foreground mb-1">Ship to</p>
            <p className="font-medium">{row.shipName}</p>
            <p>{row.shipPhone}</p>
            <p className="mt-1">
              {row.shipAddress}
              <br />
              {row.shipCity}, {row.shipState} {row.shipPincode}
              {row.shipCountry ? `, ${row.shipCountry}` : ""}
            </p>
          </div>
          <div className="rounded-xl bg-muted/40 p-3">
            <p className="text-xs font-semibold text-muted-foreground mb-1">Buyer</p>
            <p className="font-medium">{row.buyerName}</p>
            <p>{row.buyerEmail}</p>
            {row.note && <p className="mt-2 text-muted-foreground">Note: {row.note}</p>}
            {row.sellerMessage && (
              <p className="mt-2 text-muted-foreground">Seller: {row.sellerMessage}</p>
            )}
          </div>
        </div>

        {row.freightLabel && (
          <div className="rounded-xl bg-muted/40 p-3 text-sm">
            <p className="text-xs font-semibold text-muted-foreground mb-1">Freight</p>
            <p className="font-medium">
              {row.freightLabel}
              {row.freightZone ? ` · ${row.freightZone}` : ""}
              {" · "}
              {row.paymentStatus === "paid" ? "Paid" : "Unpaid"}
            </p>
          </div>
        )}

        {(row.courierName || row.trackingNumber) && (
          <div className="flex items-start gap-2 text-sm rounded-xl border border-border p-3">
            <Truck size={16} className="text-primary mt-0.5" />
            <div>
              <p>
                {row.courierName || row.deliveryPartner} · Tracking <strong>{row.trackingNumber}</strong>
              </p>
              {row.deliveryPromise && (
                <p className="text-primary font-medium mt-1">{row.deliveryPromise}</p>
              )}
              {sampleTime && row.status !== "delivered" ? (
                <p className="text-muted-foreground mt-1">Average delivery time: {formatDays(sampleTime)}</p>
              ) : null}
            </div>
          </div>
        )}

        {isBuyerOwner && row.paymentStatus !== "paid" && row.status !== "cancelled" && (
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              void runAction(async () => {
                const token = await getToken();
                if (!token) throw new Error("Please sign in");
                const paid = await paySampleFreight({
                  token,
                  sampleId: row.id,
                  name: row.shipName,
                  email: row.buyerEmail,
                  phone: row.shipPhone,
                });
                if (!paid) throw new Error("Freight payment was not completed");
                return paid;
              })
            }
            className="w-full bg-primary text-white rounded-xl py-3 text-sm font-semibold disabled:opacity-60"
          >
            Pay freight {row.freightLabel ?? ""}
          </button>
        )}

        {error && <p className="text-sm text-red-600">{error}</p>}

        {isBuyerOwner && (row.status === "pending" || row.status === "awaiting_payment") && (
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              void runAction(async () => {
                const token = await getToken();
                if (!token) throw new Error("Please sign in");
                return cancelSampleOrder(token, row.id);
              })
            }
            className="w-full border border-border rounded-xl py-3 text-sm font-semibold hover:bg-muted disabled:opacity-60"
          >
            Cancel request
          </button>
        )}

        {isSupplierOwner && row.status === "pending" && row.paymentStatus === "paid" && (
          <div className="space-y-3">
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Optional message to buyer"
              className="w-full rounded-xl border border-border px-3 py-2 text-sm min-h-[80px]"
            />
            <div className="flex gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void runAction(async () => {
                    const token = await getToken();
                    if (!token) throw new Error("Please sign in");
                    return acceptSampleOrder(token, row.id, message || undefined);
                  })
                }
                className="flex-1 bg-primary text-white rounded-xl py-3 text-sm font-semibold disabled:opacity-60"
              >
                Accept
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void runAction(async () => {
                    const token = await getToken();
                    if (!token) throw new Error("Please sign in");
                    return rejectSampleOrder(token, row.id, message || undefined);
                  })
                }
                className="flex-1 border border-border rounded-xl py-3 text-sm font-semibold hover:bg-muted disabled:opacity-60"
              >
                Reject
              </button>
            </div>
          </div>
        )}

        {isSupplierOwner && row.status === "accepted" && (
          <div className="space-y-3">
            <div className="grid sm:grid-cols-2 gap-2">
              <input
                value={courierName}
                onChange={(e) => setCourierName(e.target.value)}
                placeholder="Courier name"
                className="rounded-xl border border-border px-3 py-2.5 text-sm"
              />
              <input
                value={trackingNumber}
                onChange={(e) => setTrackingNumber(e.target.value)}
                placeholder="Tracking number"
                className="rounded-xl border border-border px-3 py-2.5 text-sm"
              />
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void runAction(async () => {
                  const token = await getToken();
                  if (!token) throw new Error("Please sign in");
                  return shipSampleOrder(token, row.id, courierName, trackingNumber);
                })
              }
              className="w-full bg-primary text-white rounded-xl py-3 text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <Truck size={16} /> Mark shipped
            </button>
          </div>
        )}

        {isSupplierOwner && row.status === "shipped" && (
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              void runAction(async () => {
                const token = await getToken();
                if (!token) throw new Error("Please sign in");
                return deliverSampleOrder(token, row.id);
              })
            }
            className="w-full bg-primary text-white rounded-xl py-3 text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60"
          >
            <Package size={16} /> Mark delivered
          </button>
        )}
      </div>
    </div>
  );
}
