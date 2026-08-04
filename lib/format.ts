/**
 * Percentage formatting, in one place.
 *
 * The path breakdown multiplies several shares together, so the same number
 * gets rendered at several precisions on one screen. Centralising it is what
 * stops "12.5%" and "12.50%" appearing in the same column.
 *
 * Scaffold status: signatures are settled, precision rules are provisional.
 * Adjust once the path breakdown exists and you can see the digits line up.
 */

/** `0.125` → `"12.5%"`. Shares are stored as 0–1 fractions everywhere. */
export function percent(fraction: number, digits = 1): string {
  return `${(fraction * 100).toFixed(digits)}%`
}

/**
 * Fixed-width variant for the multiplication chain, where the decimal points
 * must align vertically down a column of mono text.
 */
export function percentAligned(fraction: number, digits = 1): string {
  return percent(fraction, digits).padStart(digits + 6, ' ')
}

/** Product of a chain of shares. Exported so tests can hit it directly. */
export function multiplyShares(shares: number[]): number {
  return shares.reduce((acc, share) => acc * share, 1)
}
