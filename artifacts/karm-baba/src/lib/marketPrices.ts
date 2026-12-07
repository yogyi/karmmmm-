export type MarketQuote = {
  label: string;
  usd: number | null;
  inr: number;
  note: string;
};

const START = "@@markets";
const END = "@@end";

export function splitMarketBlock(description: string | null | undefined): {
  text: string;
  markets: MarketQuote[];
} {
  if (!description) return { text: "", markets: [] };
  const start = description.indexOf(START);
  const end = description.indexOf(END);
  if (start < 0 || end < start) return { text: description.trim(), markets: [] };

  const markets = description
    .slice(start + START.length, end)
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [label, usdRaw, inrRaw, note] = line.split("|").map((part) => part.trim());
      const inr = Number(inrRaw);
      if (!label || !Number.isFinite(inr)) return null;
      const usd = usdRaw ? Number(usdRaw) : null;
      return {
        label,
        usd: usd != null && Number.isFinite(usd) ? usd : null,
        inr,
        note: note || "",
      };
    })
    .filter((row): row is MarketQuote => row != null);

  const text = `${description.slice(0, start)}${description.slice(end + END.length)}`
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return { text, markets };
}

export function formatInr(value: number): string {
  return `₹${Math.round(value).toLocaleString("en-IN")}`;
}

export function formatUsd(value: number): string {
  return `$${Math.round(value).toLocaleString("en-US")}`;
}
