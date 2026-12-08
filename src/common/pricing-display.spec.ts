/**
 * Mirrors storefront compare-at / discount rules so regressions are caught in API CI.
 */
function shouldShowCompareAt(
  selling: number,
  compareAt?: number,
): compareAt is number {
  return (
    compareAt != null && Number.isFinite(compareAt) && compareAt > selling
  );
}

function discountPercentFromPrices(
  selling: number,
  compareAt?: number,
): number | null {
  if (!shouldShowCompareAt(selling, compareAt)) return null;
  return Math.round((1 - selling / compareAt) * 100);
}

describe('storefront pricing display rules', () => {
  it('hides strikethrough when original is missing or not higher', () => {
    expect(shouldShowCompareAt(499, undefined)).toBe(false);
    expect(shouldShowCompareAt(499, 499)).toBe(false);
    expect(shouldShowCompareAt(499, 400)).toBe(false);
    expect(shouldShowCompareAt(499, 0)).toBe(false);
  });

  it('shows discount only when original exceeds selling', () => {
    expect(shouldShowCompareAt(400, 500)).toBe(true);
    expect(discountPercentFromPrices(400, 500)).toBe(20);
    expect(discountPercentFromPrices(500, 500)).toBeNull();
    expect(discountPercentFromPrices(500)).toBeNull();
  });
});
