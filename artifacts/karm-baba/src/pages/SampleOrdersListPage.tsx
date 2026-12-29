import { useCallback, useEffect, useState } from "react";
import { useLocation } from "wouter";
import { useAuth as useClerkAuth } from "@clerk/react";
import { Package, RefreshCw, Truck } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { PageHero } from "@/components/PageHero";
import {
  listSampleOrders,
  SAMPLE_STATUS_LABEL,
  sampleSizeLabel,
  type SampleOrder,
} from "@/lib/sampleOrders";

export function SampleOrdersListPage() {
  const [, navigate] = useLocation();
  const { user, isLoggedIn, isLoaded, profileReady } = useAuth();
  const { getToken } = useClerkAuth();
  const isSeller = user?.role === "seller" || user?.role === "admin";
  const [items, setItems] = useState<SampleOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const token = await getToken();
    if (!token) {
      setError("Please sign in to view sample orders.");
      setItems([]);
      return;
    }
    const data = await listSampleOrders(token);
    setItems(data.items);
    setError("");
  }, [getToken]);

  useEffect(() => {
    if (!isLoaded || !profileReady) return;
    if (!isLoggedIn || !user || user.id <= 0) {
      setLoading(false);
      return;
    }
    setLoading(true);
    void load()
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load"))
      .finally(() => setLoading(false));
  }, [isLoaded, profileReady, isLoggedIn, user?.id, load]);

  async function handleRefresh() {
    setRefreshing(true);
    try {
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to refresh");
    } finally {
      setRefreshing(false);
    }
  }

  if (isLoaded && (!isLoggedIn || !user || user.id <= 0)) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center">
        <h2 className="text-xl font-bold mb-2">Sign in required</h2>
        <p className="text-sm text-muted-foreground mb-4">
          Sign in as a buyer to request samples, or as a seller to fulfill them.
        </p>
        <button
          type="button"
          onClick={() => navigate("/login?mode=buyer&redirect=/sample-orders")}
          className="bg-primary text-white px-6 py-2.5 rounded-xl font-medium"
        >
          Sign in
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 py-8">
      <PageHero
        title={isSeller ? "Sample order inbox" : "My sample orders"}
        description={
          isSeller
            ? "Accept, ship, and deliver sample requests for your eligible products."
            : "Pay freight, then track samples delivered by Karm Baba Ventures Pvt Ltd."
        }
      />

      <div className="flex items-center justify-between mb-4">
        <p className="text-sm text-muted-foreground">
          {items.length} sample{items.length === 1 ? "" : "s"}
        </p>
        <button
          type="button"
          onClick={() => void handleRefresh()}
          disabled={refreshing}
          className="inline-flex items-center gap-1.5 text-sm text-primary font-medium hover:underline disabled:opacity-60"
        >
          <RefreshCw size={14} className={refreshing ? "animate-spin" : ""} />
          Refresh
        </button>
      </div>

      {loading ? (
        <div className="space-y-3 animate-pulse">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-24 bg-muted rounded-2xl" />
          ))}
        </div>
      ) : error ? (
        <p className="text-sm text-red-600">{error}</p>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-muted/30 p-10 text-center">
          <Package className="mx-auto mb-3 text-muted-foreground" size={28} />
          <h3 className="font-semibold mb-1">No sample orders yet</h3>
          <p className="text-sm text-muted-foreground mb-4">
            {isSeller
              ? "When buyers request samples on your eligible products, they will show up here."
              : "Open an eligible product and request a sample or free swatch to get started."}
          </p>
          {!isSeller && (
            <button
              type="button"
              onClick={() => navigate("/products")}
              className="bg-primary text-white px-5 py-2.5 rounded-xl text-sm font-semibold"
            >
              Browse products
            </button>
          )}
        </div>
      ) : (
        <ul className="space-y-3">
          {items.map((row) => {
            const st = SAMPLE_STATUS_LABEL[row.status] ?? SAMPLE_STATUS_LABEL.pending;
            return (
              <li key={row.id}>
                <button
                  type="button"
                  onClick={() => navigate(`/sample-orders/${row.id}`)}
                  className="w-full text-left rounded-2xl border border-border bg-white p-4 hover:border-primary/40 hover:shadow-sm transition-all"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold text-secondary truncate">{row.productName}</p>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {isSeller ? `Buyer: ${row.buyerName}` : `Supplier: ${row.supplierName}`}
                        {" · "}
                        {sampleSizeLabel(row)}
                      </p>
                      {row.freightLabel && (
                        <p className="text-xs text-muted-foreground mt-1">
                          Freight {row.freightLabel} · {row.paymentStatus === "paid" ? "Paid" : "Pay freight"}
                        </p>
                      )}
                      {row.trackingNumber && (
                        <p className="text-xs text-muted-foreground mt-1 inline-flex items-center gap-1">
                          <Truck size={12} /> {row.courierName}: {row.trackingNumber}
                        </p>
                      )}
                      {row.deliveryPromise && (
                        <p className="text-xs text-primary mt-1">{row.deliveryPromise}</p>
                      )}
                    </div>
                    <span
                      className={`shrink-0 text-[10px] font-bold uppercase tracking-wide px-2 py-1 rounded-full border ${st.className}`}
                    >
                      {st.label}
                    </span>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
