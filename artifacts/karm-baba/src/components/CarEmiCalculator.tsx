import { useEffect, useMemo, useState } from "react";
import { Lightbulb } from "lucide-react";
import { Slider } from "@/components/ui/slider";
import { listProducts } from "@workspace/api-client-react";
import { countCarsWithinEmiBudget, formatInrAmount } from "@/lib/carOnRoadPrices";

let listedCarNames: Promise<string[]> | null = null;

async function loadListedCarNames() {
  if (!listedCarNames) {
    listedCarNames = (async () => {
      const names: string[] = [];
      let page = 1;
      while (page <= 10) {
        const data = await listProducts({ categoryId: 7, limit: 100, page } as any);
        names.push(...data.items.map((item) => item.name));
        if (names.length >= data.total || data.items.length === 0) break;
        page += 1;
      }
      return names;
    })().catch((error) => {
      listedCarNames = null;
      throw error;
    });
  }
  return listedCarNames;
}

const SLIDER_MIN = 10_000;
const SLIDER_MAX = 250_000;
const DEFAULT_BUDGET = 15_000;

function parseBudget(value: string) {
  const digits = value.replace(/[^\d]/g, "");
  if (!digits) return 0;
  return Math.min(3_000_000, Number(digits));
}

function formatBudgetInput(amount: number) {
  return amount > 0 ? formatInrAmount(amount) : "";
}

export function CarEmiCalculator({
  initialBudget = DEFAULT_BUDGET,
  matchCount,
  onViewMatches,
}: {
  initialBudget?: number;
  matchCount?: number | null;
  onViewMatches: (budget: number) => void;
}) {
  const [budget, setBudget] = useState(initialBudget > 0 ? initialBudget : DEFAULT_BUDGET);
  const [draft, setDraft] = useState(formatBudgetInput(initialBudget > 0 ? initialBudget : DEFAULT_BUDGET));
  const [localCount, setLocalCount] = useState<number | null>(matchCount ?? null);

  useEffect(() => {
    const next = initialBudget > 0 ? initialBudget : DEFAULT_BUDGET;
    setBudget(next);
    setDraft(formatBudgetInput(next));
  }, [initialBudget]);

  useEffect(() => {
    if (matchCount != null) {
      setLocalCount(matchCount);
      return;
    }
    let active = true;
    loadListedCarNames()
      .then((names) => countCarsWithinEmiBudget(budget, names))
      .then((count) => {
        if (active) setLocalCount(count);
      })
      .catch(() => {
        if (active) setLocalCount(null);
      });
    return () => {
      active = false;
    };
  }, [budget, matchCount]);

  const sliderValue = useMemo(
    () => Math.min(SLIDER_MAX, Math.max(SLIDER_MIN, budget || DEFAULT_BUDGET)),
    [budget],
  );

  function applyBudget(next: number) {
    const safe = Math.max(1_000, Math.min(3_000_000, Math.round(next)));
    setBudget(safe);
    setDraft(formatBudgetInput(safe));
  }

  return (
    <section className="rounded-2xl border border-orange-100 bg-gradient-to-br from-[#fff7f0] to-white p-4 sm:p-5 shadow-[0_12px_28px_-18px_rgba(26,39,68,0.28)]">
      <h2 className="font-heading text-xl sm:text-2xl font-bold text-foreground">Browse Cars by EMI</h2>
      <div className="mt-4 rounded-2xl border border-orange-100 bg-white p-4">
        <label className="block text-sm font-semibold text-foreground" htmlFor="car-emi-budget">
          Set Your Monthly EMI Budget
        </label>
        <input
          id="car-emi-budget"
          inputMode="numeric"
          value={draft}
          onChange={(event) => {
            const next = parseBudget(event.target.value);
            setDraft(next > 0 ? formatBudgetInput(next) : "");
            if (next > 0) setBudget(next);
          }}
          onBlur={() => applyBudget(budget || DEFAULT_BUDGET)}
          className="mt-2 w-full rounded-xl border border-border bg-white px-3 py-2.5 text-base font-semibold tabular-nums text-foreground outline-none focus:border-primary"
        />

        <div className="mt-4 px-1">
          <Slider
            min={SLIDER_MIN}
            max={SLIDER_MAX}
            step={1000}
            value={[sliderValue]}
            onValueChange={(value) => applyBudget(value[0] ?? DEFAULT_BUDGET)}
            aria-label="Monthly EMI budget"
          />
          <div className="mt-2 flex items-center justify-between text-[11px] text-muted-foreground">
            <span>₹10,000</span>
            <span>₹2,50,000</span>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => applyBudget(10_000)}
            className="rounded-full border border-border bg-white px-3 py-1.5 text-xs font-semibold text-foreground hover:border-primary/40"
          >
            {"< ₹10k"}
          </button>
          {[20_000, 40_000, 60_000].map((step) => (
            <button
              key={step}
              type="button"
              onClick={() => applyBudget(budget + step)}
              className="rounded-full border border-border bg-white px-3 py-1.5 text-xs font-semibold text-foreground hover:border-primary/40"
            >
              +{step / 1000}k
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => onViewMatches(budget || DEFAULT_BUDGET)}
          className="mt-4 w-full rounded-xl border border-primary bg-white px-4 py-3 text-sm font-bold text-primary hover:bg-orange-50"
        >
          View Matching Cars
        </button>

        <p className="mt-3 flex items-start gap-1.5 text-xs text-muted-foreground">
          <Lightbulb size={14} className="mt-0.5 shrink-0 text-primary" />
          <span>
            {localCount != null
              ? `${localCount.toLocaleString("en-IN")} cars fit an EMI of ${formatInrAmount(budget)}/month. Increase your budget to view maximum options.`
              : "Increase your budget to view maximum options"}
          </span>
        </p>
      </div>
    </section>
  );
}
