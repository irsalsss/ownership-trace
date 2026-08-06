/**
 * The flag panel's arithmetic, separated from the flag panel's markup.
 *
 * `components/FlagPanel` carried these three as file-local functions, so the only
 * way to prove the FR-009 disclosure sentence was to render a panel and read it
 * back out of the DOM. They are pure, they answer a question about data rather
 * than about a view, and `lib/` is the half of the repo a Node-environment Vitest
 * run can reach — so they live here and the component imports them.
 *
 * `FLAG_CAPS` mirrors `lib/limits.ts`, which mirrors the `LIMIT` in
 * `lib/queries.ts`. Change one, change all three in the same edit.
 */

import { QUERY_LIMITS } from '@/lib/limits'
import type { Flag, FlagKind } from '@/lib/types'

/**
 * Each kind is capped by its own query, so truncation is tested per kind.
 *
 * The single `flags.length === 35` test this replaces was the sum of three
 * independent `LIMIT`s, and a sum only fires when all three max out at once:
 * twenty truncated sub-threshold flags with no loop and no dormant shareholder
 * came to twenty, matched nothing, and the cap went undisclosed — the exact
 * silence FR-009 forbids.
 */
export const FLAG_CAPS: Record<FlagKind, number> = {
  'sub-threshold-aggregation': QUERY_LIMITS.SUB_THRESHOLD_FLAGS,
  'circular-ownership': QUERY_LIMITS.CIRCULAR_FLAGS,
  'dormant-shareholder': QUERY_LIMITS.DORMANT_FLAGS,
}

export const FLAG_NOUNS: Record<FlagKind, string> = {
  'sub-threshold-aggregation': 'owners whose holdings add up',
  'circular-ownership': 'ownership loops',
  'dormant-shareholder': 'dormant shareholders',
}

/** The kinds that came back at their own cap, so the panel can name each one. */
export function cappedKinds(flags: Flag[]): FlagKind[] {
  const counts = new Map<FlagKind, number>()
  for (const flag of flags) {
    counts.set(flag.kind, (counts.get(flag.kind) ?? 0) + 1)
  }
  return [...counts.entries()]
    .filter(([kind, count]) => count === FLAG_CAPS[kind])
    .map(([kind]) => kind)
}

/**
 * The FR-009 sentence, or null when nothing was truncated.
 *
 * Null rather than an empty string: an empty string is a sentence the panel
 * would still render an element for, and a stray empty paragraph under the last
 * flag reads as a rendering fault.
 */
export function cappedDisclosure(flags: Flag[]): string | null {
  const capped = cappedKinds(flags)
  if (capped.length === 0) return null

  const clauses = capped
    .map(kind => `the first ${FLAG_CAPS[kind]} ${FLAG_NOUNS[kind]}`)
    .join(', and ')
  return `Showing ${clauses}. There may be more.`
}

/**
 * A stable key per flag. `key={index}` reorders with the threshold, because Q4's
 * rows come and go as it moves while Q5's and Q6's do not.
 */
export function flagKey(flag: Flag): string {
  switch (flag.kind) {
    case 'sub-threshold-aggregation':
      return `${flag.kind}:${flag.personId}`
    case 'circular-ownership':
      return `${flag.kind}:${flag.cycleIds.join('>')}`
    case 'dormant-shareholder':
      return `${flag.kind}:${flag.companyId}`
  }
}
