import { useEffect, useRef } from "react";
import { useLocation } from "wouter";
import {
  Search,
  FileText,
  Heart,
  MessageSquare,
  Clock,
  ArrowRight,
  Package,
  Building2,
  Sparkles,
} from "lucide-react";
import { useListRfqs, useGetFeaturedProducts } from "@workspace/api-client-react";
import { useAuth } from "@/context/AuthContext";
import { useShortlist } from "@/hooks/useShortlist";
import { useSwitchAccountRole } from "@/components/SwitchRoleDialog";
import { clearPendingWorkspace, getPendingWorkspace, getStoredAuthMode } from "@/lib/authMode";
import { PageHero } from "@/components/PageHero";
import { needsBuyerKyc } from "@/lib/buyerKyc";

const statusLabel: Record<string, { label: string; className: string }> = {
  pending: { label: "Open for quotes", className: "bg-yellow-100 text-yellow-800" },
  responded: { label: "Quotes in", className: "bg-blue-100 text-blue-800" },
  accepted: { label: "Deal closed", className: "bg-green-100 text-green-800" },
  pending_confirm: { label: "Awaiting confirm", className: "bg-amber-100 text-amber-900" },
  rejected: { label: "Cancelled", className: "bg-red-100 text-red-700" },
};

/**
 * Alibaba-style Buyer Central — sourcing hub after buyer sign-in.
 */
