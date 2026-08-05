/**
 * The four companies bidding for the Metro Transit Authority contract.
 *
 * Nothing in the query set answers "which companies are the bidders": Q7 needs a
 * name fragment and Q8 needs an id. The landing chips (FR-002) and the
 * pre-selected compare picker (FR-017) both need the set up front, and the chip
 * copy is editorial — it could never have come from the graph.
 *
 * So this is a committed constant, and `scripts/seed/core.ts` imports it as the
 * source of truth for those four nodes rather than restating them (R18).
 */

export interface Bidder {
  id: string
  name: string
  jurisdiction: string
  /** Editorial one-liner for the landing chip — what makes this company interesting. */
  hook: string
}

export const BIDDERS: readonly Bidder[] = [
  {
    id: 'c-cascadia',
    name: 'Cascadia Infrastructure LLC',
    jurisdiction: 'DE',
    hook: 'One person controls 39.9% of it through two separate chains.',
  },
  {
    id: 'c-harborline',
    name: 'Harborline Construction Group Inc',
    jurisdiction: 'WA',
    hook: 'Three holdings, each too small to disclose, add up to 27%.',
  },
  {
    id: 'c-summit-ridge',
    name: 'Summit Ridge Builders LLC',
    jurisdiction: 'NV',
    hook: 'Shares a controlling owner with one of the other bidders.',
  },
  {
    id: 'c-delta',
    name: 'Delta Civil Works Inc',
    jurisdiction: 'OR',
    hook: 'Two named individuals, no intermediates, nothing flagged.',
  },
] as const
