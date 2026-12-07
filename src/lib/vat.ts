// Ghana VAT, from 1 January 2026 (VAT Act, 2025 (Act 1151)).
// The standard rate is 20% of the value of the supply, made up of VAT 15%,
// NHIL 2.5% and GETFund 2.5%. Only VAT-registered businesses may charge it.
// Registration is required once taxable sales of goods pass GH₵750,000 in
// 12 months. Check https://gra.gov.gh for changes before relying on these.
//
// On U7, prices are VAT-inclusive: a VAT-registered seller's price already
// contains the 20%. These helpers work out how much of a price is VAT.

export const VAT_TOTAL_RATE = 20;
export const VAT_PARTS = [
  { name: "VAT", rate: 15 },
  { name: "NHIL", rate: 2.5 },
  { name: "GETFund levy", rate: 2.5 },
] as const;
export const VAT_REGISTRATION_THRESHOLD = 750_000;
export const VAT_LAW = "VAT Act, 2025 (Act 1151)";

const round2 = (n: number) => Math.round(n * 100) / 100;

/** VAT + NHIL + GETFund contained in a VAT-inclusive amount (amount × 20/120). */
export function vatIncluded(inclusiveAmount: number, rate = VAT_TOTAL_RATE): number {
  return round2((inclusiveAmount * rate) / (100 + rate));
}

/** Splits a VAT-inclusive amount into the price before tax and each levy. */
export function vatBreakdown(inclusiveAmount: number) {
  const net = inclusiveAmount / (1 + VAT_TOTAL_RATE / 100);
  const parts = VAT_PARTS.map((p) => ({ name: p.name, rate: p.rate, amount: round2((net * p.rate) / 100) }));
  const totalTax = vatIncluded(inclusiveAmount);
  // Put any rounding difference on the VAT line so the parts add up exactly.
  const diff = round2(totalTax - parts.reduce((sum, p) => sum + p.amount, 0));
  parts[0] = { ...parts[0], amount: round2(parts[0].amount + diff) };
  return { net: round2(inclusiveAmount - totalTax), totalTax, parts };
}

/** Ghana VAT/TIN numbers: letters, digits and dashes, e.g. C0012345678 or GHA-123456789-0. */
export const VAT_NUMBER_PATTERN = /^[A-Z0-9][A-Z0-9-]{8,18}[A-Z0-9]$/;

export function normalizeVatNumber(value: string): string {
  return value.replace(/\s+/g, "").toUpperCase();
}
