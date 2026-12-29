import { useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { useAuth as useClerkAuth } from "@clerk/react";
import { CheckCircle, ChevronLeft, Package, Pencil, Send, Star, AlertCircle, Shield, Truck, Clock, Tag, Heart, MapPin, Boxes, Building2 } from "lucide-react";
import { motion } from "framer-motion";
import { useGetProduct, useGetSupplier, useListReviews, useCreateRfq, useCreateReview, useListProducts, getGetRfqQueryKey, getGetProductQueryKey, getListProductsQueryKey } from "@workspace/api-client-react";
import { StarRating } from "@/components/StarRating";
import { useAuth } from "@/context/AuthContext";
import { useQueryClient } from "@tanstack/react-query";
import { getListReviewsQueryKey } from "@workspace/api-client-react";
import { useShortlist } from "@/hooks/useShortlist";
import { ProductImage, resolveProductImageUrl } from "@/components/ProductImage";
import { CarListingPrice, CarOnRoadPriceCard } from "@/components/CarOnRoadPrice";
import { CarBookingDialog } from "@/components/CarBookingDialog";
import { isAutomotiveProduct } from "@/lib/carOnRoadPrices";
import { ProductDeliveryTimes } from "@/components/DeliveryTimes";
import { formatDays, sampleDays } from "@/lib/deliveryTimes";
import { AUTOMOTIVE_PARAM, bulkLabel, visitLabel } from "@/lib/tradeLabels";
import { invalidateRfqQueries } from "@/lib/rfqQueries";
import { formatInr, formatUsd, splitMarketBlock } from "@/lib/marketPrices";
import { formatPriceRange } from "@/lib/utils";
import {
  clampSampleGrams,
  createSampleOrder,
  quoteSampleFreight,
  SAMPLE_COUNTRIES,
  SAMPLE_GRAM_MAX,
  SAMPLE_GRAM_MIN,
  type SampleFreightQuote,
  type SampleOrder,
} from "@/lib/sampleOrders";
import { paySampleFreight } from "@/lib/sampleFreightPayment";
import {
  buildWhatsappE164,
  dialCodeForCountry,
  PHONE_DIAL_CODES,
} from "@/lib/phoneDialCodes";

function hasProductReviews(product: { rating?: number | null; reviewCount?: number | null }) {
  return product.reviewCount != null && product.reviewCount > 0 && product.rating != null;
}

function cleanProductCopy(text: string) {
  return text
    .replace(/\s*(?:Site link|Source):\s*https?:\/\/\S+/gi, "")
    .replace(/\s*https?:\/\/\S+/gi, "")
    .trim();
}

function SupplierListingDetails({
  supplier,
  fallbackLocation,
}: {
  supplier?: {
    gstin?: string | null;
    location?: string | null;
    country?: string | null;
    mainProducts?: string[] | null;
    responseRate?: number | null;
    responseTime?: string | null;
    productCount?: number | null;
    certifications?: string[] | null;
    yearsInBusiness?: number | null;
  } | null;
  fallbackLocation?: string | null;
}) {
  const location = [supplier?.location || fallbackLocation, supplier?.country]
    .filter((value): value is string => Boolean(value && value.trim()))
    .filter((value, index, all) => index === 0 || !all[0].toLowerCase().includes(value.toLowerCase()))
    .join(", ");
  const gstin = supplier?.gstin?.trim();
  const mainProducts = supplier?.mainProducts?.filter(Boolean) ?? [];
  const certifications = supplier?.certifications?.filter(Boolean) ?? [];

  return (
    <div className="mt-3 pt-3 border-t border-border space-y-2 text-xs text-muted-foreground">
      {gstin ? (
        <div className="text-foreground">
          GSTIN: <span className="font-semibold tracking-wide">{gstin}</span>
        </div>
      ) : null}
      {location ? (
        <div className="flex items-center gap-1.5">
          <MapPin size={12} className="text-primary shrink-0" />
          <span>{location}</span>
        </div>
      ) : null}
      <div className="grid grid-cols-2 gap-x-3 gap-y-1.5">
        {supplier?.productCount != null ? (
          <div>Products listed: <span className="font-semibold text-foreground">{supplier.productCount}</span></div>
        ) : null}
        {supplier?.responseRate != null ? (
          <div>Response rate: <span className="font-semibold text-foreground">{supplier.responseRate}%</span></div>
        ) : null}
        {supplier?.responseTime ? (
          <div>Response time: <span className="font-semibold text-foreground">{supplier.responseTime}</span></div>
        ) : null}
        {supplier?.yearsInBusiness ? (
          <div>Years in business: <span className="font-semibold text-foreground">{supplier.yearsInBusiness}</span></div>
        ) : null}
      </div>
      {mainProducts.length > 0 ? (
        <div>
          Main products: <span className="font-semibold text-foreground">{mainProducts.join(", ")}</span>
        </div>
      ) : null}
      {certifications.length > 0 ? (
        <div>
          Certifications: <span className="font-semibold text-foreground">{certifications.join(", ")}</span>
        </div>
      ) : null}
    </div>
  );
}

export function ProductDetailPage({ params }: { params: { id: string } }) {
  const [, navigate] = useLocation();
  const { user } = useAuth();
  const { getToken } = useClerkAuth();
  const qc = useQueryClient();
  const rfqDialogRef = useRef<HTMLDivElement>(null);

  const isSeller = user?.role === "seller";
  const catalogBack = isSeller ? "/seller?tab=products" : "/products";
  const catalogBackLabel = isSeller ? "Back to My Products" : "Back to Products";

  const productId = Number(params.id);
  const { data: product, isLoading, isError, isFetched, refetch } = useGetProduct(productId, { query: { enabled: !!productId } as any });
  const { data: listingSupplier } = useGetSupplier(product?.supplierId ?? 0, {
    query: { enabled: !!product?.supplierId } as any,
  });
  const { data: reviews } = useListReviews({ productId }, { query: { enabled: !!productId } as any });
  const { data: related } = useListProducts(
    { categoryId: product?.categoryId, limit: 4, page: 1 },
    { query: { enabled: !!product?.categoryId && !isSeller } as any },
  );
  const { toggle, has } = useShortlist();

  const [selectedImg, setSelectedImg] = useState(0);
  const [marketIndex, setMarketIndex] = useState(0);
  const { text: productCopy, markets } = splitMarketBlock(product?.description);
  const selectedMarket = markets[marketIndex] ?? markets[0];

  useEffect(() => {
    const fob = markets.findIndex((row) => /mundra/i.test(row.label));
    setMarketIndex(fob >= 0 ? fob : 0);
  }, [product?.id]);
  const [rfqOpen, setRfqOpen] = useState(false);
  const [rfqForm, setRfqForm] = useState({ quantity: "", unit: product?.unit ?? "piece", targetPrice: "", description: "", buyerName: user?.name ?? "", buyerEmail: user?.email ?? "" });
  const [rfqSuccess, setRfqSuccess] = useState(false);
  const [rfqError, setRfqError] = useState("");
  const [bookingOpen, setBookingOpen] = useState(false);
  const [carVariant, setCarVariant] = useState("");
  const [sampleOpen, setSampleOpen] = useState(false);
  const [sampleSuccess, setSampleSuccess] = useState(false);
  const [sampleError, setSampleError] = useState("");
  const [samplePending, setSamplePending] = useState(false);
  const [sampleQuote, setSampleQuote] = useState<SampleFreightQuote | null>(null);
  const [samplePaid, setSamplePaid] = useState<SampleOrder | null>(null);
  const [sampleForm, setSampleForm] = useState({
    quantity: String(SAMPLE_GRAM_MIN),
    note: "",
    shipName: user?.name ?? "",
    shipPhone: "",
    shipPhoneDial: "91",
    shipAddress: "",
    shipCity: "",
    shipState: "",
    shipPincode: "",
    shipCountry: "India",
  });
  const [reviewForm, setReviewForm] = useState({ rating: 5, comment: "" });
  const [reviewMsg, setReviewMsg] = useState("");

  const createRfq = useCreateRfq();
  const createReview = useCreateReview();
  const sampleKind = product?.sampleKind ?? "none";
  const sampleEligible = sampleKind !== "none";
  const isSwatch = sampleKind === "swatch";
  const sampleCta = isSwatch ? "Request free swatch" : "Request sample";
  const isOwnListing =
    isSeller &&
    product != null &&
    user?.supplierId != null &&
    user.supplierId === product.supplierId;

  useEffect(() => {
    if (!rfqOpen) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const root = rfqDialogRef.current;
    const focusables = root?.querySelectorAll<HTMLElement>(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
    );
    focusables?.[0]?.focus();

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        setRfqOpen(false);
        setRfqSuccess(false);
        return;
      }
      if (e.key !== "Tab" || !root || !focusables?.length) return;
      const list = Array.from(focusables);
      const first = list[0];
      const last = list[list.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      previouslyFocused?.focus?.();
    };
  }, [rfqOpen]);

  const sampleTime = product ? sampleDays(product, sampleForm.shipCountry) : null;

  function requestQuickerDelivery() {
    if (!product) return;
    if (!user || user.id <= 0) {
      navigate(`/login?mode=buyer&redirect=${encodeURIComponent(`/products/${product.id}`)}`);
      return;
    }
    setRfqForm((form) => ({
      ...form,
      quantity: form.quantity || "1",
      unit: product.unit,
      description: [
        "Quicker delivery request",
        `First choice: ${product.name}${carVariant ? `, ${carVariant}` : ""}`,
        "Preferred colour: ",
        "Other variants or colours accepted: ",
        "Delivery city: ",
        "Can collect from another city (yes/no): ",
        "Latest date needed: ",
        "Phone number: ",
      ].join("\n"),
    }));
    setRfqOpen(true);
  }

  async function handleRfqSubmit(e: React.FormEvent) {
    e.preventDefault();
    setRfqError("");
    if (!user || user.id <= 0) {
      setRfqError("Please sign in to send an RFQ.");
      return;
    }
    if (!rfqForm.quantity || !rfqForm.buyerName || !rfqForm.buyerEmail) {
      setRfqError("Please fill all required fields.");
      return;
    }
    try {
      const created = await createRfq.mutateAsync({
        data: {
          productId: product?.id,
          productName: product?.name ?? "",
          categoryId: product?.categoryId,
          // Open marketplace — all sellers can quote. Use supplier profile RFQ for directed.
          buyerName: rfqForm.buyerName,
          buyerEmail: rfqForm.buyerEmail,
          quantity: Number(rfqForm.quantity),
          unit: rfqForm.unit || product?.unit || "piece",
          targetPrice: rfqForm.targetPrice ? Number(rfqForm.targetPrice) : undefined,
          description: rfqForm.description || undefined,
        },
      });
      if (created?.id) {
        qc.setQueryData(getGetRfqQueryKey(created.id), created);
      }
      await invalidateRfqQueries(qc, { rfqId: created?.id });
      setRfqSuccess(true);
    } catch (err) {
      const msg =
        err && typeof err === "object" && "message" in err
          ? String((err as { message: string }).message)
          : "";
      setRfqError(
        msg.includes("401") || msg.includes("Authentication")
          ? "Please sign in to send an RFQ."
          : msg.replace(/^HTTP \d+ [^:]+:\s*/, "") || "Failed to send RFQ. Please try again.",
      );
    }
  }

  useEffect(() => {
    if (!sampleOpen) return;
    let cancelled = false;
    const qty = isSwatch ? 1 : clampSampleGrams(Number(sampleForm.quantity));
    void (async () => {
      try {
        const token = await getToken();
        if (!token) return;
        const quote = await quoteSampleFreight(token, {
          country: sampleForm.shipCountry,
          state: sampleForm.shipState,
          city: sampleForm.shipCity,
          pincode: sampleForm.shipPincode,
          quantity: qty,
        });
        if (!cancelled) setSampleQuote(quote);
      } catch {
        if (!cancelled) setSampleQuote(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [
    sampleOpen,
    isSwatch,
    sampleForm.quantity,
    sampleForm.shipCountry,
    sampleForm.shipState,
    sampleForm.shipCity,
    sampleForm.shipPincode,
    getToken,
  ]);

  async function handleSampleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSampleError("");
    if (!user || user.id <= 0) {
      setSampleError("Please sign in to request a sample.");
      return;
    }
    if (!product?.id) return;
    const {
      quantity,
      note,
      shipName,
      shipPhone,
      shipPhoneDial,
      shipAddress,
      shipCity,
      shipState,
      shipPincode,
      shipCountry,
    } = sampleForm;
    if (!shipName || !shipPhone || !shipAddress || !shipCity || !shipState || !shipPincode || !shipCountry) {
      setSampleError("Please fill all ship-to fields.");
      return;
    }
    const grams = clampSampleGrams(Number(quantity));
    if (!isSwatch && (Number(quantity) < SAMPLE_GRAM_MIN || Number(quantity) > SAMPLE_GRAM_MAX)) {
      setSampleError(`Sample size must be ${SAMPLE_GRAM_MIN}–${SAMPLE_GRAM_MAX} grams.`);
      return;
    }
    const phoneE164 = buildWhatsappE164(shipPhone, shipPhoneDial || shipCountry);
    if (!phoneE164) {
      setSampleError("Enter a valid phone number with country code.");
      return;
    }
    setSamplePending(true);
    try {
      const token = await getToken();
      if (!token) throw new Error("Please sign in to request a sample.");
      const created = await createSampleOrder(token, {
        productId: product.id,
        ...(isSwatch ? {} : { quantity: grams }),
        note: note || undefined,
        buyerName: user.name,
        shipName,
        shipPhone: phoneE164,
        shipPhoneDial,
        shipAddress,
        shipCity,
        shipState,
        shipPincode,
        shipCountry,
      });
      const paid = await paySampleFreight({
        token,
        sampleId: created.id,
        name: shipName,
        email: user.email,
        phone: phoneE164,
      });
      if (!paid) {
        setSampleError("Freight payment is required to place this sample order.");
        navigate(`/sample-orders/${created.id}`);
        return;
      }
      setSamplePaid(paid);
      setSampleSuccess(true);
    } catch (err) {
      setSampleError(err instanceof Error ? err.message : "Failed to request sample.");
    } finally {
      setSamplePending(false);
    }
  }

  if (isLoading) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-8 animate-pulse">
        <div className="h-5 bg-muted rounded-full w-40 mb-8" />
        <div className="grid md:grid-cols-2 gap-10">
          <div className="bg-muted rounded-2xl aspect-square" />
          <div className="space-y-4">
            <div className="h-8 bg-muted rounded-xl w-3/4" />
            <div className="h-6 bg-muted rounded-xl w-1/2" />
            <div className="h-24 bg-muted rounded-2xl" />
            <div className="h-12 bg-muted rounded-xl" />
          </div>
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-24 text-center">
        <div className="w-16 h-16 bg-red-50 rounded-2xl flex items-center justify-center mx-auto mb-4">
          <AlertCircle size={28} className="text-red-500" />
        </div>
        <h2 className="text-xl font-heading font-bold mb-2">Couldn’t load this product</h2>
        <p className="text-sm text-muted-foreground mb-5 max-w-sm mx-auto">
          Something went wrong fetching product details. Check your connection and try again.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => void refetch()}
            className="inline-flex items-center min-h-11 px-5 rounded-xl bg-primary text-white text-sm font-semibold hover:bg-primary/90"
          >
            Try again
          </button>
          <button
            type="button"
            onClick={() => navigate(catalogBack)}
            className="text-primary hover:underline text-sm font-medium min-h-11"
          >
            ← {catalogBackLabel}
          </button>
        </div>
      </div>
    );
  }

  if (isFetched && !product) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-24 text-center">
        <div className="w-16 h-16 bg-muted rounded-2xl flex items-center justify-center mx-auto mb-4">
          <Package size={28} className="text-muted-foreground" />
        </div>
        <h2 className="text-xl font-heading font-bold mb-2">Product not found</h2>
        <p className="text-sm text-muted-foreground mb-4">
          This product may have been removed or the link is incorrect.
        </p>
        <button
          type="button"
          onClick={() => navigate(catalogBack)}
          className="text-primary hover:underline text-sm font-medium"
        >
          ← {catalogBackLabel}
        </button>
      </div>
    );
  }

  if (!product) return null;

  const allImages = (product.images?.length ? product.images : [product.imageUrl])
    .map((u) => resolveProductImageUrl(u) ?? u)
    .filter(Boolean) as string[];

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-4 py-6 sm:py-8 min-w-0">
      {/* Breadcrumb */}
      <button onClick={() => navigate(catalogBack)} className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-primary transition-colors mb-5 sm:mb-7 font-medium min-h-11">
        <ChevronLeft size={16} /> {catalogBackLabel}
      </button>

      {isSeller && (
        <div className="mb-5 rounded-xl border border-secondary/15 bg-secondary/[0.04] px-4 py-3 text-sm text-secondary/80">
          {isOwnListing
            ? "Listing preview — this is how buyers see your product on the marketplace."
            : "Product preview — buyer actions (quotes & reviews) are hidden in Seller Central."}
        </div>
      )}

      <div className="grid md:grid-cols-2 gap-6 md:gap-10 mb-12 min-w-0">
        {/* Image gallery */}
        <div>
          <div className="rounded-2xl overflow-hidden bg-muted mb-3 aspect-square shadow-sm border border-border">
            <motion.img
              key={selectedImg}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.2 }}
              src={allImages[selectedImg]}
              alt={product.name}
              className="w-full h-full object-contain"
            />
          </div>
          {allImages.length > 1 && (
            <div className="flex gap-2 overflow-x-auto pb-1">
              {allImages.map((img, i) => (
                <button
                  key={i}
                  onClick={() => setSelectedImg(i)}
                  className={`w-16 h-16 rounded-xl overflow-hidden border-2 transition-all flex-shrink-0 bg-muted ${selectedImg === i ? "border-primary shadow-md scale-105" : "border-border hover:border-primary/50"}`}
                >
                  <img src={img} alt="" className="w-full h-full object-contain" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Product info */}
        <div>
          {/* Badges */}
          <div className="flex items-center gap-2 mb-3 flex-wrap">
            <span className="bg-accent text-accent-foreground text-xs font-semibold px-2.5 py-1 rounded-full border border-accent-border">
              {product.categoryName}
            </span>
            {product.inStock ? (
              <span className="bg-green-50 text-green-700 text-xs font-semibold px-2.5 py-1 rounded-full border border-green-200 flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-green-500 inline-block" /> In Stock
              </span>
            ) : (
              <span className="bg-red-50 text-red-600 text-xs font-semibold px-2.5 py-1 rounded-full border border-red-200">Out of Stock</span>
            )}
          </div>

          <h1 className="font-heading text-xl sm:text-2xl md:text-3xl font-bold text-foreground mb-3 leading-tight break-words">{product.name}</h1>

          {hasProductReviews(product) && (
            <div className="mb-4">
              <StarRating rating={product.rating!} reviewCount={product.reviewCount} size={16} />
            </div>
          )}

          {isAutomotiveProduct(product) ? (
            <CarOnRoadPriceCard
              productName={product.name}
              listPrice={Number(product.minPrice) || 0}
              onVariantSelect={setCarVariant}
              onBook={!isSeller && product.inStock !== false ? () => setBookingOpen(true) : undefined}
              fallback={
                <div className="bg-gradient-to-br from-accent to-orange-50 rounded-2xl p-4 sm:p-5 mb-5 border border-orange-100">
                  <div className="font-heading text-3xl sm:text-4xl font-black text-primary">{formatPriceRange(product.minPrice, product.maxPrice)}</div>
                  <div className="text-sm text-muted-foreground">Ex-showroom price</div>
                </div>
              }
            />
          ) : (
          <div className="bg-gradient-to-br from-accent to-orange-50 rounded-2xl p-4 sm:p-5 mb-5 border border-orange-100">
            {selectedMarket ? (
              <>
                <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground mb-1">
                  {selectedMarket.label}
                </div>
                <div className="flex flex-wrap items-baseline gap-2 mb-1">
                  <span className="font-heading text-3xl sm:text-4xl font-black text-primary">
                    {formatInr(selectedMarket.inr)}
                  </span>
                  {selectedMarket.usd != null && (
                    <span className="text-lg sm:text-xl font-bold text-muted-foreground">
                      {formatUsd(selectedMarket.usd)}
                    </span>
                  )}
                </div>
                <div className="text-sm text-muted-foreground">
                  per {product.unit}
                  {selectedMarket.note ? ` · ${selectedMarket.note}` : ""}
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {markets.map((row, index) => (
                    <button
                      key={row.label}
                      type="button"
                      onClick={() => setMarketIndex(index)}
                      className={`rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors ${
                        index === marketIndex
                          ? "border-primary bg-primary text-white"
                          : "border-border bg-white text-foreground hover:border-primary/40"
                      }`}
                    >
                      {row.label.replace(" · Ex-factory", "")}
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <>
                <div className="flex flex-wrap items-baseline gap-1 mb-1">
                  <span className="font-heading text-3xl sm:text-4xl font-black text-primary">{formatPriceRange(product.minPrice, product.maxPrice)}</span>
                </div>
                <div className="text-sm text-muted-foreground">per {product.unit}</div>
              </>
            )}
            <div className="mt-3 flex items-center gap-4 text-sm">
              <div className="flex items-center gap-1.5 text-foreground">
                <Tag size={14} className="text-primary" />
                <span>Min. Order: <span className="font-bold">{product.minOrder} {product.unit}</span></span>
              </div>
            </div>
          </div>
          )}

          <ProductDeliveryTimes
            product={product}
            samples={sampleEligible}
            onQuickerDelivery={isSeller ? undefined : requestQuickerDelivery}
          />

          {productCopy && cleanProductCopy(productCopy) && (
            <p className="text-muted-foreground text-sm leading-relaxed mb-4 whitespace-pre-line">
              {cleanProductCopy(productCopy)}
            </p>
          )}

          {product.tags && product.tags.length > 0 && (
            <div className="flex flex-wrap gap-2 mb-5">
              {product.tags.map(tag => (
                <span key={tag} className="bg-muted text-muted-foreground text-xs font-medium px-2.5 py-1 rounded-full">#{tag}</span>
              ))}
            </div>
          )}

          {/* Supplier card */}
          {isSeller ? (
            <div className="bg-white border border-border rounded-2xl p-4 mb-5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary/20 to-orange-100 flex items-center justify-center flex-shrink-0">
                  <span className="font-bold text-primary text-base">{product.supplierName?.[0]}</span>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-bold text-sm text-foreground">{product.supplierName}</span>
                    {product.supplierVerified && (
                      <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-green-700 bg-green-50 border border-green-200 px-1.5 py-0.5 rounded-full">
                        <CheckCircle size={9} /> Verified
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-muted-foreground mt-0.5">
                    {isOwnListing ? "Your shop on this listing" : "Supplier on this listing"}
                  </div>
                </div>
              </div>
              <SupplierListingDetails
                supplier={listingSupplier as any}
                fallbackLocation={(product as { supplierLocation?: string | null }).supplierLocation}
              />
            </div>
          ) : (
            <div
              className="bg-white border border-border rounded-2xl p-4 mb-5 cursor-pointer hover:border-primary/30 hover:shadow-md transition-all group"
              onClick={() => navigate(`/suppliers/${product.supplierId}`)}
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary/20 to-orange-100 flex items-center justify-center flex-shrink-0">
                  <span className="font-bold text-primary text-base">{product.supplierName?.[0]}</span>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-bold text-sm text-foreground">{product.supplierName}</span>
                    {product.supplierVerified && (
                      <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-green-700 bg-green-50 border border-green-200 px-1.5 py-0.5 rounded-full">
                        <CheckCircle size={9} /> Verified
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-primary font-medium mt-0.5 group-hover:underline">View Supplier Profile →</div>
                </div>
              </div>
              <SupplierListingDetails
                supplier={listingSupplier as any}
                fallbackLocation={(product as { supplierLocation?: string | null }).supplierLocation}
              />
            </div>
          )}

          {/* Trust signals */}
          <div className="grid grid-cols-3 gap-1.5 sm:gap-2 mb-5">
            {[
              { icon: <Shield size={14} />, label: "Verified" },
              { icon: <Truck size={14} />, label: isAutomotiveProduct(product) ? "Dealer Delivery" : "Fast Ship" },
              { icon: <Clock size={14} />, label: "24h Reply" },
            ].map(item => (
              <div key={item.label} className="flex flex-col sm:flex-row items-center gap-1 sm:gap-1.5 bg-muted rounded-xl p-2 sm:p-2.5 text-[10px] sm:text-xs font-medium text-muted-foreground text-center sm:text-left">
                <span className="text-primary">{item.icon}</span> {item.label}
              </div>
            ))}
          </div>

          {/* Buyer CTAs vs seller catalog actions */}
          {isSeller ? (
            <div className="flex flex-col sm:flex-row gap-2 min-w-0">
              <button
                type="button"
                onClick={() => navigate("/seller?tab=products")}
                className="flex-1 min-w-0 border border-border bg-white hover:bg-muted text-secondary py-3.5 sm:py-4 rounded-2xl font-bold text-sm sm:text-base transition-colors"
              >
                Back to catalog
              </button>
              {isOwnListing && (
                <button
                  type="button"
                  onClick={() => navigate("/seller?tab=products")}
                  className="flex-1 min-w-0 bg-primary hover:bg-primary/90 text-white py-3.5 sm:py-4 rounded-2xl font-bold text-sm sm:text-base inline-flex items-center justify-center gap-2 transition-all"
                >
                  <Pencil size={16} className="shrink-0" />
                  Edit in Seller Central
                </button>
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-2 min-w-0">
              {isAutomotiveProduct(product) && product.inStock !== false ? (
                <button
                  type="button"
                  onClick={() => setBookingOpen(true)}
                  className="w-full bg-secondary hover:bg-secondary/90 text-white py-3.5 sm:py-4 rounded-2xl font-bold text-sm sm:text-base transition-colors"
                >
                  Book car · ₹11,000 advance
                </button>
              ) : null}
              <div className="flex gap-2 min-w-0">
                <button
                  onClick={() => {
                    if (!user || user.id <= 0) {
                      navigate(
                        `/login?mode=buyer&redirect=${encodeURIComponent(`/products/${product.id}`)}`,
                      );
                      return;
                    }
                    setRfqOpen(true);
                  }}
                  className="flex-1 min-w-0 bg-primary hover:bg-primary/90 text-white py-3.5 sm:py-4 rounded-2xl font-bold text-sm sm:text-base flex items-center justify-center gap-2 transition-all hover:shadow-xl hover:shadow-primary/25 hover:-translate-y-0.5"
                >
                  <Send size={18} className="shrink-0" />
                  <span className="truncate">Request quote</span>
                </button>
                <button
                  onClick={() => toggle(product.id)}
                  className={`px-4 rounded-2xl border font-semibold transition-colors ${has(product.id) ? "bg-primary/10 border-primary text-primary" : "border-border hover:bg-muted"}`}
                  title="Save to shortlist"
                >
                  <Heart size={18} className={has(product.id) ? "fill-primary" : ""} />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => navigate(`/bulk-orders/new?productId=${product.id}${isAutomotiveProduct(product) ? `&${AUTOMOTIVE_PARAM}` : ""}`)}
                  className="border border-secondary/20 bg-white hover:bg-muted text-secondary py-3 rounded-2xl font-bold text-sm flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Boxes size={16} className="shrink-0" />
                  {bulkLabel(isAutomotiveProduct(product))}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    navigate(
                      `/factory-visits/new?supplierId=${product.supplierId}&productId=${product.id}${isAutomotiveProduct(product) ? `&${AUTOMOTIVE_PARAM}` : ""}`,
                    )
                  }
                  className="border border-secondary/20 bg-white hover:bg-muted text-secondary py-3 rounded-2xl font-bold text-sm flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Building2 size={16} className="shrink-0" />
                  {visitLabel(isAutomotiveProduct(product))}
                </button>
              </div>
              {sampleEligible && (
                <button
                  type="button"
                  onClick={() => {
                    if (!user || user.id <= 0) {
                      navigate(
                        `/login?mode=buyer&redirect=${encodeURIComponent(`/products/${product.id}`)}`,
                      );
                      return;
                    }
                    setSampleOpen(true);
                    setSampleSuccess(false);
                    setSamplePaid(null);
                    setSampleError("");
                  }}
                  className="w-full border border-primary/30 bg-primary/5 hover:bg-primary/10 text-primary py-3 rounded-2xl font-bold text-sm flex items-center justify-center gap-2 transition-colors"
                >
                  <Package size={16} className="shrink-0" />
                  {sampleCta}
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Reviews — buyers can write; sellers only read (feedback on their listing) */}
      <section className="mb-12">
        <h2 className="font-heading text-xl font-bold mb-5">
          {isSeller ? "Buyer reviews" : "Customer Reviews"}
          {reviews?.length ? ` (${reviews.length})` : ""}
        </h2>

        {!isSeller &&
          (user ? (
            <form
              className="bg-white border border-border rounded-2xl p-4 mb-5 shadow-sm space-y-3"
              onSubmit={async (e) => {
                e.preventDefault();
                setReviewMsg("");
                try {
                  await createReview.mutateAsync({
                    data: {
                      productId: product.id,
                      supplierId: product.supplierId,
                      reviewerName: user.name || "Buyer",
                      rating: reviewForm.rating,
                      comment: reviewForm.comment.trim() || "No comment provided",
                    },
                  });
                  await Promise.all([
                    qc.invalidateQueries({ queryKey: getListReviewsQueryKey({ productId }) }),
                    qc.invalidateQueries({ queryKey: getGetProductQueryKey(productId) }),
                    qc.invalidateQueries({ queryKey: getListProductsQueryKey() }),
                    qc.invalidateQueries({ queryKey: getListReviewsQueryKey({ supplierId: product.supplierId }) }),
                  ]);
                  await refetch();
                  setReviewForm({ rating: 5, comment: "" });
                  setReviewMsg("Thanks — your review was published.");
                } catch (err) {
                  const msg =
                    err && typeof err === "object" && "message" in err && typeof (err as { message: unknown }).message === "string"
                      ? (err as { message: string }).message
                      : "Could not submit review. Sign in and try again.";
                  setReviewMsg(msg.includes("already reviewed") ? "You already reviewed this product." : msg);
                }
              }}
            >
              <div className="font-semibold text-sm">Write a review</div>
              <div className="flex gap-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-label={`Rate ${n} stars`}
                    onClick={() => setReviewForm((f) => ({ ...f, rating: n }))}
                    className="min-h-11 min-w-11 inline-flex items-center justify-center rounded-lg hover:bg-muted"
                  >
                    <Star size={18} className={n <= reviewForm.rating ? "fill-amber-400 text-amber-400" : "text-gray-200"} />
                  </button>
                ))}
              </div>
              <textarea
                value={reviewForm.comment}
                onChange={(e) => setReviewForm((f) => ({ ...f, comment: e.target.value }))}
                rows={2}
                placeholder="Share quality, packaging, delivery experience..."
                className="w-full border border-border rounded-xl px-3 py-2 text-sm outline-none focus:border-primary"
              />
              <button
                type="submit"
                disabled={createReview.isPending}
                className="bg-secondary text-white text-sm font-semibold px-4 py-2 rounded-xl disabled:opacity-60"
              >
                {createReview.isPending ? "Submitting…" : "Submit review"}
              </button>
              {reviewMsg && <p className="text-xs text-muted-foreground">{reviewMsg}</p>}
            </form>
          ) : (
            <div className="bg-muted/50 border border-border rounded-2xl p-4 mb-5 text-sm text-muted-foreground">
              <button
                type="button"
                className="text-primary font-semibold hover:underline"
                onClick={() =>
                  navigate(`/login?mode=buyer&redirect=${encodeURIComponent(`/products/${product.id}`)}`)
                }
              >
                Sign in
              </button>{" "}
              to leave a star rating and review.
            </div>
          ))}

        {reviews && reviews.length > 0 ? (
          <div className="grid sm:grid-cols-2 gap-4">
            {reviews.map((review, i) => (
              <motion.div
                key={review.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.05 }}
                className="bg-white border border-border rounded-2xl p-4 shadow-sm"
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-full bg-gradient-to-br from-primary/20 to-orange-100 flex items-center justify-center text-primary text-sm font-bold">
                      {review.reviewerName[0]}
                    </div>
                    <span className="font-semibold text-sm">{review.reviewerName}</span>
                  </div>
                  <div className="flex">
                    {[1,2,3,4,5].map(i => (
                      <Star key={i} size={12} className={i <= review.rating ? "fill-amber-400 text-amber-400" : "text-gray-200"} />
                    ))}
                  </div>
                </div>
                <p className="text-muted-foreground text-sm leading-relaxed">{review.comment}</p>
              </motion.div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            {isSeller
              ? "No buyer reviews on this listing yet."
              : "No reviews yet — be the first to rate this product."}
          </p>
        )}
      </section>

      {/* Related products — buyers only */}
      {!isSeller && related?.items && related.items.filter((p) => p.id !== product.id).length > 0 && (
        <section className="mb-12">
          <h2 className="font-heading text-xl font-bold mb-5">Related products</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {related.items
              .filter((p) => p.id !== product.id)
              .slice(0, 4)
              .map((p) => (
                <button
                  key={p.id}
                  onClick={() => navigate(`/products/${p.id}`)}
                  className="bg-white border border-border rounded-2xl overflow-hidden text-left hover:border-primary/30 shadow-sm p-0"
                >
                  <div className="kb-product-media h-28 w-full">
                    <ProductImage src={p.imageUrl} alt={p.name} />
                  </div>
                  <div className="p-3">
                    <div className="text-xs font-semibold line-clamp-2 mb-1">{p.name}</div>
                    <div className="text-primary text-sm font-bold">
                      {isAutomotiveProduct(p) ? (
                        <CarListingPrice productName={p.name} fallback={formatPriceRange(p.minPrice, p.maxPrice)} />
                      ) : (
                        <>{formatPriceRange(p.minPrice, p.maxPrice)} <span className="font-medium text-muted-foreground">per {p.unit}</span></>
                      )}
                    </div>
                  </div>
                </button>
              ))}
          </div>
        </section>
      )}

      {bookingOpen && product ? (
        <CarBookingDialog
          product={{ id: product.id, name: product.name, supplierName: product.supplierName }}
          initialVariant={carVariant}
          onClose={() => setBookingOpen(false)}
        />
      ) : null}

      {/* RFQ Modal */}
      {rfqOpen && (
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4"
          role="presentation"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              setRfqOpen(false);
              setRfqSuccess(false);
            }
          }}
        >
          <motion.div
            ref={rfqDialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="rfq-dialog-title"
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            className="bg-white rounded-2xl shadow-2xl max-w-lg w-full p-6 max-h-[90vh] overflow-y-auto"
          >
            {rfqSuccess ? (
              <div className="text-center py-8">
                <div className="w-16 h-16 bg-green-50 rounded-2xl flex items-center justify-center mx-auto mb-4">
                  <CheckCircle size={36} className="text-green-500" />
                </div>
                <h3 id="rfq-dialog-title" className="font-heading text-xl font-bold mb-2">RFQ Saved!</h3>
                <p className="text-muted-foreground text-sm mb-6 max-w-xs mx-auto">
                  Your request is stored in the database. You can track it under My RFQs; the supplier can reply with a quote.
                </p>
                <div className="flex gap-3">
                  <button onClick={() => { setRfqOpen(false); setRfqSuccess(false); }} className="flex-1 border border-border py-2.5 rounded-xl text-sm font-semibold hover:bg-muted transition-colors">Close</button>
                  <button onClick={() => navigate("/rfq")} className="flex-1 bg-primary text-white py-2.5 rounded-xl text-sm font-semibold hover:bg-primary/90 transition-colors">View My RFQs</button>
                </div>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between mb-5">
                  <div>
                    <h3 id="rfq-dialog-title" className="font-heading text-lg font-bold">Request for Quotation</h3>
                    <p className="text-xs text-muted-foreground mt-0.5">Supplier will respond within 24 hours</p>
                  </div>
                  <button
                    type="button"
                    aria-label="Close RFQ dialog"
                    onClick={() => setRfqOpen(false)}
                    className="min-w-11 min-h-11 rounded-xl hover:bg-muted flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors text-lg"
                  >
                    ✕
                  </button>
                </div>
                <div className="bg-accent rounded-xl p-3 mb-5 border border-accent-border">
                  <div className="text-xs text-muted-foreground mb-0.5">Product</div>
                  <div className="text-sm font-semibold text-foreground">{product.name}</div>
                </div>
                <form onSubmit={handleRfqSubmit} className="space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Quantity *</label>
                      <input type="number" value={rfqForm.quantity} onChange={e => setRfqForm(f => ({ ...f, quantity: e.target.value }))} className="w-full border border-border rounded-xl px-3 py-2.5 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/10 transition-all" placeholder="e.g. 100" required />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Unit</label>
                      <input type="text" value={rfqForm.unit || product.unit} onChange={e => setRfqForm(f => ({ ...f, unit: e.target.value }))} className="w-full border border-border rounded-xl px-3 py-2.5 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/10 transition-all" />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Target Price per Unit (₹) <span className="text-muted-foreground font-normal">— Optional</span></label>
                    <input type="number" value={rfqForm.targetPrice} onChange={e => setRfqForm(f => ({ ...f, targetPrice: e.target.value }))} className="w-full border border-border rounded-xl px-3 py-2.5 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/10 transition-all" placeholder="Your budget" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Your Name *</label>
                    <input type="text" value={rfqForm.buyerName} onChange={e => setRfqForm(f => ({ ...f, buyerName: e.target.value }))} className="w-full border border-border rounded-xl px-3 py-2.5 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/10 transition-all" required />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Email Address *</label>
                    <input type="email" value={rfqForm.buyerEmail} onChange={e => setRfqForm(f => ({ ...f, buyerEmail: e.target.value }))} className="w-full border border-border rounded-xl px-3 py-2.5 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/10 transition-all" required />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Requirements & Specifications</label>
                    <textarea value={rfqForm.description} onChange={e => setRfqForm(f => ({ ...f, description: e.target.value }))} className="w-full border border-border rounded-xl px-3 py-2.5 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/10 transition-all resize-none" rows={rfqForm.description.includes("\n") ? 8 : 3} placeholder="Describe color, size, quality, delivery timeline..." />
                  </div>
                  {rfqError && (
                    <div className="flex items-center gap-2 text-destructive text-sm bg-red-50 p-3 rounded-xl border border-red-200">
                      <AlertCircle size={14} className="flex-shrink-0" /> {rfqError}
                    </div>
                  )}
                  <div className="flex gap-3 pt-1">
                    <button type="button" onClick={() => setRfqOpen(false)} className="flex-1 border border-border py-3 rounded-xl text-sm font-semibold hover:bg-muted transition-colors">Cancel</button>
                    <button type="submit" disabled={createRfq.isPending} className="flex-1 bg-primary text-white py-3 rounded-xl text-sm font-bold hover:bg-primary/90 transition-colors disabled:opacity-60 flex items-center justify-center gap-1.5">
                      {createRfq.isPending ? "Sending..." : <><Send size={14} /> Send RFQ</>}
                    </button>
                  </div>
                </form>
              </>
            )}
          </motion.div>
        </div>
      )}

      {/* Sample request modal */}
      {sampleOpen && sampleEligible && (
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4"
          role="presentation"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              setSampleOpen(false);
              setSampleSuccess(false);
            }
          }}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="sample-dialog-title"
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            className="bg-white rounded-2xl shadow-2xl max-w-lg w-full p-6 max-h-[90vh] overflow-y-auto"
          >
            {sampleSuccess ? (
              <div className="text-center py-8">
                <div className="w-16 h-16 bg-green-50 rounded-2xl flex items-center justify-center mx-auto mb-4">
                  <CheckCircle size={36} className="text-green-500" />
                </div>
                <h3 id="sample-dialog-title" className="font-heading text-xl font-bold mb-2">
                  {isSwatch ? "Swatch requested" : "Sample requested"}
                </h3>
                <p className="text-muted-foreground text-sm mb-3 max-w-xs mx-auto">
                  Freight paid{samplePaid?.freightLabel ? ` · ${samplePaid.freightLabel}` : ""}.
                </p>
                {samplePaid?.trackingNumber && (
                  <p className="text-sm font-semibold mb-2">
                    Tracking no. {samplePaid.trackingNumber}
                  </p>
                )}
                <p className="text-sm text-primary font-medium mb-6 max-w-xs mx-auto">
                  Karm Baba Ventures Pvt Ltd will deliver your {isSwatch ? "swatch" : "sample"}.{" "}
                  {sampleTime ? `Average delivery time: ${formatDays(sampleTime)}.` : "We'll confirm the delivery time."}
                </p>
                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setSampleOpen(false);
                      setSampleSuccess(false);
                    }}
                    className="flex-1 border border-border py-2.5 rounded-xl text-sm font-semibold hover:bg-muted"
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate("/sample-orders")}
                    className="flex-1 bg-primary text-white py-2.5 rounded-xl text-sm font-semibold"
                  >
                    View samples
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between mb-5">
                  <div>
                    <h3 id="sample-dialog-title" className="font-heading text-lg font-bold">
                      {sampleCta}
                    </h3>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {isSwatch
                        ? "Fabric swatches are free. Freight is charged by delivery zone."
                        : `Samples are free (${SAMPLE_GRAM_MIN}–${SAMPLE_GRAM_MAX} grams). Freight is charged by delivery zone.`}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label="Close sample dialog"
                    onClick={() => setSampleOpen(false)}
                    className="min-w-11 min-h-11 rounded-xl hover:bg-muted flex items-center justify-center text-muted-foreground"
                  >
                    ✕
                  </button>
                </div>
                <div className="bg-accent rounded-xl p-3 mb-5 border border-accent-border">
                  <div className="text-xs text-muted-foreground mb-0.5">Product</div>
                  <div className="text-sm font-semibold">{product.name}</div>
                  <div className="text-xs text-muted-foreground mt-0.5">{product.supplierName}</div>
                </div>
                <form onSubmit={handleSampleSubmit} className="space-y-3">
                  {!isSwatch && (
                    <div>
                      <label className="block text-xs font-semibold text-muted-foreground mb-1.5">
                        Sample size ({SAMPLE_GRAM_MIN}–{SAMPLE_GRAM_MAX} grams)
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          min={SAMPLE_GRAM_MIN}
                          max={SAMPLE_GRAM_MAX}
                          step={1}
                          value={sampleForm.quantity}
                          onChange={(e) =>
                            setSampleForm((f) => ({ ...f, quantity: e.target.value }))
                          }
                          className="w-full border border-border rounded-xl px-3 py-2.5 text-sm outline-none focus:border-primary"
                          required
                        />
                        <span className="text-sm font-semibold text-muted-foreground shrink-0">grams</span>
                      </div>
                    </div>
                  )}
                  <div>
                    <label className="block text-xs font-semibold text-muted-foreground mb-1.5">
                      Ship-to name *
                    </label>
                    <input
                      value={sampleForm.shipName}
                      onChange={(e) =>
                        setSampleForm((f) => ({ ...f, shipName: e.target.value }))
                      }
                      className="w-full border border-border rounded-xl px-3 py-2.5 text-sm outline-none focus:border-primary"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-muted-foreground mb-1.5">
                      Phone *
                    </label>
                    <div className="grid grid-cols-[7.5rem_1fr] gap-2">
                      <select
                        value={sampleForm.shipPhoneDial}
                        onChange={(e) =>
                          setSampleForm((f) => ({ ...f, shipPhoneDial: e.target.value }))
                        }
                        className="w-full border border-border rounded-xl px-2 py-2.5 text-sm outline-none focus:border-primary bg-white"
                        aria-label="Country code"
                        required
                      >
                        {PHONE_DIAL_CODES.map((option) => (
                          <option key={`${option.iso}-${option.dial}`} value={option.dial}>
                            +{option.dial} {option.iso}
                          </option>
                        ))}
                      </select>
                      <input
                        value={sampleForm.shipPhone}
                        onChange={(e) =>
                          setSampleForm((f) => ({ ...f, shipPhone: e.target.value }))
                        }
                        inputMode="tel"
                        placeholder="Mobile number"
                        className="w-full border border-border rounded-xl px-3 py-2.5 text-sm outline-none focus:border-primary"
                        required
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-muted-foreground mb-1.5">
                      Address *
                    </label>
                    <textarea
                      value={sampleForm.shipAddress}
                      onChange={(e) =>
                        setSampleForm((f) => ({ ...f, shipAddress: e.target.value }))
                      }
                      className="w-full border border-border rounded-xl px-3 py-2.5 text-sm outline-none focus:border-primary resize-none"
                      rows={2}
                      required
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-muted-foreground mb-1.5">
                        City *
                      </label>
                      <input
                        value={sampleForm.shipCity}
                        onChange={(e) =>
                          setSampleForm((f) => ({ ...f, shipCity: e.target.value }))
                        }
                        className="w-full border border-border rounded-xl px-3 py-2.5 text-sm outline-none focus:border-primary"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-muted-foreground mb-1.5">
                        State *
                      </label>
                      <input
                        value={sampleForm.shipState}
                        onChange={(e) =>
                          setSampleForm((f) => ({ ...f, shipState: e.target.value }))
                        }
                        className="w-full border border-border rounded-xl px-3 py-2.5 text-sm outline-none focus:border-primary"
                        required
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-muted-foreground mb-1.5">
                      Country *
                    </label>
                    <select
                      value={sampleForm.shipCountry}
                      onChange={(e) => {
                        const shipCountry = e.target.value;
                        const dial = dialCodeForCountry(shipCountry)?.dial;
                        setSampleForm((f) => ({
                          ...f,
                          shipCountry,
                          shipPhoneDial: dial || f.shipPhoneDial,
                        }));
                      }}
                      className="w-full border border-border rounded-xl px-3 py-2.5 text-sm outline-none focus:border-primary bg-white"
                      required
                    >
                      {SAMPLE_COUNTRIES.map((country) => (
                        <option key={country} value={country}>
                          {country}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-muted-foreground mb-1.5">
                      {sampleForm.shipCountry === "India" ? "Pincode *" : "Postal code *"}
                    </label>
                    <input
                      value={sampleForm.shipPincode}
                      onChange={(e) =>
                        setSampleForm((f) => ({ ...f, shipPincode: e.target.value }))
                      }
                      className="w-full border border-border rounded-xl px-3 py-2.5 text-sm outline-none focus:border-primary"
                      required
                    />
                  </div>
                  <div className="rounded-xl border border-primary/20 bg-primary/5 p-3 text-sm">
                    <p className="font-semibold text-secondary">
                      Freight {sampleQuote ? sampleQuote.amountLabel : "—"}
                    </p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {sampleQuote
                        ? `${sampleQuote.zone === "domestic" ? "Domestic" : "International"} · ${sampleQuote.zoneLabel}${sampleQuote.basis === "average" ? " (average rate)" : ""}`
                        : "Enter country and pincode to see delivery charges."}
                    </p>
                    <p className="mt-2 font-semibold text-secondary">
                      Average delivery time: {sampleTime ? formatDays(sampleTime) : "confirmed after your order"}
                    </p>
                    <p className="text-xs text-muted-foreground mt-1">
                      Pay freight with Razorpay. After payment, tracking is issued and Karm Baba Ventures Pvt Ltd delivers your {isSwatch ? "swatch" : "sample"}.
                    </p>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-muted-foreground mb-1.5">
                      Note (optional)
                    </label>
                    <textarea
                      value={sampleForm.note}
                      onChange={(e) =>
                        setSampleForm((f) => ({ ...f, note: e.target.value }))
                      }
                      className="w-full border border-border rounded-xl px-3 py-2.5 text-sm outline-none focus:border-primary resize-none"
                      rows={2}
                      placeholder={isSwatch ? "Preferred colour or design" : "Preferred size, pack, etc."}
                    />
                  </div>
                  {sampleError && (
                    <div className="flex items-center gap-2 text-destructive text-sm bg-red-50 p-3 rounded-xl border border-red-200">
                      <AlertCircle size={14} className="flex-shrink-0" /> {sampleError}
                    </div>
                  )}
                  <div className="flex gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => setSampleOpen(false)}
                      className="flex-1 border border-border py-3 rounded-xl text-sm font-semibold hover:bg-muted"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={samplePending}
                      className="flex-1 bg-primary text-white py-3 rounded-xl text-sm font-bold disabled:opacity-60 flex items-center justify-center gap-1.5"
                    >
                      {samplePending ? "Processing..." : <><Package size={14} /> Pay freight & request</>}
                    </button>
                  </div>
                </form>
              </>
            )}
          </motion.div>
        </div>
      )}
    </div>
  );
}
