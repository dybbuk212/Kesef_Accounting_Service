/**
 * Moroccan TVA rates (basis points). Standard 20%, reduced 14% (vestiaire etc.),
 * 10% (services bancaires, transports…), 7% (eau/électricité, produits de base),
 * 0% export / exonéré. Kept as data — never hard-code a rate inside a journal line.
 */
export const MA_VAT_RATES_BP = [2000, 1400, 1000, 700, 0] as const;
export type MaVatRateBp = (typeof MA_VAT_RATES_BP)[number];

export function isKnownVatRate(bp: number | null | undefined): boolean {
  return bp != null && (MA_VAT_RATES_BP as readonly number[]).includes(bp);
}

/**
 * VAT amount in centimes for a net (HT) amount in centimes.
 * Integer arithmetic only: round(ht * bp / 10000) with half-up rounding.
 */
export function vatFromNetHt(htCentimes: number, rateBp: number): number {
  if (!Number.isSafeInteger(htCentimes) || !Number.isSafeInteger(rateBp)) {
    throw new TypeError("vatFromNetHt expects integer centimes and integer basis points.");
  }
  const numerator = htCentimes * rateBp;
  // half-up for positives, half-away-from-zero for negatives
  return numerator >= 0
    ? Math.floor((numerator + 5000) / 10000)
    : -Math.floor((-numerator + 5000) / 10000);
}

/** Net (HT) amount from a gross (TTC) amount: ht = ttc * 10000 / (10000 + bp), half-up. */
export function netHtFromGrossTtc(ttcCentimes: number, rateBp: number): number {
  if (!Number.isSafeInteger(ttcCentimes) || !Number.isSafeInteger(rateBp)) {
    throw new TypeError("netHtFromGrossTtc expects integers.");
  }
  const denom = 10000 + rateBp;
  const numerator = ttcCentimes * 10000;
  return numerator >= 0
    ? Math.floor((numerator + denom / 2) / denom)
    : -Math.floor((-numerator + denom / 2) / denom);
}

export function vatFromGrossTtc(ttcCentimes: number, rateBp: number): number {
  return ttcCentimes - netHtFromGrossTtc(ttcCentimes, rateBp);
}
