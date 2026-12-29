import { useCallback, useEffect, useState } from "react";
import { useLocation } from "wouter";
import { useAuth as useClerkAuth } from "@clerk/react";
import { ChevronLeft } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import {
  cancelFactoryVisit,
  completeFactoryVisit,
  confirmFactoryVisit,
  declineFactoryVisit,
  formatDateLabel,
  getFactoryVisit,
  VISIT_STATUS_LABEL,
  type FactoryVisit,
} from "@/lib/tradeOrders";
import { isDealerVisit, visitLabel, visitPurposeLabel } from "@/lib/tradeLabels";

export function FactoryVisitDetailPage({ params }: { params: { id: string } }) {
  const id = Number(params.id);
  const [, navigate] = useLocation();
  const { user, isLoggedIn, isLoaded, profileReady } = useAuth();
  const { getToken } = useClerkAuth();
  const isSeller = user?.role === "seller" || user?.role === "admin";
  const [row, setRow] = useState<FactoryVisit | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [scheduledDate, setScheduledDate] = useState("");
  const [sellerMessage, setSellerMessage] = useState("");

  const load = useCallback(async () => {
    const token = await getToken();
    if (!token) throw new Error("Please sign in");
    const data = await getFactoryVisit(token, id);
    setRow(data);
    setSellerMessage(data.sellerMessage ?? "");
    setScheduledDate(data.preferredDate.slice(0, 10));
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

  async function run(fn: (token: string) => Promise<FactoryVisit>) {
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
        <p className="text-sm text-muted-foreground mb-4">Sign in to view this visit request.</p>
        <button type="button" onClick={() => navigate(`/login?mode=buyer&redirect=/factory-visits/${id}`)} className="bg-primary text-white px-6 py-2.5 rounded-xl font-medium">
          Sign in
        </button>
      </div>
    );
  }
  if (loading) return <div className="max-w-3xl mx-auto px-4 py-10 animate-pulse h-64 bg-muted rounded-2xl" />;
  if (!row) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-10">
        <p className="text-sm text-red-600">{error || "Visit not found"}</p>
      </div>
    );
  }

  const st = VISIT_STATUS_LABEL[row.status] ?? VISIT_STATUS_LABEL.requested;
  const dealer = isDealerVisit(row);
  const isBuyerOwner = user?.id === row.buyerId;
  const isSupplierOwner = isSeller && user?.supplierId === row.supplierId;

  return (
    <div className="max-w-3xl mx-auto px-4 py-8">
      <button type="button" onClick={() => navigate("/factory-visits")} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-6">
        <ChevronLeft size={16} /> {dealer ? "Dealer visits" : "Factory visits"}
      </button>

      <div className="rounded-2xl border border-border bg-white p-6 space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-primary mb-1">{visitLabel(dealer)} #{row.id}</p>
            <h1 className="font-heading text-2xl font-bold">{row.supplierName}</h1>
            <p className="text-sm text-muted-foreground mt-1">
              {visitPurposeLabel(row.purpose)}
              {row.productName ? ` · ${row.productName}` : ""}
            </p>
          </div>
          <span className={`text-xs font-bold px-2.5 py-1 rounded-full border ${st.className}`}>{st.label}</span>
        </div>

        <div className="grid sm:grid-cols-2 gap-4 text-sm">
          <div className="rounded-xl bg-muted/40 p-3">
            <p className="text-xs font-semibold text-muted-foreground mb-1">Visit window</p>
            <p>Preferred {formatDateLabel(row.preferredDate)}</p>
            <p className="text-muted-foreground mt-1">Alternate {formatDateLabel(row.alternateDate)}</p>
            <p className="mt-1">Scheduled {formatDateLabel(row.scheduledAt)}</p>
          </div>
          <div className="rounded-xl bg-muted/40 p-3">
            <p className="text-xs font-semibold text-muted-foreground mb-1">Party</p>
            <p>{row.contactName} · {row.contactPhone}</p>
            <p className="text-muted-foreground mt-1">{row.city}</p>
            <p className="mt-1">{row.visitorCount} visitors · {row.visitorNames}</p>
          </div>
        </div>

        {row.note ? <p className="text-sm text-muted-foreground">{row.note}</p> : null}
        {row.sellerMessage ? <p className="text-sm rounded-xl bg-primary/5 p-3">{row.sellerMessage}</p> : null}
        {error ? <p className="text-sm text-red-600">{error}</p> : null}

        {isSupplierOwner && row.status === "requested" ? (
          <div className="space-y-3 border-t border-border pt-4">
            <input className="kb-field" type="date" value={scheduledDate} onChange={(e) => setScheduledDate(e.target.value)} />
            <textarea className="kb-field min-h-20" placeholder={dealer ? "Showroom address, timing, and contact person" : "Gate pass, timing, and host contact"} value={sellerMessage} onChange={(e) => setSellerMessage(e.target.value)} />
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={busy} className="kb-btn-primary px-4 py-2.5 text-sm" onClick={() => void run((token) => confirmFactoryVisit(token, row.id, { scheduledDate, sellerMessage }))}>
                Confirm visit
              </button>
              <button type="button" disabled={busy} className="border border-border px-4 py-2.5 rounded-xl text-sm font-semibold" onClick={() => void run((token) => declineFactoryVisit(token, row.id, sellerMessage))}>
                Decline
              </button>
            </div>
          </div>
        ) : null}

        {(isBuyerOwner || isSupplierOwner) && (row.status === "requested" || row.status === "confirmed") ? (
          <button type="button" disabled={busy} className="border border-border px-4 py-2.5 rounded-xl text-sm font-semibold" onClick={() => void run((token) => cancelFactoryVisit(token, row.id))}>
            Cancel visit
          </button>
        ) : null}

        {isSupplierOwner && row.status === "confirmed" ? (
          <button type="button" disabled={busy} className="kb-btn-primary px-4 py-2.5 text-sm" onClick={() => void run((token) => completeFactoryVisit(token, row.id))}>
            Mark visit complete
          </button>
        ) : null}
      </div>
    </div>
  );
}
