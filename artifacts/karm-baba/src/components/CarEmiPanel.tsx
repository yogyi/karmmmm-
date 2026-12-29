import { useId, useState } from "react";
import { Calculator, ChevronDown } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import {
  DOWN_PAYMENT_STEP,
  EMI_DEFAULT_RATE,
  EMI_DEFAULT_YEARS,
  EMI_MAX_RATE,
  EMI_MIN_RATE,
  EMI_YEAR_OPTIONS,
  calculateCarEmi,
  defaultDownPayment,
} from "@/lib/carEmi";
import { formatInrAmount } from "@/lib/carOnRoadPrices";

export type EmiVariant = { name: string; fuel?: string; transmission?: string; price: number };

function shortPrice(amount: number) {
  if (amount >= 10_000_000) return `₹${(amount / 10_000_000).toFixed(2)} Crore`;
  return `₹${(amount / 100_000).toFixed(2)} Lakh`;
}

function variantLabel(variant: EmiVariant) {
  const details = [variant.fuel, variant.transmission].filter(Boolean).join(", ");
  return `${variant.name}${details ? ` (${details})` : ""} · ${shortPrice(variant.price)}`;
}

function RangeField({
  label,
  display,
  min,
  max,
  step,
  value,
  minLabel,
  maxLabel,
  onChange,
}: {
  label: string;
  display: string;
  min: number;
  max: number;
  step: number | "any";
  value: number;
  minLabel: string;
  maxLabel: string;
  onChange: (value: number) => void;
}) {
  const id = useId();
  const fill = max > min ? ((value - min) / (max - min)) * 100 : 0;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-4">
        <label htmlFor={id} className="text-sm text-muted-foreground">{label}</label>
        <span className="text-base font-bold tabular-nums text-foreground">{display}</span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={display}
        onChange={(event) => onChange(Number(event.target.value))}
        style={{
          background: `linear-gradient(to right, hsl(var(--primary)) ${fill}%, hsl(var(--border)) ${fill}%) center / 100% 6px no-repeat`,
        }}
        className="mt-2 block h-7 w-full cursor-pointer appearance-none rounded-full focus-visible:outline-none [&::-moz-range-thumb]:h-5 [&::-moz-range-thumb]:w-5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-solid [&::-moz-range-thumb]:border-primary [&::-moz-range-thumb]:bg-white [&::-webkit-slider-thumb]:h-6 [&::-webkit-slider-thumb]:w-6 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-solid [&::-webkit-slider-thumb]:border-primary [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:shadow-md focus-visible:[&::-webkit-slider-thumb]:ring-4 focus-visible:[&::-webkit-slider-thumb]:ring-primary/25"
      />
      <div className="mt-0.5 flex justify-between text-xs tabular-nums text-muted-foreground">
        <span>{minLabel}</span>
        <span>{maxLabel}</span>
      </div>
    </div>
  );
}

