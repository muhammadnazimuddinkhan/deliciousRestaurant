export const toCents = (units: number): number => Math.round(units * 100);
export const fromCents = (cents: number): number => cents / 100;

export function applyTaxBps(baseCents: number, bps: number): number {
  if (bps <= 0) return 0;
  return Math.round((baseCents * bps) / 10000);
}

export interface TotalsInput {
  subtotalCents: number;
  discountCents: number;
  taxRateBps: number;
}

export interface Totals {
  subtotalCents: number;
  discountCents: number;
  taxCents: number;
  totalCents: number;
}

export function computeTotals({ subtotalCents, discountCents, taxRateBps }: TotalsInput): Totals {
  const safeDiscount = Math.min(Math.max(0, Math.round(discountCents)), subtotalCents);
  const taxable = subtotalCents - safeDiscount;
  const taxCents = applyTaxBps(taxable, taxRateBps);
  return { subtotalCents, discountCents: safeDiscount, taxCents, totalCents: taxable + taxCents };
}
