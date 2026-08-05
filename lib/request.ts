/**
 * Request validation shared by the route handlers.
 *
 * `contracts/rest-api.md` § Common states the threshold rule once and applies it
 * to every endpoint that takes one. Three handlers do, so the rule is written
 * once here rather than three times — a second copy is how the owners endpoint
 * and the flags endpoint end up disagreeing about what a valid threshold is.
 */

import { ApiError } from '@/lib/errors'
import { DEFAULT_THRESHOLD } from '@/lib/threshold'

/**
 * A 0–1 fraction, never a percentage. Absent means the default. Anything that is
 * not a finite number in `[0, 1]` is a 400.
 *
 * The slider's 5%–50% range (FR-012) is a *client* constraint; the API accepts
 * the full range so the contract has one rule instead of two.
 */
export function parseThreshold(raw: string | number | null | undefined): number {
  if (raw === null || raw === undefined || raw === '') return DEFAULT_THRESHOLD

  const threshold = Number(raw)
  if (!Number.isFinite(threshold) || threshold < 0 || threshold > 1) {
    throw new ApiError('BAD_REQUEST', 'threshold must be a number between 0 and 1')
  }
  return threshold
}
