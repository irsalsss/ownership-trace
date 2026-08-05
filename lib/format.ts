/**
 * Percentage formatting, in one place.
 *
 * The path breakdown multiplies several shares together, so the same number gets
 * rendered at several precisions on one screen. Centralising it is what stops
 * "12.5%" and "12.50%" appearing in the same column (FR-032).
 *
 * Shares are 0–1 fractions everywhere else in the codebase. A `0.25` reaching a
 * component as `25` is a bug, and this file is the only place the conversion
 * happens.
 */

/** `0.125` → `"12.5%"`. Shares are stored as 0–1 fractions everywhere. */
export function percent(fraction: number, digits = 1): string {
  return `${(fraction * 100).toFixed(digits)}%`
}

/**
 * `0.8` → `"0.80"`. The factors on the multiplication line are shown as the
 * fractions they are, so `0.80 × 0.60 × 0.55 = 26.4%` reads as arithmetic
 * anyone can check rather than as three percentages that mysteriously shrink.
 */
export function factor(fraction: number, digits = 2): string {
  return fraction.toFixed(digits)
}

/** Product of a chain of shares. Exported so tests can hit it directly. */
export function multiplyShares(shares: number[]): number {
  return shares.reduce((acc, share) => acc * share, 1)
}

/**
 * Inclusion is decided on the unrounded value, never on the displayed one
 * (FR-015). An owner at 24.98% renders as "25.0%" and is still below a 25%
 * threshold; this helper exists so that rule is stated once and tested once,
 * rather than re-derived at each call site.
 */
export function meetsThreshold(fraction: number, threshold: number): boolean {
  return fraction >= threshold
}

/**
 * Turn a company id into a search fragment for the not-found state (R7).
 *
 * `"c-summit-ridge"` → `"summit"`. Strips the `c-` / `p-` prefix, splits on `-`,
 * takes the longest segment, and returns null when what is left is shorter than
 * two characters — Q7 is never called with a fragment it would reject.
 */
export function idToSearchFragment(id: string): string | null {
  const withoutPrefix = id.replace(/^[cp]-/, '')
  const longest = withoutPrefix
    .split('-')
    .reduce((best, segment) => (segment.length > best.length ? segment : best), '')
  return longest.length >= 2 ? longest : null
}
