import { useCallback, useEffect, useState } from "react";
import { useLocation } from "wouter";
import { useAuth as useClerkAuth } from "@clerk/react";
import { Boxes, RefreshCw } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { PageHero } from "@/components/PageHero";
import { BULK_STATUS_LABEL, listBulkOrders, type BulkOrder } from "@/lib/tradeOrders";
import { bulkLabel, isFleetEnquiry, quantityLabel } from "@/lib/tradeLabels";

export function BulkOrdersListPage() {
  const [, navigate] = useLocation();
  const { user, isLoggedIn, isLoaded, profileReady } = useAuth();
  const { getToken } = useClerkAuth();
  const isSeller = user?.role === "seller" || user?.role === "admin";
  const [items, setItems] = useState<BulkOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const token = await getToken();
    if (!token) {
      setError("Please sign in to view bulk orders.");
      setItems([]);
      return;
    }
    const data = await listBulkOrders(token);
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

  if (isLoaded && (!isLoggedIn || !user || user.id <= 0)) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center">
        <h2 className="text-xl font-bold mb-2">Sign in required</h2>
        <p className="text-sm text-muted-foreground mb-4">
          Sign in as a buyer to place bulk orders, or as a seller to quote them.
        </p>
        <button
          type="button"
          onClick={() => navigate("/login?mode=buyer&redirect=/bulk-orders")}
          className="bg-primary text-white px-6 py-2.5 rounded-xl font-medium"
        >
          Sign in
        </button>
      </div>
    );
  }

  const fleetOnly = items.length > 0 && items.every(isFleetEnquiry);

  return (
    <div className="max-w-5xl mx-auto px-4 py-8">
      <PageHero
        title={
          fleetOnly
            ? isSeller ? "Fleet enquiry inbox" : "My fleet enquiries"
            : isSeller ? "Bulk order inbox" : "My bulk orders"
        }
        description={
          fleetOnly
            ? isSeller
              ? "Quote a price per vehicle and delivery time for fleet buyers."
              : "Track your fleet enquiries, from quote through delivery."
            : isSeller
            ? "Quote unit price and lead time for bulk requests across your catalog."
            : "Track bulk orders for every category, from quote through fulfillment."
        }
        actions={
          !isSeller ? (
            <button
              type="button"
              onClick={() => navigate("/bulk-orders/new")}
              className="bg-white text-secondary px-4 py-2 rounded-xl text-sm font-semibold"
            >
              New bulk order
            </button>
          ) : null
        }
      />

      <div className="flex items-center justify-between mb-4">
        <p className="text-sm text-muted-foreground">
          {items.length} request{items.length === 1 ? "" : "s"}
        </p>
        <button
          type="button"
          onClick={() => {
            setRefreshing(true);
            void load()
              .catch((err) => setError(err instanceof Error ? err.message : "Failed to refresh"))
              .finally(() => setRefreshing(false));
          }}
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
          <Boxes className="mx-auto mb-3 text-muted-foreground" size={28} />
          <h3 className="font-semibold mb-1">No bulk orders yet</h3>
          <p className="text-sm text-muted-foreground mb-4">
            {isSeller
              ? "Buyer bulk requests for your products will appear here."
              : "Open any product and place a bulk order at or above the MOQ."}
          </p>
          {!isSeller ? (
            <button
              type="button"
              onClick={() => navigate("/bulk-orders/new")}
              className="bg-primary text-white px-5 py-2.5 rounded-xl text-sm font-semibold"
            >
              Place bulk order
            </button>
          ) : null}
        </div>
      ) : (
        <ul className="space-y-3">
          {items.map((row) => {
            const st = BULK_STATUS_LABEL[row.status] ?? BULK_STATUS_LABEL.submitted;
            return (
              <li key={row.id}>
                <button
                  type="button"
                  onClick={() => navigate(`/bulk-orders/${row.id}`)}
                  className="w-full text-left rounded-2xl border border-border bg-white p-4 hover:border-primary/40 hover:shadow-sm transition-all"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold uppercase tracking-wide text-primary">{bulkLabel(isFleetEnquiry(row))}</p>
                      <p className="font-semibold text-secondary truncate">{row.productName}</p>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {isSeller ? `Buyer: ${row.buyerName}` : `${isFleetEnquiry(row) ? "Dealer" : "Supplier"}: ${row.supplierName}`}
                        {" · "}
                        {quantityLabel(row)}
                        {row.categoryName ? ` · ${row.categoryName}` : ""}
                      </p>
                    </div>
                    <span className={`shrink-0 text-[10px] font-bold uppercase tracking-wide px-2 py-1 rounded-full border ${st.className}`}>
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
