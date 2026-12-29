import { useCallback, useEffect, useState } from "react";
import { useLocation } from "wouter";
import { useAuth as useClerkAuth } from "@clerk/react";
import { Building2, RefreshCw } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { PageHero } from "@/components/PageHero";
import {
  formatDateLabel,
  listFactoryVisits,
  VISIT_STATUS_LABEL,
  type FactoryVisit,
} from "@/lib/tradeOrders";
import { isDealerVisit, visitLabel, visitPurposeLabel } from "@/lib/tradeLabels";

export function FactoryVisitsListPage() {
  const [, navigate] = useLocation();
  const { user, isLoggedIn, isLoaded, profileReady } = useAuth();
  const { getToken } = useClerkAuth();
  const isSeller = user?.role === "seller" || user?.role === "admin";
  const [items, setItems] = useState<FactoryVisit[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const token = await getToken();
    if (!token) {
      setError("Please sign in to view factory visits.");
      setItems([]);
      return;
    }
    const data = await listFactoryVisits(token);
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
          Sign in as a buyer to request a factory visit, or as a seller to confirm visits.
        </p>
        <button type="button" onClick={() => navigate("/login?mode=buyer&redirect=/factory-visits")} className="bg-primary text-white px-6 py-2.5 rounded-xl font-medium">
          Sign in
        </button>
      </div>
    );
  }

  const dealerOnly = items.length > 0 && items.every(isDealerVisit);

  return (
    <div className="max-w-5xl mx-auto px-4 py-8">
      <PageHero
        title={
          dealerOnly
            ? isSeller ? "Dealer visit requests" : "My dealer visits"
            : isSeller ? "Factory visit requests" : "My factory visits"
        }
        description={
          dealerOnly
            ? isSeller
              ? "Confirm visit dates and share showroom details with buyers."
              : "Track your dealer visits for inspections, test drives and price discussions."
            : isSeller
            ? "Confirm visit dates and share plant instructions with buyers."
            : "Request a plant visit for quality checks, samples, or bulk negotiation."
        }
        actions={
          !isSeller ? (
            <button type="button" onClick={() => navigate("/factory-visits/new")} className="bg-white text-secondary px-4 py-2 rounded-xl text-sm font-semibold">
              Request a visit
            </button>
          ) : null
        }
      />

      <div className="flex items-center justify-between mb-4">
        <p className="text-sm text-muted-foreground">{items.length} request{items.length === 1 ? "" : "s"}</p>
        <button
          type="button"
          disabled={refreshing}
          onClick={() => {
            setRefreshing(true);
            void load()
              .catch((err) => setError(err instanceof Error ? err.message : "Failed to refresh"))
              .finally(() => setRefreshing(false));
          }}
          className="inline-flex items-center gap-1.5 text-sm text-primary font-medium hover:underline disabled:opacity-60"
        >
          <RefreshCw size={14} className={refreshing ? "animate-spin" : ""} />
          Refresh
        </button>
      </div>

      {loading ? (
        <div className="space-y-3 animate-pulse">{[1, 2, 3].map((i) => <div key={i} className="h-24 bg-muted rounded-2xl" />)}</div>
      ) : error ? (
        <p className="text-sm text-red-600">{error}</p>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-muted/30 p-10 text-center">
          <Building2 className="mx-auto mb-3 text-muted-foreground" size={28} />
          <h3 className="font-semibold mb-1">No factory visits yet</h3>
          <p className="text-sm text-muted-foreground mb-4">
            {isSeller ? "Buyer visit requests for your factory will appear here." : "Open a supplier profile and request a factory visit."}
          </p>
          {!isSeller ? (
            <button type="button" onClick={() => navigate("/factory-visits/new")} className="bg-primary text-white px-5 py-2.5 rounded-xl text-sm font-semibold">
              Request a visit
            </button>
          ) : null}
        </div>
      ) : (
        <ul className="space-y-3">
          {items.map((row) => {
            const st = VISIT_STATUS_LABEL[row.status] ?? VISIT_STATUS_LABEL.requested;
            return (
              <li key={row.id}>
                <button type="button" onClick={() => navigate(`/factory-visits/${row.id}`)} className="w-full text-left rounded-2xl border border-border bg-white p-4 hover:border-primary/40 hover:shadow-sm transition-all">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold uppercase tracking-wide text-primary">{visitLabel(isDealerVisit(row))}</p>
                      <p className="font-semibold text-secondary truncate">{row.supplierName}</p>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {visitPurposeLabel(row.purpose)} · {formatDateLabel(row.preferredDate)}
                        {isSeller ? ` · ${row.buyerName}` : ""}
                      </p>
                    </div>
                    <span className={`shrink-0 text-[10px] font-bold uppercase tracking-wide px-2 py-1 rounded-full border ${st.className}`}>{st.label}</span>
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
