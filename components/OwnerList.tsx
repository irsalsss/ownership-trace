'use client'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { PathBreakdown } from '@/components/PathBreakdown'
import { percent } from '@/lib/format'
import { ChevronDown, ChevronRight } from '@/lib/icons'
import { QUERY_LIMITS } from '@/lib/limits'
import type { BeneficialOwner } from '@/lib/types'

const OWNER_CAP = QUERY_LIMITS.OWNERS

/** Which form of the panel is on screen. The written list is the default (FR-038). */
export type OwnerView = 'written' | 'diagram'

/**
 * The ranked list of people who ultimately control the company.
 *
 * Three things here are easy to get subtly wrong and are worth stating:
 *
 *   - **"Reached by N chains" is `pathCount`, never `paths.length`.** Q1 caps the
 *     chains it carries at twenty, largest-first, so the two diverge exactly when
 *     the number matters most.
 *   - **"New at this threshold" is derived, never stored.** The set is computed
 *     by the page from two SWR results — the active threshold and the fixed 0.25
 *     baseline — so no server data is mirrored into React state (R4).
 *   - **The selected owner lives on the page, not here.** Both this list and the
 *     diagram read the same value, which is what makes selecting in one mark the
 *     same person in the other (FR-046).
 */
export function OwnerList({
  owners,
  threshold,
  newlyVisibleIds,
  selectedId,
  onSelect,
  view,
  onViewChange,
}: {
  owners: BeneficialOwner[]
  threshold: number
  newlyVisibleIds: ReadonlySet<string>
  selectedId: string | null
  onSelect: (id: string | null) => void
  view?: OwnerView
  onViewChange?: (next: OwnerView) => void
}) {
  return (
    <div>
      {/*
        The toggle is pure UI state in `useState`, never SWR. Both forms read the
        same fetched result, so switching issues no request and cannot change the
        active threshold (FR-040, SC-016).
      */}
      {view && onViewChange ? (
        <div
          className="mb-3 flex items-center gap-1"
          role="group"
          aria-label="How to show the owners"
        >
          <Button
            type="button"
            size="sm"
            variant={view === 'written' ? 'secondary' : 'ghost'}
            aria-pressed={view === 'written'}
            onClick={() => onViewChange('written')}
          >
            Written
          </Button>
          <Button
            type="button"
            size="sm"
            variant={view === 'diagram' ? 'secondary' : 'ghost'}
            aria-pressed={view === 'diagram'}
            onClick={() => onViewChange('diagram')}
          >
            Diagram
          </Button>
        </div>
      ) : null}

      <ul className="divide-y divide-border border-y border-border">
        {owners.map(owner => {
          const isOpen = selectedId === owner.id
          const isNew = newlyVisibleIds.has(owner.id)
          const chainsCapped = owner.pathCount > owner.paths.length

          return (
            // The id is the anchor the sub-threshold flag links to (FR-023).
            <li key={owner.id} id={`owner-${owner.id}`} className="owner-row scroll-mt-6">
              <button
                type="button"
                onClick={() => onSelect(isOpen ? null : owner.id)}
                aria-expanded={isOpen}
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
                <div className="space-y-4 pb-5 pl-7">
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
