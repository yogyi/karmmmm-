import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ChevronDown, Fuel, Gauge, Info, MapPin } from "lucide-react";
import { CarEmiPanel } from "@/components/CarEmiPanel";
import {
  carVariantLabel,
  formatInrAmount,
  getCarOnRoadPrice,
  mileageLabel,
  usableMileage,
  type CarOnRoadPrice,
  type CarPriceVariant,
} from "@/lib/carOnRoadPrices";

function PriceRow({
  label,
  value,
  info,
  expanded,
  onToggle,
  last = false,
}: {
  label: string;
  value: string;
  info?: string;
  expanded?: boolean;
  onToggle?: () => void;
  last?: boolean;
}) {
  const content = (
    <>
      <div className="min-w-0">
        <div className="flex items-center gap-1 text-[15px] text-foreground">
          <span>{label}</span>
          {info ? <Info size={13} className="text-muted-foreground shrink-0" /> : null}
          {onToggle ? (
            <ChevronDown size={14} className={`text-muted-foreground shrink-0 transition-transform ${expanded ? "rotate-180" : ""}`} />
          ) : null}
        </div>
        {expanded && info ? <div className="text-[11px] text-muted-foreground mt-1 leading-snug">{info}</div> : null}
      </div>
      <div className="text-[15px] font-semibold tabular-nums text-foreground shrink-0">{value}</div>
    </>
  );

  const className = `w-full flex items-start justify-between gap-4 px-4 py-3 text-left ${last ? "" : "border-b border-border/70"}`;
  if (onToggle) {
    return (
      <button type="button" className={className} onClick={onToggle}>
        {content}
      </button>
    );
  }
  return <div className={className}>{content}</div>;
}

