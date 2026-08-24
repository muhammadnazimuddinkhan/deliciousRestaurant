const wholeFmt = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const fracFmt = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function digits(cents: number): string {
  const units = Math.abs(cents) / 100;
  const isWhole = Math.round(Math.abs(cents)) % 100 === 0;
  return isWhole ? wholeFmt.format(units) : fracFmt.format(units);
}

export function formatPkr(cents: number): string {
  if (!Number.isFinite(cents)) return "Rs. 0";
  return `Rs. ${digits(cents)}`;
}

export function formatPkrSigned(cents: number): string {
  if (!Number.isFinite(cents)) return "Rs. 0";
  return cents < 0 ? `Rs. -${digits(cents)}` : `Rs. ${digits(cents)}`;
}

export function parseRupeesToCents(input: string): number {
  const n = Number.parseFloat(input);
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}