export function BuyerCentralPage() {
  const [, navigate] = useLocation();
  const { user, isLoggedIn, isLoaded, profileReady } = useAuth();
  const { count: shortlistCount } = useShortlist();
  const { switchTo, switching } = useSwitchAccountRole();
  const sellerSwitchTried = useRef(false);
  const listParams =
    user && user.id > 0 ? { buyerId: user.id } : undefined;
  const {
    data: rfqs,
    isLoading: loadingRfqs,
    isError: rfqsError,
    refetch: refetchRfqs,
  } = useListRfqs(listParams, {
    query: {
      enabled: isLoggedIn && !!user && user.id > 0 && !!profileReady,
      refetchOnMount: true,
      refetchOnWindowFocus: true,
      refetchInterval: 60_000,
      staleTime: 20_000,
    } as any,
  });
  const { data: featured } = useGetFeaturedProducts();

  useEffect(() => {
    if (!isLoaded || !profileReady) return;
    if (!isLoggedIn) {
      navigate("/login?mode=buyer&redirect=/buyer");
      return;
    }
    if (user?.role === "buyer") {
      clearPendingWorkspace();
      if (needsBuyerKyc(user)) {
        navigate("/buyer/verify");
      }
      return;
    }
    if (user?.role !== "seller") return;
    // After login?mode=buyer the role may still be seller for a moment —
    // finish the switch instead of bouncing to Seller Central.
    const wantsBuyer =
      getPendingWorkspace() === "buyer" || getStoredAuthMode() === "buyer";
    if (wantsBuyer || switching) {
      if (sellerSwitchTried.current || switching) return;
      sellerSwitchTried.current = true;
      void switchTo("buyer", { activateIfMissing: true });
      return;
    }
    navigate("/seller");
  }, [isLoaded, profileReady, isLoggedIn, user?.role, navigate, switchTo, switching]);

  if (!isLoaded || !profileReady || !isLoggedIn || user?.role === "seller" || needsBuyerKyc(user)) {
    return (
      <div className="min-h-[40vh] flex items-center justify-center">
        <span className="text-sm text-muted-foreground">Opening buyer account…</span>
      </div>
    );
  }

  // API already scopes to this buyer — don't re-filter by id (can hide rows if profile lags).
  const myRfqs = rfqs ?? [];
  const openCount = myRfqs.filter((r) => r.status === "pending" || r.status === "responded").length;
  const repliedCount = myRfqs.filter((r) => r.status === "responded").length;
  const products = Array.isArray(featured) ? featured.slice(0, 4) : [];

  return (
    <div>
      <PageHero
        eyebrow="Buyer Central"
        title={
          <>
            Welcome{user?.name ? `, ${user.name.split(" ")[0]}` : ""}
          </>
        }
        description="Source products, send RFQs, and manage supplier replies — your buyer workspace on Karm Baba."
        actions={
          <>
            <button
              type="button"
              onClick={() => navigate("/products")}
              className="inline-flex items-center gap-2 kb-btn-primary px-5 py-2.5 text-sm"
            >
              <Search size={16} /> Find products
            </button>
            <button
              type="button"
              onClick={() => navigate("/rfq/new")}
              className="inline-flex items-center gap-2 bg-white/10 hover:bg-white/15 border border-white/25 text-white px-5 py-2.5 rounded-xl text-sm font-semibold"
            >
              <FileText size={16} /> Request quote
            </button>
            <button
              type="button"
              onClick={() => navigate("/shortlist")}
              className="inline-flex items-center gap-2 bg-white/10 hover:bg-white/15 border border-white/25 text-white px-5 py-2.5 rounded-xl text-sm font-semibold"
            >
              <Heart size={16} /> Shortlist ({shortlistCount})
            </button>
          </>
        }
      />

      <div className="max-w-6xl mx-auto px-3 sm:px-4 py-6 sm:py-8 space-y-6 sm:space-y-8 min-w-0">
        {/* Stats */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <Stat
            icon={<FileText size={18} />}
            label="My RFQs"
            value={myRfqs.length}
            loading={loadingRfqs}
            onClick={() => navigate("/rfq")}
          />
          <Stat
            icon={<Clock size={18} />}
            label="Open inquiries"
            value={openCount}
            loading={loadingRfqs}
            onClick={() => navigate("/rfq")}
          />
          <Stat
            icon={<MessageSquare size={18} />}
            label="Seller replies"
            value={repliedCount}
            loading={loadingRfqs}
            onClick={() => navigate("/rfq")}
          />
          <Stat
            icon={<Heart size={18} />}
            label="Shortlisted"
            value={shortlistCount}
            onClick={() => navigate("/shortlist")}
          />
        </div>

        {rfqsError && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 flex flex-wrap items-center justify-between gap-3">
            <span>Could not load your RFQs. Check your connection and try again.</span>
            <button
              type="button"
              onClick={() => void refetchRfqs()}
              className="font-semibold underline"
            >
              Retry
            </button>
          </div>
        )}

        {/* How sourcing works */}
        <section className="kb-card p-6">
          <div className="flex items-center gap-2 mb-4">
            <Sparkles size={18} className="text-primary" />
            <h2 className="font-semibold text-foreground">How sourcing works</h2>
          </div>
          <div className="grid sm:grid-cols-4 gap-4">
            {[
              { step: "1", title: "Find products", desc: "Browse categories & suppliers" },
              { step: "2", title: "Send RFQ", desc: "Ask for price & MOQ" },
              { step: "3", title: "Compare quotes", desc: "Review competing seller offers" },
              { step: "4", title: "Accept & close", desc: "Award one quote to lock the deal" },
            ].map((s) => (
              <div key={s.step} className="rounded-xl bg-muted/40 p-4">
                <div className="w-7 h-7 rounded-full bg-primary text-white text-xs font-bold flex items-center justify-center mb-2">
                  {s.step}
                </div>
                <div className="font-medium text-sm text-foreground">{s.title}</div>
                <div className="text-xs text-muted-foreground mt-0.5">{s.desc}</div>
              </div>
            ))}
          </div>
        </section>

        <div className="grid lg:grid-cols-5 gap-6">
          {/* Inquiries */}
          <section className="lg:col-span-3 kb-card overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-border">
              <h2 className="font-semibold text-foreground flex items-center gap-2">
                <MessageSquare size={18} className="text-muted-foreground" />
                My inquiries
              </h2>
              <button
                type="button"
                onClick={() => navigate("/rfq")}
                className="text-sm text-primary font-medium inline-flex items-center gap-1"
              >
                View all <ArrowRight size={14} />
              </button>
            </div>
            <div className="divide-y divide-border">
              {loadingRfqs && (
                <div className="p-8 text-center text-sm text-muted-foreground">Loading…</div>
              )}
              {!loadingRfqs && myRfqs.length === 0 && (
                <div className="p-8 text-center">
                  <Package size={28} className="mx-auto text-muted-foreground mb-2" />
                  <p className="text-sm text-muted-foreground mb-4">
                    No RFQs yet. Start by posting a request for quotation.
                  </p>
                  <button
                    type="button"
                    onClick={() => navigate("/rfq/new")}
                    className="bg-primary text-white px-4 py-2 rounded-xl text-sm font-semibold"
                  >
                    Request your first quote
                  </button>
                </div>
              )}
              {myRfqs.slice(0, 5).map((rfq) => {
                const st = statusLabel[rfq.status] ?? statusLabel.pending;
                return (
                  <button
                    key={rfq.id}
                    type="button"
                    onClick={() => navigate(`/rfq/${rfq.id}`)}
                    className="w-full text-left px-5 py-4 hover:bg-muted/40 transition-colors flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-sm text-foreground truncate">
                        {rfq.productName && rfq.productName !== "null"
                          ? rfq.productName
                          : "Untitled inquiry"}
                      </div>
                      <div className="text-xs text-muted-foreground mt-0.5 truncate">
                        Qty {rfq.quantity} {rfq.unit}
                        {rfq.supplierName ? ` · ${rfq.supplierName}` : ""}
                      </div>
                    </div>
                    <span className={`shrink-0 text-[11px] font-medium px-2 py-0.5 rounded-full ${st.className}`}>
                      {st.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Continue sourcing */}
          <section className="lg:col-span-2 space-y-4">
            <div className="kb-card p-5">
              <h2 className="font-semibold text-foreground mb-3 flex items-center gap-2">
                <Building2 size={18} className="text-muted-foreground" />
                Quick links
              </h2>
              <div className="space-y-2">
                {[
                  { label: "Browse all products", path: "/products" },
                  { label: "Verified suppliers", path: "/suppliers?verified=true" },
                  { label: "My shortlist", path: "/shortlist" },
                  { label: "My sample orders", path: "/sample-orders" },
                  { label: "Place a bulk order", path: "/bulk-orders/new" },
                  { label: "My bulk orders", path: "/bulk-orders" },
                  { label: "Request a factory visit", path: "/factory-visits/new" },
                  { label: "Post a new RFQ", path: "/rfq/new" },
                ].map((l) => (
                  <button
                    key={l.path}
                    type="button"
                    onClick={() => navigate(l.path)}
                    className="w-full flex items-center justify-between rounded-xl border border-border px-3 py-2.5 text-sm hover:bg-muted transition-colors"
                  >
                    {l.label}
                    <ArrowRight size={14} className="text-muted-foreground" />
                  </button>
                ))}
              </div>
            </div>

            {products.length > 0 && (
              <div className="kb-card p-5">
                <div className="flex items-center justify-between mb-3">
                  <h2 className="font-semibold text-foreground text-sm">Recommended for you</h2>
                  <button
                    type="button"
                    onClick={() => navigate("/products")}
                    className="text-xs text-primary font-medium"
                  >
                    More
                  </button>
                </div>
                <div className="space-y-3">
                  {products.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => navigate(`/products/${p.id}`)}
                      className="w-full flex gap-3 text-left hover:bg-muted/50 rounded-xl p-1.5 -m-1.5 transition-colors"
                    >
                      <img
                        src={p.imageUrl}
                        alt=""
                        className="w-14 h-14 rounded-lg object-cover bg-muted shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-medium truncate">{p.name}</div>
                        <div className="text-xs text-muted-foreground">
                          ₹{Number(p.minPrice).toLocaleString()} – ₹
                          {Number(p.maxPrice).toLocaleString()} / {p.unit}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>
        </div>

        <p className="text-center text-xs text-muted-foreground pb-4">
          Want to sell instead?{" "}
          <button
            type="button"
            disabled={switching}
            onClick={() => void switchTo("seller")}
            className="text-primary font-medium hover:underline disabled:opacity-50"
          >
            {switching ? "Switching…" : "Switch to Seller Central"}
          </button>
        </p>
      </div>
    </div>
  );
}

function Stat({
  icon,
  label,
  value,
  loading,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
  loading?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="kb-stat p-4 text-left hover:border-primary/40 transition-all w-full"
    >
      <div className="flex items-center gap-2 text-muted-foreground mb-2">
        <span className="w-8 h-8 rounded-xl bg-accent text-primary flex items-center justify-center shrink-0">
          {icon}
        </span>
        <span className="text-xs font-semibold">{label}</span>
      </div>
      <div className="text-2xl font-heading font-bold text-secondary">
        {loading ? "—" : value}
      </div>
    </button>
  );
}