export function CarOnRoadPriceCard({
  productName,
  listPrice = 0,
  onBook,
  onVariantSelect,
  fallback = null,
}: {
  productName: string;
  listPrice?: number;
  onBook?: () => void;
  onVariantSelect?: (label: string) => void;
  fallback?: ReactNode;
}) {
  const [price, setPrice] = useState<CarOnRoadPrice | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "missing">("loading");
  const [variantIndex, setVariantIndex] = useState(0);
  const [openInfo, setOpenInfo] = useState<"registration" | "insurance" | "others" | "optional" | null>(null);

  useEffect(() => {
    let active = true;
    setPrice(null);
    setStatus("loading");
    setVariantIndex(0);
    setOpenInfo(null);
    getCarOnRoadPrice(productName)
      .then((record) => {
        if (!active) return;
        setPrice(record);
        setStatus(record ? "ready" : "missing");
      })
      .catch(() => {
        if (!active) return;
        setPrice(null);
        setStatus("missing");
      });
    return () => {
      active = false;
    };
  }, [productName]);

  const variant: CarPriceVariant | null = price?.variants[variantIndex] ?? null;
  const selectedLabel = variant ? carVariantLabel(variant) : "";
  useEffect(() => {
    onVariantSelect?.(selectedLabel);
  }, [onVariantSelect, selectedLabel]);

  const mileage = usableMileage(variant?.mileage) || usableMileage(price?.mileage);
  const fuel = variant?.fuel || price?.fuel || "";
  const efficiencyLabel = mileageLabel(mileage, fuel);

  const otherInfo = useMemo(() => {
    if (!variant?.otherItems?.length) return "Other charges included in the on-road price.";
    return variant.otherItems.map((item) => `${item.label}: ${formatInrAmount(item.amount)}`).join(" · ");
  }, [variant]);

  if (status === "loading") {
    return <div className="h-72 rounded-2xl border border-border bg-muted/40 animate-pulse mb-5" />;
  }
  if (status === "missing" || !price || !variant) {
    return (
      <>
        {fallback}
        {listPrice > 0 ? (
          <div className="mb-5">
            <CarEmiPanel
              key={productName}
              carName={productName.replace(/^New\s+/i, "")}
              priceLabel="Ex-showroom price"
              basis="Calculated on ex-showroom price"
              variants={[{ name: productName, price: listPrice }]}
              variantIndex={0}
              onVariantChange={() => undefined}
              onBook={onBook}
            />
          </div>
        ) : null}
      </>
    );
  }

  return (
    <div className="mb-5 space-y-3">
      <div className="bg-white rounded-2xl border border-border shadow-sm overflow-hidden">
        {mileage ? (
          <div className="flex items-center gap-3 px-4 py-3 border-b border-border">
            <Gauge size={16} className="text-primary shrink-0" />
            <span className="text-sm text-muted-foreground">{efficiencyLabel}</span>
            <span className="ml-auto text-sm font-semibold text-foreground">{mileage}</span>
          </div>
        ) : null}
        {fuel ? (
          <div className="flex items-center gap-3 px-4 py-3">
            <Fuel size={16} className="text-primary shrink-0" />
            <span className="text-sm text-muted-foreground">Fuel</span>
            <span className="ml-auto text-sm font-semibold text-foreground">{fuel}</span>
          </div>
        ) : null}
      </div>

      {price.variants.length > 1 ? (
        <label className="block">
          <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Variant</span>
          <select
            className="mt-1 w-full rounded-xl border border-border bg-white px-3 py-2.5 text-sm font-medium"
            value={variantIndex}
            onChange={(event) => {
              setVariantIndex(Number(event.target.value));
              setOpenInfo(null);
            }}
          >
            {price.variants.map((item, index) => (
              <option key={`${item.name}-${index}`} value={index}>
                {item.name}
                {item.fuel ? ` · ${item.fuel}` : ""}
                {item.transmission ? ` · ${item.transmission}` : ""}
                {item.tag ? ` · ${item.tag}` : ""}
              </option>
            ))}
          </select>
        </label>
      ) : null}

      <div className="bg-white rounded-2xl border border-border shadow-sm overflow-hidden">
        <div className="px-4 pt-4 pb-3">
          <h2 className="font-heading text-xl font-bold text-foreground leading-snug">
            {price.name} Detailed On Road Price in {price.city}
          </h2>
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-border px-3 py-2.5">
            <MapPin size={16} className="text-primary shrink-0" />
            <div>
              <div className="text-[11px] text-muted-foreground leading-none">Showing On-road price in</div>
              <div className="text-sm font-bold text-foreground mt-1">{price.city}</div>
            </div>
          </div>
        </div>

        <div className="bg-muted/50">
          <PriceRow label="Ex-Showroom Price" value={formatInrAmount(variant.exShowroom)} />
          <PriceRow
            label="Registration Charges"
            value={formatInrAmount(variant.registration)}
            info={variant.registrationNote || "Registration charges include RTO and related fees."}
            expanded={openInfo === "registration"}
            onToggle={() => setOpenInfo((open) => (open === "registration" ? null : "registration"))}
          />
          <PriceRow
            label="Insurance"
            value={formatInrAmount(variant.insurance)}
            info="Insurance varies by city, engine size, and insurer."
            expanded={openInfo === "insurance"}
            onToggle={() => setOpenInfo((open) => (open === "insurance" ? null : "insurance"))}
          />
          {variant.others > 0 ? (
            <PriceRow
              label="Others"
              value={formatInrAmount(variant.others)}
              info={otherInfo}
              expanded={openInfo === "others"}
              onToggle={() => setOpenInfo((open) => (open === "others" ? null : "others"))}
              last={!variant.optional}
            />
          ) : null}
          {variant.optional > 0 ? (
            <PriceRow
              label="Optional"
              value={formatInrAmount(variant.optional)}
              info="Optional charges are listed separately and are not included in the on-road price."
              expanded={openInfo === "optional"}
              onToggle={() => setOpenInfo((open) => (open === "optional" ? null : "optional"))}
              last
            />
          ) : null}
        </div>

        <div className="px-4 py-3 border-t border-dashed border-border flex items-start justify-between gap-4">
          <div>
            <div className="text-base font-bold text-foreground">On-Road Price</div>
            <div className="text-sm text-muted-foreground">in {price.city}</div>
          </div>
          <div className="text-lg font-black tabular-nums text-foreground">{formatInrAmount(variant.onRoad)}</div>
        </div>

      </div>

      <CarEmiPanel
        key={productName}
        carName={price.name}
        priceLabel={`On-road price in ${price.city}`}
        basis="Calculated on on-road price"
        variants={price.variants.map((item) => ({
          name: item.name,
          fuel: item.fuel,
          transmission: item.transmission,
          price: item.onRoad,
        }))}
        variantIndex={variantIndex}
        onVariantChange={(index) => {
          setVariantIndex(index);
          setOpenInfo(null);
        }}
        onBook={onBook}
      />
    </div>
  );
}

export function CarListingPrice({
  productName,
  fallback,
}: {
  productName: string;
  fallback: string;
}) {
  const [label, setLabel] = useState(fallback);
  const [emi, setEmi] = useState(0);

  useEffect(() => {
    let active = true;
    setEmi(0);
    getCarOnRoadPrice(productName)
      .then((record) => {
        if (!active || !record) return;
        const price =
          record.minOnRoad === record.maxOnRoad
            ? formatInrAmount(record.minOnRoad)
            : `${formatInrAmount(record.minOnRoad)}–${formatInrAmount(record.maxOnRoad)}`;
        setLabel(price);
        setEmi(record.minEmi);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [productName]);

  return (
    <span>
      {label}
      <span className="block text-[11px] font-medium text-muted-foreground">On-road price, New Delhi</span>
      {emi > 0 ? (
        <span className="block text-[11px] font-medium text-muted-foreground">EMI from {formatInrAmount(emi)}/month</span>
      ) : null}
    </span>
  );
}
