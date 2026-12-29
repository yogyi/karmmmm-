import { useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";
import { useAuth as useClerkAuth } from "@clerk/react";
import { Building2, CheckCircle } from "lucide-react";
import { useGetProduct, useGetSupplier, useListProducts, useListSuppliers } from "@workspace/api-client-react";
import { useAuth } from "@/context/AuthContext";
import { PageHero } from "@/components/PageHero";
import { needsBuyerKyc } from "@/lib/buyerKyc";
import { createFactoryVisit } from "@/lib/tradeOrders";
import { isAutomotiveProduct } from "@/lib/carOnRoadPrices";
import { HOME_TEST_DRIVE_DAYS, formatDays } from "@/lib/deliveryTimes";
import {
  DEALER_VISIT_PURPOSE_LABEL,
  FACTORY_VISIT_PURPOSE_LABEL,
  isAutomotiveSearch,
} from "@/lib/tradeLabels";

export function FactoryVisitNewPage() {
  const [, navigate] = useLocation();
  const { user, isLoggedIn, isLoaded, profileReady } = useAuth();
  const { getToken } = useClerkAuth();
  const search = new URLSearchParams(typeof window !== "undefined" ? window.location.search : "");
  const supplierIdParam = Number(search.get("supplierId") || 0);
  const productIdParam = Number(search.get("productId") || 0);

  const [supplierSearch, setSupplierSearch] = useState("");
  const [supplierId, setSupplierId] = useState(supplierIdParam > 0 ? supplierIdParam : 0);
  const [contactName, setContactName] = useState(user?.name ?? "");
  const [contactPhone, setContactPhone] = useState("");
  const [city, setCity] = useState("");
  const [preferredDate, setPreferredDate] = useState("");
  const [alternateDate, setAlternateDate] = useState("");
  const [visitorCount, setVisitorCount] = useState("2");
  const [visitorNames, setVisitorNames] = useState("");
  const [purpose, setPurpose] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [createdId, setCreatedId] = useState<number | null>(null);

  const { data: supplier } = useGetSupplier(supplierId, { query: { enabled: supplierId > 0 } as never });
  const { data: product } = useGetProduct(productIdParam, { query: { enabled: productIdParam > 0 } as never });
  const { data: supplierList } = useListSuppliers(
    { search: supplierSearch || undefined, limit: 8, page: 1 } as never,
    { query: { enabled: supplierIdParam <= 0 } as never },
  );

  const { data: supplierProducts } = useListProducts(
    { supplierId, limit: 12, page: 1 } as never,
    { query: { enabled: supplierId > 0 && productIdParam <= 0 } as never },
  );
  const supplierItems = supplierProducts?.items ?? [];
  const dealer = product
    ? isAutomotiveProduct(product)
    : supplierItems.length > 0
      ? supplierItems.every((item) => isAutomotiveProduct(item))
      : isAutomotiveSearch(search);
  const purposeLabels = dealer ? DEALER_VISIT_PURPOSE_LABEL : FACTORY_VISIT_PURPOSE_LABEL;
  const selectedPurpose = purpose in purposeLabels ? purpose : Object.keys(purposeLabels)[0];

  useEffect(() => {
    if (user?.name && !contactName) setContactName(user.name);
  }, [user?.name, contactName]);

  useEffect(() => {
    if (product?.supplierId && supplierId <= 0) setSupplierId(product.supplierId);
  }, [product?.supplierId, supplierId]);

  useEffect(() => {
    if (!isLoaded || !profileReady || !isLoggedIn) return;
    if (user?.role === "seller") navigate("/factory-visits");
    else if (user && needsBuyerKyc(user)) navigate("/buyer/verify");
  }, [isLoaded, profileReady, isLoggedIn, user, navigate]);

  const suppliers = useMemo(() => supplierList?.items ?? [], [supplierList]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!isLoggedIn || !user || user.id <= 0) {
      navigate(`/login?mode=buyer&redirect=${encodeURIComponent(window.location.pathname + window.location.search)}`);
      return;
    }
    if (!supplierId) {
      setError(dealer ? "Choose a dealer to visit." : "Choose a supplier to visit.");
      return;
    }
    setSubmitting(true);
    try {
      const token = await getToken();
      if (!token) throw new Error("Please sign in");
      const created = await createFactoryVisit(token, {
        supplierId,
        productId: productIdParam > 0 ? productIdParam : undefined,
        contactName: contactName.trim(),
        contactPhone: contactPhone.trim(),
        city: city.trim(),
        preferredDate,
        alternateDate: alternateDate || undefined,
        visitorCount: Number(visitorCount),
        visitorNames: visitorNames.trim(),
        purpose: selectedPurpose,
        note: note.trim() || undefined,
        buyerName: user?.name || undefined,
      });
      setCreatedId(created.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit visit request");
    } finally {
      setSubmitting(false);
    }
  }

  if (createdId) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center">
        <CheckCircle className="mx-auto text-primary mb-3" size={36} />
        <h1 className="font-heading text-2xl font-bold mb-2">{dealer ? "Dealer visit requested" : "Visit request sent"}</h1>
        <p className="text-sm text-muted-foreground mb-6">
          The {dealer ? "dealer" : "supplier"} will confirm a date and share visit instructions.
        </p>
        <button type="button" className="kb-btn-primary px-5 py-2.5" onClick={() => navigate(`/factory-visits/${createdId}`)}>
          View request
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 py-8">
      <PageHero
        compact
        eyebrow={dealer ? "Automotive" : "Plant access"}
        title={dealer ? "Request a dealer visit" : "Request a factory visit"}
        description={
          dealer
            ? "Meet the dealer to inspect the car, take a test drive, or discuss price and finance."
            : "Ask a supplier to host your team for a quality audit, sample review, or bulk negotiation."
        }
      />

      <form onSubmit={onSubmit} className="kb-card p-5 sm:p-6 space-y-5">
        <div>
          <label className="text-sm font-semibold text-secondary">{dealer ? "Dealer" : "Supplier"}</label>
          {supplier ? (
            <div className="mt-2 rounded-xl border border-border bg-muted/30 p-3">
              <p className="font-semibold">{supplier.companyName}</p>
              <p className="text-xs text-muted-foreground mt-0.5">
                {supplier.location}
                {product ? ` · ${product.name}` : ""}
              </p>
            </div>
          ) : (
            <div className="mt-2 space-y-2">
              <input
                className="kb-field"
                value={supplierSearch}
                onChange={(e) => setSupplierSearch(e.target.value)}
                placeholder="Search suppliers"
              />
              <div className="max-h-48 overflow-auto rounded-xl border border-border divide-y">
                {suppliers.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSupplierId(item.id)}
                    className="w-full text-left px-3 py-2.5 text-sm hover:bg-muted"
                  >
                    <span className="font-medium">{item.companyName}</span>
                    <span className="block text-xs text-muted-foreground">{item.location}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <label className="text-sm font-semibold text-secondary">
            Contact name
            <input className="kb-field mt-1.5" value={contactName} onChange={(e) => setContactName(e.target.value)} required />
          </label>
          <label className="text-sm font-semibold text-secondary">
            Contact phone
            <input className="kb-field mt-1.5" value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} required />
          </label>
          <label className="text-sm font-semibold text-secondary">
            Your city
            <input className="kb-field mt-1.5" value={city} onChange={(e) => setCity(e.target.value)} required />
          </label>
          <label className="text-sm font-semibold text-secondary">
            Purpose
            <select className="kb-field mt-1.5" value={selectedPurpose} onChange={(e) => setPurpose(e.target.value)}>
              {Object.entries(purposeLabels).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </label>
          <label className="text-sm font-semibold text-secondary">
            Preferred date
            <input className="kb-field mt-1.5" type="date" value={preferredDate} onChange={(e) => setPreferredDate(e.target.value)} required />
          </label>
          <label className="text-sm font-semibold text-secondary">
            Alternate date
            <input className="kb-field mt-1.5" type="date" value={alternateDate} onChange={(e) => setAlternateDate(e.target.value)} />
          </label>
          <label className="text-sm font-semibold text-secondary">
            Visitor count
            <input className="kb-field mt-1.5" type="number" min={1} max={20} value={visitorCount} onChange={(e) => setVisitorCount(e.target.value)} required />
          </label>
          <label className="text-sm font-semibold text-secondary">
            Visitor names
            <input className="kb-field mt-1.5" value={visitorNames} onChange={(e) => setVisitorNames(e.target.value)} required />
          </label>
        </div>

        {dealer && selectedPurpose === "test_drive" ? (
          <p className="rounded-xl border border-primary/20 bg-primary/5 p-3 text-sm text-muted-foreground">
            <span className="font-semibold text-secondary">Prefer a test drive at home?</span> It takes{" "}
            {formatDays(HOME_TEST_DRIVE_DAYS)} on average in Delhi/NCR and Punjab. Add your address in the notes below.
          </p>
        ) : null}

        <label className="block text-sm font-semibold text-secondary">
          Visit notes
          <textarea
            className="kb-field mt-1.5 min-h-24"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={
              dealer
                ? "Cars or variants you want to see, test drive needs, or preferred time"
                : "Products you want to inspect, quality checks, or timing constraints"
            }
          />
        </label>

        {error ? <p className="text-sm text-red-600">{error}</p> : null}

        <button type="submit" disabled={submitting} className="kb-btn-primary w-full sm:w-auto px-6 py-3 inline-flex items-center justify-center gap-2 disabled:opacity-60">
          <Building2 size={16} />
          {submitting ? "Sending…" : dealer ? "Request dealer visit" : "Submit visit request"}
        </button>
      </form>
    </div>
  );
}
