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
 *
 * **The parameter is `unknown` on purpose.** Two of the three callers read a
 * query string, which really is `string | null`, but `POST /api/compare` reads a
 * field off a JSON body that nobody has validated — and the declared type used
 * to be made true there by a cast rather than by a check. `Number()` is happy to
 * coerce the things a cast waves through: `true` becomes `1` and was accepted as
 * a 100% threshold, `[]` becomes `0` and asked for every owner in the graph, and
 * `['0.3']` becomes `0.3` and worked, which is worse. Typing the input as
 * `unknown` moves that check from the call site's good intentions into this
 * function, where the rule already lives.
 */
export function parseThreshold(raw: unknown): number {
  if (raw === null || raw === undefined || raw === '') return DEFAULT_THRESHOLD

  // Rejected before `Number()` ever sees it. A boolean, an array and an object
  // all have numeric coercions, and none of them is a threshold anybody meant.
  if (typeof raw !== 'string' && typeof raw !== 'number') {
    throw new ApiError('BAD_REQUEST', 'threshold must be a number between 0 and 1')
  }

  const threshold = Number(raw)
  if (!Number.isFinite(threshold) || threshold < 0 || threshold > 1) {
    throw new ApiError('BAD_REQUEST', 'threshold must be a number between 0 and 1')
  }
  return threshold
}