/** Monthly EMI summary for one car, with a side panel to change the loan terms. */
export function CarEmiPanel({
  carName,
  priceLabel,
  basis,
  variants,
  variantIndex,
  onVariantChange,
  onBook,
}: {
  carName: string;
  priceLabel: string;
  basis: string;
  variants: EmiVariant[];
  variantIndex: number;
  onVariantChange: (index: number) => void;
  onBook?: () => void;
}) {
  const variantId = useId();
  const [open, setOpen] = useState(false);
  const [customDown, setCustomDown] = useState<number | null>(null);
  const [annualRate, setAnnualRate] = useState(EMI_DEFAULT_RATE);
  const [years, setYears] = useState(EMI_DEFAULT_YEARS);

  const price = variants[variantIndex]?.price ?? 0;
  if (!(price > 0)) return null;

  const result = calculateCarEmi({
    price,
    downPayment: customDown ?? defaultDownPayment(price),
    annualRate,
    years,
  });

  function changeDownPayment(value: number) {
    // The price is rarely a multiple of the step, so the last stop snaps to the full price.
    setCustomDown(price - value < DOWN_PAYMENT_STEP ? price : value);
  }

  return (
    <>
      <div className="rounded-2xl border border-border bg-white p-4 shadow-sm">
        <h2 className="font-heading text-lg font-bold text-foreground">Calculate EMI</h2>
        <div className="mt-2 text-sm text-muted-foreground">Your monthly EMI</div>
        <div className="text-2xl font-black tabular-nums text-foreground">{formatInrAmount(result.emi)}</div>
        <p className="mt-1 text-sm text-muted-foreground">
          {annualRate}% interest for {result.months} months, with {formatInrAmount(result.downPayment)} down payment
        </p>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-primary bg-white px-4 py-3 text-sm font-bold text-primary transition-colors hover:bg-orange-50"
        >
          <Calculator size={16} className="shrink-0" />
          Edit EMI
        </button>
      </div>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-md">
          <div className="border-b border-border py-4 pl-5 pr-12">
            <SheetTitle className="font-heading text-lg font-bold leading-snug">Calculate EMI of {carName}</SheetTitle>
            <SheetDescription className="sr-only">
              Change the variant, down payment, interest rate and loan period to see the monthly EMI.
            </SheetDescription>
          </div>

          <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-5 py-5">
            {variants.length > 1 ? (
              <div>
                <label htmlFor={variantId} className="text-sm text-muted-foreground">Change variant</label>
                <div className="relative mt-1">
                  <select
                    id={variantId}
                    value={variantIndex}
                    onChange={(event) => onVariantChange(Number(event.target.value))}
                    className="w-full appearance-none truncate rounded-xl border border-border bg-white py-3 pl-3 pr-10 text-sm font-semibold text-foreground"
                  >
                    {variants.map((item, index) => (
                      <option key={`${item.name}-${index}`} value={index}>{variantLabel(item)}</option>
                    ))}
                  </select>
                  <ChevronDown size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                </div>
              </div>
            ) : null}

            <div className="flex items-baseline justify-between gap-4">
              <span className="text-sm text-muted-foreground">{priceLabel}</span>
              <span className="text-base font-bold tabular-nums text-foreground">{formatInrAmount(price)}</span>
            </div>

            <RangeField
              label="Down payment"
              display={formatInrAmount(result.downPayment)}
              min={0}
              max={price}
              step={DOWN_PAYMENT_STEP}
              value={result.downPayment}
              minLabel="₹0"
              maxLabel={formatInrAmount(price)}
              onChange={changeDownPayment}
            />

            <RangeField
              label="Bank interest rate"
              display={`${annualRate}%`}
              min={EMI_MIN_RATE}
              max={EMI_MAX_RATE}
              step={0.1}
              value={annualRate}
              minLabel={`${EMI_MIN_RATE}%`}
              maxLabel={`${EMI_MAX_RATE}%`}
              onChange={(value) => setAnnualRate(Math.round(value * 10) / 10)}
            />

            <fieldset>
              <legend className="text-sm text-muted-foreground">Loan period (years)</legend>
              <div className="mt-2 grid grid-cols-7 overflow-hidden rounded-xl border border-border">
                {EMI_YEAR_OPTIONS.map((option) => (
                  <button
                    key={option}
                    type="button"
                    aria-pressed={years === option}
                    aria-label={`${option} ${option === 1 ? "year" : "years"}`}
                    onClick={() => setYears(option)}
                    className={`border-l border-border py-3 text-sm font-bold tabular-nums transition-colors first:border-l-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary ${
                      years === option ? "bg-secondary text-white" : "bg-white text-foreground hover:bg-muted"
                    }`}
                  >
                    {option}
                  </button>
                ))}
              </div>
            </fieldset>

            <dl className="divide-y divide-border border-y border-border text-sm">
              {[
                ["Total loan amount", result.loanAmount],
                ["Total interest", result.interest],
                ["Payable amount", result.payable],
              ].map(([label, amount]) => (
                <div key={label} className="flex items-baseline justify-between gap-4 py-3">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="text-base font-bold tabular-nums text-foreground">{formatInrAmount(Number(amount))}</dd>
                </div>
              ))}
            </dl>

            <p className="text-xs leading-relaxed text-muted-foreground">
              This is an estimate. Your bank sets the final interest rate, fees and loan approval.
            </p>
          </div>

          <div className="border-t border-border bg-white px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 shadow-[0_-8px_20px_-16px_rgba(26,39,68,0.4)]">
            <div className="flex items-center justify-between gap-4" aria-live="polite">
              <div className="text-sm text-muted-foreground">
                <div className="text-base font-bold text-foreground">EMI per month</div>
                {basis}
              </div>
              <div className="text-2xl font-black tabular-nums text-foreground">{formatInrAmount(result.emi)}</div>
            </div>
            {onBook ? (
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onBook();
                }}
                className="mt-3 w-full rounded-xl bg-primary px-4 py-3.5 text-sm font-bold text-white transition-colors hover:bg-primary/90"
              >
                Book car · ₹11,000 advance
              </button>
            ) : null}
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
