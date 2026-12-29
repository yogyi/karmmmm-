import { useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";
import { useAuth as useClerkAuth } from "@clerk/react";
import { Boxes, CheckCircle } from "lucide-react";
import { useGetProduct, useListProducts } from "@workspace/api-client-react";
import { useAuth } from "@/context/AuthContext";
import { PageHero } from "@/components/PageHero";
import { needsBuyerKyc } from "@/lib/buyerKyc";
import { createBulkOrder } from "@/lib/tradeOrders";
import { isAutomotiveProduct } from "@/lib/carOnRoadPrices";
import { OrderDeliveryNote } from "@/components/DeliveryTimes";
import { isAutomotiveSearch } from "@/lib/tradeLabels";

export function BulkOrderNewPage() {
  const [, navigate] = useLocation();
  const { user, isLoggedIn, isLoaded, profileReady } = useAuth();
  const { getToken } = useClerkAuth();
  const search = new URLSearchParams(typeof window !== "undefined" ? window.location.search : "");
  const productIdParam = Number(search.get("productId") || 0);
  const supplierIdParam = Number(search.get("supplierId") || 0);

  const [productSearch, setProductSearch] = useState("");
  const [selectedProductId, setSelectedProductId] = useState(
    Number.isFinite(productIdParam) && productIdParam > 0 ? productIdParam : 0,
  );
  const [quantity, setQuantity] = useState("");
  const [targetPrice, setTargetPrice] = useState("");
  const [deliveryCity, setDeliveryCity] = useState("");
  const [deliveryState, setDeliveryState] = useState("");
  const [deliveryPincode, setDeliveryPincode] = useState("");
  const [neededBy, setNeededBy] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [packagingNote, setPackagingNote] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [createdId, setCreatedId] = useState<number | null>(null);

  const { data: lockedProduct } = useGetProduct(selectedProductId, {
    query: { enabled: selectedProductId > 0 } as never,
  });
  const { data: catalog } = useListProducts(
    {
      search: productSearch || undefined,
      supplierId: supplierIdParam > 0 ? supplierIdParam : undefined,
      limit: 12,
      page: 1,
    } as never,
    { query: { enabled: selectedProductId <= 0 || !productIdParam } as never },
  );

  const product = lockedProduct;
  const minOrder = product?.minOrder ?? 1;
  const fleet = product ? isAutomotiveProduct(product) : isAutomotiveSearch(search);

  useEffect(() => {
    if (product && !quantity) setQuantity(String(product.minOrder || 1));
  }, [product, quantity]);

  useEffect(() => {
    if (!isLoaded || !profileReady || !isLoggedIn) return;
    if (user?.role === "seller") navigate("/bulk-orders");
    else if (user && needsBuyerKyc(user)) navigate("/buyer/verify");
  }, [isLoaded, profileReady, isLoggedIn, user, navigate]);

  const products = useMemo(() => catalog?.items ?? [], [catalog]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!isLoggedIn || !user || user.id <= 0) {
      navigate(`/login?mode=buyer&redirect=${encodeURIComponent(window.location.pathname + window.location.search)}`);
      return;
    }
    if (!product) {
      setError(fleet ? "Select a vehicle for this fleet enquiry." : "Select a product to place a bulk order.");
      return;
    }
    const qty = Math.floor(Number(quantity));
    if (!Number.isFinite(qty) || qty < minOrder) {
      setError(fleet ? `Enter at least ${minOrder} vehicle${minOrder === 1 ? "" : "s"}.` : `Quantity must be at least ${minOrder} ${product.unit}.`);
      return;
    }
    setSubmitting(true);
    try {
      const token = await getToken();
      if (!token) throw new Error("Please sign in");
      const created = await createBulkOrder(token, {
        productId: product.id,
        quantity: qty,
        targetPrice: targetPrice ? Number(targetPrice) : undefined,
        deliveryCity: deliveryCity.trim(),
        deliveryState: deliveryState.trim(),
        deliveryPincode: deliveryPincode.trim(),
        neededBy: neededBy || undefined,
        contactPhone: contactPhone.trim(),
        packagingNote: packagingNote.trim() || undefined,
        note: note.trim() || undefined,
        buyerName: user?.name || undefined,
      });
      setCreatedId(created.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : fleet ? "Could not send fleet enquiry" : "Could not place bulk order");
    } finally {
      setSubmitting(false);
    }
  }

  if (createdId) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center">
        <CheckCircle className="mx-auto text-primary mb-3" size={36} />
        <h1 className="font-heading text-2xl font-bold mb-2">{fleet ? "Fleet enquiry sent" : "Bulk order submitted"}</h1>
        <p className="text-sm text-muted-foreground mb-6">
          {fleet
            ? "The dealer will send a price per vehicle and delivery time. You can confirm the quote from your enquiry."
            : "The supplier will send a unit price and lead time. You can confirm the quote from your bulk orders."}
        </p>
        <button type="button" className="kb-btn-primary px-5 py-2.5" onClick={() => navigate(`/bulk-orders/${createdId}`)}>
          {fleet ? "View fleet enquiry" : "View bulk order"}
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 py-8">
      <PageHero
        compact
        eyebrow={fleet ? "Automotive" : "All categories"}
        title={fleet ? "Send a fleet enquiry" : "Place a bulk order"}
        description={
          fleet
            ? "Buying cars for your company, taxi or rental fleet? The dealer quotes a price per vehicle and delivery time, then you confirm."
            : "Order at or above the listing MOQ. The supplier quotes a unit price and lead time, then you confirm."
        }
      />

      <div className="grid md:grid-cols-3 gap-3 mb-6">
        {(fleet ? [
          { step: "1", title: "Share your requirement", body: "Tell us the car, number of vehicles and delivery city." },
          { step: "2", title: "Dealer quotes", body: "You receive a price per vehicle, total and delivery time." },
          { step: "3", title: "Confirm and take delivery", body: "Accept the quote. The dealer arranges delivery." },
        ] : [
          { step: "1", title: "Submit quantity", body: "Choose any in-stock product and the delivery city." },
          { step: "2", title: "Supplier quotes", body: "You receive a unit price, total and lead time." },
          { step: "3", title: "Confirm and fulfill", body: "Accept the quote. The supplier marks the order fulfilled." },
        ]).map((item) => (
          <div key={item.step} className="kb-card p-4">
            <p className="text-xs font-bold uppercase tracking-wider text-primary mb-1">Step {item.step}</p>
            <p className="font-semibold text-secondary">{item.title}</p>
            <p className="text-sm text-muted-foreground mt-1">{item.body}</p>
          </div>
        ))}
      </div>

      <form onSubmit={onSubmit} className="kb-card p-5 sm:p-6 space-y-5">
        <div>
          <label className="text-sm font-semibold text-secondary">{fleet ? "Vehicle" : "Product"}</label>
          {productIdParam > 0 && product ? (
            <div className="mt-2 rounded-xl border border-border bg-muted/30 p-3">
              <p className="font-semibold">{product.name}</p>
              <p className="text-xs text-muted-foreground mt-0.5">
                {product.supplierName}
                {fleet ? "" : ` · MOQ ${product.minOrder} ${product.unit}`} · {product.categoryName}
              </p>
            </div>
          ) : (
            <div className="mt-2 space-y-2">
              <input
                className="kb-field"
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                placeholder={fleet ? "Search cars" : "Search products across all categories"}
              />
              <div className="max-h-56 overflow-auto rounded-xl border border-border divide-y">
                {products.length === 0 ? (
                  <p className="p-3 text-sm text-muted-foreground">No matching products.</p>
                ) : (
                  products.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedProductId(item.id)}
                      className={`w-full text-left px-3 py-2.5 text-sm hover:bg-muted ${selectedProductId === item.id ? "bg-primary/5" : ""}`}
                    >
                      <span className="font-medium">{item.name}</span>
                      <span className="block text-xs text-muted-foreground">
                        {item.supplierName}
                        {isAutomotiveProduct(item) ? "" : ` · MOQ ${item.minOrder} ${item.unit}`}
                      </span>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {product ? <OrderDeliveryNote product={product} /> : null}

        <div className="grid sm:grid-cols-2 gap-4">
          <label className="text-sm font-semibold text-secondary">
            {fleet ? "Number of vehicles" : `Quantity ${product ? `(${product.unit})` : ""}`}
            <input className="kb-field mt-1.5" type="number" min={minOrder} value={quantity} onChange={(e) => setQuantity(e.target.value)} required />
          </label>
          <label className="text-sm font-semibold text-secondary">
            {fleet ? "Target price per vehicle (optional)" : "Target price per unit (optional)"}
            <input className="kb-field mt-1.5" type="number" min={0} step="0.01" value={targetPrice} onChange={(e) => setTargetPrice(e.target.value)} />
          </label>
          <label className="text-sm font-semibold text-secondary">
            Delivery city
            <input className="kb-field mt-1.5" value={deliveryCity} onChange={(e) => setDeliveryCity(e.target.value)} required />
          </label>
          <label className="text-sm font-semibold text-secondary">
            State
            <input className="kb-field mt-1.5" value={deliveryState} onChange={(e) => setDeliveryState(e.target.value)} required />
          </label>
          <label className="text-sm font-semibold text-secondary">
            Pincode
            <input className="kb-field mt-1.5" value={deliveryPincode} onChange={(e) => setDeliveryPincode(e.target.value)} required />
          </label>
          <label className="text-sm font-semibold text-secondary">
            Needed by (optional)
            <input className="kb-field mt-1.5" type="date" value={neededBy} onChange={(e) => setNeededBy(e.target.value)} />
          </label>
          <label className="text-sm font-semibold text-secondary sm:col-span-2">
            Contact phone
            <input className="kb-field mt-1.5" value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} required />
          </label>
        </div>

        <label className="block text-sm font-semibold text-secondary">
          {fleet ? "Variant, colour and fuel preference" : "Packaging or grade notes"}
          <textarea className="kb-field mt-1.5 min-h-20" placeholder={fleet ? "For example: 3 white ZXi petrol and 2 silver VXi CNG" : undefined} value={packagingNote} onChange={(e) => setPackagingNote(e.target.value)} />
        </label>
        <label className="block text-sm font-semibold text-secondary">
          Additional notes
          <textarea className="kb-field mt-1.5 min-h-20" value={note} onChange={(e) => setNote(e.target.value)} />
        </label>

        {error ? <p className="text-sm text-red-600">{error}</p> : null}

        <button type="submit" disabled={submitting} className="kb-btn-primary w-full sm:w-auto px-6 py-3 inline-flex items-center justify-center gap-2 disabled:opacity-60">
          <Boxes size={16} />
          {submitting ? "Submitting…" : fleet ? "Send fleet enquiry" : "Submit bulk order"}
        </button>
      </form>
    </div>
  );
}
