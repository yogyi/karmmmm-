import { useEffect, useState } from "react";
import { Link } from "wouter";
import { Truck } from "lucide-react";
import { isAutomotiveProduct } from "@/lib/carOnRoadPrices";
import {
  HOME_TEST_DRIVE_DAYS,
  INDIA_BULK_DAYS,
  INDIA_SAMPLE_DAYS,
  OVERSEAS_BULK_DAYS,
  OVERSEAS_REGIONS,
  OVERSEAS_SAMPLE_DAYS,
  deliveryGroup,
  formatDays,
  formatWeeks,
  getCarDelivery,
  type CarDelivery,
} from "@/lib/deliveryTimes";

type DeliveryProduct = {
  name: string;
  description?: string | null;
  tags?: string[] | null;
  categoryName?: string | null;
};

export function useCarDelivery(product: DeliveryProduct | null | undefined) {
  const [delivery, setDelivery] = useState<CarDelivery | null>(null);
  const name = product?.name ?? "";
  const categoryName = product?.categoryName ?? null;
  useEffect(() => {
    let active = true;
    setDelivery(null);
    if (!name) return;
    getCarDelivery({ name, categoryName })
      .then((record) => {
        if (active) setDelivery(record);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [name, categoryName]);
  return delivery;
}

function carWait(range: CarDelivery["delhi"]) {
  return range ? formatWeeks(range) : "Dealer will confirm";
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-t border-border/70 px-4 py-2.5">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right font-semibold tabular-nums text-foreground">{value}</dd>
    </div>
  );
}

function CardHeading() {
  return (
    <div className="flex items-center justify-between gap-3 px-4 py-3">
      <h2 className="flex items-center gap-2 font-heading text-base font-bold text-foreground">
        <Truck size={16} className="shrink-0 text-primary" />
        Average delivery time
      </h2>
      <Link href="/delivery-times" className="shrink-0 text-xs font-semibold text-primary hover:underline">
        Full guide
      </Link>
    </div>
  );
}

/** Average delivery time card for a product page. Renders nothing when the guide has no figure. */
export function ProductDeliveryTimes({
  product,
  samples,
  onQuickerDelivery,
}: {
  product: DeliveryProduct;
  samples: boolean;
  onQuickerDelivery?: () => void;
}) {
  const car = useCarDelivery(product);
  const cardClass = "mb-5 overflow-hidden rounded-2xl border border-border bg-white text-sm shadow-sm";

  if (isAutomotiveProduct(product)) {
    if (!car) return null;
    return (
      <section className={cardClass}>
        <CardHeading />
        <dl>
          <Row label="Delhi/NCR" value={carWait(car.delhi)} />
          <Row label="Punjab" value={carWait(car.punjab)} />
          <Row label="Other cities" value="Dealer will confirm" />
          <Row label="Test drive at home, Delhi/NCR and Punjab" value={formatDays(HOME_TEST_DRIVE_DAYS)} />
        </dl>
        <p className="border-t border-border/70 px-4 py-3 text-xs leading-relaxed text-muted-foreground">
          Estimated from booking. The wait changes with variant, colour and dealer stock, and the dealer confirms it with your order.
        </p>
        {car.quicker && onQuickerDelivery ? (
          <div className="border-t border-border/70 bg-muted/50 px-4 py-3">
            <p className="text-sm font-semibold text-foreground">Want it sooner?</p>
            <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
              We'll check other colours, variants and dealers in Delhi/NCR and Punjab. Earlier delivery depends on availability and isn't guaranteed. We'll confirm any new timeline or price difference before you decide.
            </p>
            <button
              type="button"
              onClick={onQuickerDelivery}
              className="mt-2.5 rounded-xl border border-primary bg-white px-4 py-2.5 text-sm font-bold text-primary transition-colors hover:bg-orange-50"
            >
              Request quicker delivery
            </button>
          </div>
        ) : null}
      </section>
    );
  }

  const group = deliveryGroup(product);
  if (!group) return null;
  const rows = [
    { label: "Within India", sample: INDIA_SAMPLE_DAYS[group], bulk: INDIA_BULK_DAYS[group] },
    ...OVERSEAS_REGIONS.map((region) => ({
      label: region.label,
      sample: OVERSEAS_SAMPLE_DAYS[region.id],
      bulk: OVERSEAS_BULK_DAYS[region.id][group],
    })),
  ];

  return (
    <section className={cardClass}>
      <CardHeading />
      <table className="w-full">
        <thead className="bg-muted/60 text-xs text-muted-foreground">
          <tr>
            <th scope="col" className="px-4 py-2 text-left font-semibold">Deliver to</th>
            {samples ? <th scope="col" className="px-2 py-2 text-right font-semibold">Sample</th> : null}
            <th scope="col" className="py-2 pl-2 pr-4 text-right font-semibold">Bulk order</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label} className="border-t border-border/70">
              <th scope="row" className="px-4 py-2.5 text-left font-normal text-muted-foreground">{row.label}</th>
              {samples ? <td className="px-2 py-2.5 text-right font-semibold tabular-nums">{formatDays(row.sample)}</td> : null}
              <td className="py-2.5 pl-2 pr-4 text-right font-semibold tabular-nums">{formatDays(row.bulk)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="border-t border-border/70 px-4 py-3 text-xs leading-relaxed text-muted-foreground">
        Estimates, confirmed with your order. Bulk time starts once the advance is received. Overseas bulk orders go by sea to the destination port.
      </p>
    </section>
  );
}

/** One-line estimate for the bulk order, fleet enquiry and car booking forms. */
export function OrderDeliveryNote({ product }: { product: DeliveryProduct }) {
  const car = useCarDelivery(product);
  const group = deliveryGroup(product);
  let text = "";
  if (car) {
    text =
      car.delhi && car.punjab
        ? `Delhi/NCR ${formatWeeks(car.delhi)}, Punjab ${formatWeeks(car.punjab)}. The dealer confirms the exact time for your variant, quantity and city.`
        : "The dealer will confirm the delivery time for this car.";
  } else if (group) {
    text = `${formatDays(INDIA_BULK_DAYS[group])} within India, once the advance is received. The supplier confirms the exact time with the quote.`;
  }
  if (!text) return null;
  return (
    <div className="flex items-start gap-2 rounded-xl border border-primary/20 bg-primary/5 p-3 text-sm">
      <Truck size={16} className="mt-0.5 shrink-0 text-primary" />
      <p>
        <span className="font-semibold text-secondary">Average delivery time: </span>
        <span className="text-muted-foreground">{text}</span>
      </p>
    </div>
  );
}
