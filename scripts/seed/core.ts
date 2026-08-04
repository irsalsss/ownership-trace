/**
 * The ~60 hand-written scenario nodes. This file is the story.
 *
 * Keep it readable as prose. Every planted pattern the demo relies on — the
 * circular holding, the shared owner across two bidders, the chain that never
 * reaches a person — lives here and nowhere else. If it ends up mixed in with
 * generated filler (background.ts) it becomes impossible to find, and those
 * patterns *are* the demo (SCAFFOLD §5).
 *
 * SCAFFOLD STATUS: empty. Author against docs/wexa-ai-draft.md §5 and §10 —
 * each screen in §10 needs a scenario here that makes it worth looking at.
 */

export interface SeedCompany {
  id: string
  name: string
  jurisdiction: string
}

export interface SeedPerson {
  id: string
  name: string
}

/** `from` owns `share` (0–1) of `to`. Both ids may be a company or a person. */
export interface SeedOwnership {
  from: string
  to: string
  share: number
}

export const COMPANIES: SeedCompany[] = []

export const PEOPLE: SeedPerson[] = []

export const OWNERSHIP: SeedOwnership[] = []
