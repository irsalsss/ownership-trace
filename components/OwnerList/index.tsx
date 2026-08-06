'use client'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { PathBreakdown } from '@/components/PathBreakdown'
import { percent } from '@/lib/format'
import { ChevronDown, ChevronRight } from '@/lib/icons'
import { QUERY_LIMITS } from '@/lib/limits'
import type { BeneficialOwner } from '@/lib/types'

const OWNER_CAP = QUERY_LIMITS.OWNERS

/**
 * The ranked list of people who ultimately control the company.
 *
 * Three things here are easy to get subtly wrong and are worth stating:
 *
 *   - **"Reached by N chains" is `pathCount`, never `paths.length`.** Q1 caps the
 *     chains it carries at twenty, largest-first, so the two diverge exactly when
 *     the number matters most.
 *   - **"New at this threshold" is derived, never stored.** The set is computed
 *     by the page from two query results — the active threshold and the fixed
 *     0.25 baseline — so no server data is mirrored into React state (R4). The
 *     query cache owns both; the page only subtracts one from the other.
 *   - **The selected owner lives on the page, not here.** Both this list and the
 *     diagram read the same value, which is what makes selecting in one mark the
 *     same person in the other (FR-046).
 *
 * **The diagram control is a disclosure, not a view switch, and it now says so.**
 * It used to be a "Written" / "Diagram" pair carrying `aria-pressed`, which
 * announced that choosing "Diagram" deselected "Written" — and that was never
 * what happened. The page keeps this list mounted and *appends* the diagram
 * below it, because the written list is the complete record and the diagram is
 * supplementary (FR-040, SC-018); hiding the record to fix the mismatch would
 * have broken the requirement rather than the label. So the label was made
 * honest instead: one button that reads "Show diagram" or "Hide diagram", with
 * `aria-expanded` reporting exactly the thing it does. `aria-pressed` is gone,
 * because there is no second option for it to be pressed *against*.
 */
export function OwnerList({
  owners,
  threshold,
  newlyVisibleIds,
  selectedId,
  onSelect,
  isDiagramShown,
  onToggleDiagram,
}: {
  owners: BeneficialOwner[]
  threshold: number
  newlyVisibleIds: ReadonlySet<string>
  selectedId: string | null
  onSelect: (id: string | null) => void
  isDiagramShown?: boolean
  onToggleDiagram?: (next: boolean) => void
}) {
  return (
    <div>
      {/*
        The toggle is pure UI state in `useState`, never the query cache. Both
        forms read the same fetched result, so revealing the diagram issues no
        request and cannot change the active threshold (FR-040, SC-016).
      */}
      {isDiagramShown !== undefined && onToggleDiagram ? (
        <div className="mb-3 flex items-center gap-1">
          <Button
            type="button"
            size="sm"
            variant={isDiagramShown ? 'secondary' : 'ghost'}
            aria-expanded={isDiagramShown}
            onClick={() => onToggleDiagram(!isDiagramShown)}
          >
            {isDiagramShown ? 'Hide diagram' : 'Show diagram'}
          </Button>
        </div>
      ) : null}

      <ul className="divide-y divide-border border-y border-border">
        {owners.map(owner => {
          const isOpen = selectedId === owner.id
          const isNew = newlyVisibleIds.has(owner.id)
          const chainsCapped = owner.pathCount > owner.paths.length

          /*
            Two ids, and they are not interchangeable. `owner-<id>` names the
            row and is the anchor `components/FlagPanel` links to (FR-023);
            `owner-<id>-chains` names the panel the trigger discloses. Pointing
            `aria-controls` at the row itself would claim the trigger controls
            its own container, which is both false and circular.

            It is only set while the panel exists. `aria-controls` referring to
            an id that is not in the document is an ARIA violation, and the
            chains are unmounted rather than hidden when the row is collapsed.
          */
          const panelId = `owner-${owner.id}-chains`

          return (
            // The id is the anchor the sub-threshold flag links to (FR-023).
            <li key={owner.id} id={`owner-${owner.id}`} className="owner-row scroll-mt-6">
              <button
                type="button"
                onClick={() => onSelect(isOpen ? null : owner.id)}
                aria-expanded={isOpen}
                aria-controls={isOpen ? panelId : undefined}
                className="flex w-full items-center gap-3 py-4 text-left hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none"
              >
                {isOpen ? (
                  <ChevronDown className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                ) : (
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                )}

                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{owner.name}</span>
                    {isNew ? (
                      <Badge variant="secondary">New at this threshold</Badge>
                    ) : null}
                  </span>
                  <span className="mt-0.5 block text-sm text-muted-foreground">
                    Reached by {owner.pathCount}{' '}
                    {owner.pathCount === 1 ? 'chain' : 'chains'}
                    {chainsCapped ? `, ${owner.paths.length} shown` : ''}
                  </span>
                </span>

                <span className="shrink-0 font-mono text-lg tabular-nums">
                  {percent(owner.effective)}
                </span>
              </button>

              {isOpen ? (
                /*
                  `role="group"` rather than `region`: a disclosure panel that
                  became a landmark would put one entry per expanded row into
                  the landmark list. The name repeats the owner because
                  `aria-controls` alone tells a screen reader that a panel
                  exists without telling it whose arithmetic is inside.
                */
                <div
                  id={panelId}
                  role="group"
                  aria-label={`Ownership chains for ${owner.name}`}
                  className="space-y-4 pb-5 pl-7"
                >
                  {/*
                    Keyed on the chain itself, not on its position. The chains
                    are re-ordered by Q1 as the threshold moves, so an index key
                    would reuse a row for a different chain.
                  */}
                  {owner.paths.map((path, index) => (
                    <PathBreakdown
                      key={path.nodes.map(node => node.id).join('>')}
                      path={path}
                      capped={chainsCapped && index === owner.paths.length - 1}
                    />
                  ))}
                </div>
              ) : null}
            </li>
          )
        })}
      </ul>

      {/*
        FR-009: every bound the reader is subject to is disclosed. The cap test is
        `length === CAP` because that test cannot tell a result of exactly fifty
        from a truncated one, and silence is the thing the requirement forbids.
      */}
      <p className="pt-3 text-xs text-muted-foreground">
        {owners.length === OWNER_CAP
          ? `Showing the first ${OWNER_CAP} owners at or above ${percent(threshold, 0)}.`
          : `${owners.length} ${owners.length === 1 ? 'owner' : 'owners'} at or above ${percent(threshold, 0)}.`}{' '}
        Ownership is traced up to six steps back from this company, so a chain
        longer than that is not counted here.
      </p>
    </div>
  )
}
