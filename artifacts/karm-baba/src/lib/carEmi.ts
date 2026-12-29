export const EMI_DEFAULT_RATE = 9.8;
export const EMI_MIN_RATE = 8;
export const EMI_MAX_RATE = 18;
export const EMI_DEFAULT_YEARS = 4;
export const EMI_YEAR_OPTIONS = [1, 2, 3, 4, 5, 6, 7];
export const DOWN_PAYMENT_STEP = 1000;

/** 10% of the price, rounded to the nearest ₹1,000. */
export function defaultDownPayment(price: number) {
  return Math.round((price * 0.1) / DOWN_PAYMENT_STEP) * DOWN_PAYMENT_STEP;
}

export function calculateCarEmi({
  price,
  downPayment = defaultDownPayment(price),
  annualRate = EMI_DEFAULT_RATE,
  years = EMI_DEFAULT_YEARS,
}: {
  price: number;
  downPayment?: number;
  annualRate?: number;
  years?: number;
}) {
  const down = Math.min(Math.max(0, downPayment), price);
  const loanAmount = price - down;
  const months = years * 12;
  const rate = annualRate / 12 / 100;
  const growth = (1 + rate) ** months;
  const exact = rate > 0 ? (loanAmount * rate * growth) / (growth - 1) : loanAmount / months;
  const emi = Math.round(exact);
  const payable = emi * months;
  return { downPayment: down, loanAmount, months, emi, payable, interest: Math.max(0, payable - loanAmount) };
}
