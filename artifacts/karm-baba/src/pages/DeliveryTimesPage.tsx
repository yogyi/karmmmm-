import type { ReactNode } from "react";
import { Link } from "wouter";
import { PageHero } from "@/components/PageHero";
import {
  DELIVERY_GROUPS,
  HOME_TEST_DRIVE_DAYS,
  INDIA_BULK_DAYS,
  INDIA_SAMPLE_DAYS,
  OVERSEAS_BULK_DAYS,
  OVERSEAS_REGIONS,
  OVERSEAS_SAMPLE_DAYS,
  formatDays,
} from "@/lib/deliveryTimes";

function TimeTable({ head, rows }: { head: string[]; rows: string[][] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-muted/60 text-xs text-muted-foreground">
          <tr>
            {head.map((label, index) => (
              <th key={label} scope="col" className={`whitespace-nowrap px-4 py-2.5 font-semibold ${index === 0 ? "text-left" : "text-right"}`}>
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, ...cells]) => (
            <tr key={label} className="border-t border-border/70">
              <th scope="row" className="min-w-36 px-4 py-3 text-left font-medium text-foreground">{label}</th>
              {cells.map((cell, index) => (
                <td key={index} className="whitespace-nowrap px-4 py-3 text-right font-semibold tabular-nums">{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="kb-card overflow-hidden">
      <div className="px-4 py-4">
        <h2 className="font-heading text-lg font-bold text-secondary">{title}</h2>
        {note ? <p className="mt-0.5 text-sm text-muted-foreground">{note}</p> : null}
      </div>
      {children}
    </section>
  );
}

export function DeliveryTimesPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <PageHero
        compact
        eyebrow="Delivery"
        title="Average delivery times"
        description="How long samples, bulk orders and cars usually take to reach you."
      />
      <div className="space-y-6">
        <Section title="Within India" note="Bulk time starts once the advance is received. Mink blanket and carpet samples are fabric swatches. Comforters are sold in bulk only, without samples.">
          <TimeTable
            head={["Product", "Sample", "Bulk order"]}
            rows={DELIVERY_GROUPS.map((group) => [
              group.label,
              formatDays(INDIA_SAMPLE_DAYS[group.id]),
              formatDays(INDIA_BULK_DAYS[group.id]),
            ])}
          />
        </Section>

        <Section title="Overseas samples" note="Sent by courier.">
          <TimeTable
            head={["Destination", "Sample"]}
            rows={OVERSEAS_REGIONS.map((region) => [region.label, formatDays(OVERSEAS_SAMPLE_DAYS[region.id])])}
          />
        </Section>

        <Section title="Overseas bulk orders" note="By sea, to the destination port. Time starts once the advance is received.">
          <TimeTable
            head={["Product", ...OVERSEAS_REGIONS.map((region) => region.label)]}
            rows={DELIVERY_GROUPS.map((group) => [
              group.label,
              ...OVERSEAS_REGIONS.map((region) => formatDays(OVERSEAS_BULK_DAYS[region.id][group.id])),
            ])}
          />
        </Section>

        <Section title="Cars" note="Delivery time depends on the model, variant, colour and dealer stock.">
          <TimeTable
            head={["Service", "Delhi/NCR and Punjab"]}
            rows={[
              ["Test drive at home", formatDays(HOME_TEST_DRIVE_DAYS)],
              ["New car delivery", "Shown on each car"],
            ]}
          />
          <div className="border-t border-border/70 px-4 py-3 text-sm">
            <Link href="/products?categoryId=7" className="font-semibold text-primary hover:underline">Browse cars</Link>
          </div>
        </Section>

        <p className="text-sm leading-relaxed text-muted-foreground">
          All times are estimates and are confirmed with your order. Courier schedules, vessel sailings, customs clearance and holidays may affect delivery.
        </p>
      </div>
    </div>
  );
}
