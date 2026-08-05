'use client'

import { useDeferredValue, useMemo, useState } from 'react'
import Link from 'next/link'
import { useFetchComparison } from '@/api/useFetchComparison'
import { CompanyPicker } from '@/components/CompanyPicker'
import { OwnershipDiagram } from '@/components/OwnershipDiagram'
import type { OwnerView } from '@/components/OwnerList'
import { Button } from '@/components/ui/button'
import { toCompareDiagramModel } from '@/lib/graph'
import { ThresholdSlider } from '@/components/ThresholdSlider'
import { EmptyState } from '@/components/states/EmptyState'
import { FetchErrorState } from '@/components/states/FetchErrorState'
import { OwnerListLoading } from '@/components/states/LoadingState'
import { BIDDERS } from '@/lib/bidders'
import { percent } from '@/lib/format'
import { GitCompare } from '@/lib/icons'
import { QUERY_LIMITS } from '@/lib/limits'
import { DEFAULT_THRESHOLD } from '@/lib/threshold'

const SHARED_OWNER_CAP = QUERY_LIMITS.SHARED_OWNERS

/**
 * Compare the bidders for shared control.
 *
 * The page opens already answering something: the four bidders are pre-selected
 * from `lib/bidders.ts`, so a reader who configures nothing still sees the
 * finding. `sharedOwners: []` is rendered as a definite result — "nothing in
 * common" is an answer, not an error and not a blank screen (FR-019).
 */
export default function ComparePage() {
  const [selected, setSelected] = useState<string[]>(BIDDERS.map(bidder => bidder.id))
  const [threshold, setThreshold] = useState(DEFAULT_THRESHOLD)

  // Same rule as the company page: the form and the selection are UI state, the
  // result belongs to the query cache, and switching between the two forms
  // issues no request.
  const [view, setView] = useState<OwnerView>('written')
  const [selectedOwnerId, setSelectedOwnerId] = useState<string | null>(null)

  // Same reason as the company page: the slider fires per 1% step, and each
  // distinct value is a Q2 plus one Q3 per shared controller. The control stays
  // live; the request settles on the values the reader paused at.
  const fetchedThreshold = useDeferredValue(threshold)

  const canCompare = selected.length >= 2

  /*
    Sorting the ids so the cache key and the request body can never disagree is
    the hook's job, not this page's — see `api/useFetchComparison.ts`. This list
    is sorted here only because the diagram below filters against it, where the
    order is irrelevant either way.
  */
  const companyIds = useMemo(() => [...selected].sort(), [selected])

  const { data, error, isLoading, refetch } = useFetchComparison(
    companyIds,
    fetchedThreshold,
    canCompare
  )

  /*
    Built once per result, not once per render. Inline in the JSX this was a new
    object every time, which defeated the `useMemo` around dagre inside
    `OwnershipDiagram` and re-ran the whole layout on every node click.
  */
  const diagramModel = useMemo(
    () =>
      data
        ? toCompareDiagramModel(
            data.sharedOwners,
            BIDDERS.filter(bidder => companyIds.includes(bidder.id))
          )
        : null,
    [data, companyIds]
  )

  return (
    <div className="mx-auto w-full max-w-5xl space-y-8 px-5 py-10">
      <header className="space-y-2">
        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
          <GitCompare className="size-5 text-muted-foreground" aria-hidden="true" />
          Shared control across the bidders
        </h1>
        <p className="max-w-2xl text-muted-foreground">
          Two companies bidding for the same contract can look unrelated on the
          register and still answer to the same person several layers up. This
          finds the people who control more than one of them, and names where
          their chains meet.
        </p>
      </header>

      <CompanyPicker selected={selected} onChange={setSelected} />

      <ThresholdSlider value={threshold} onChange={setThreshold} />

      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-medium">Result</h2>
          <div className="flex items-center gap-1" role="group" aria-label="How to show the result">
            <Button
              type="button"
              size="sm"
              variant={view === 'written' ? 'secondary' : 'ghost'}
              aria-pressed={view === 'written'}
              onClick={() => setView('written')}
            >
              Written
            </Button>
            <Button
              type="button"
              size="sm"
              variant={view === 'diagram' ? 'secondary' : 'ghost'}
              aria-pressed={view === 'diagram'}
              onClick={() => setView('diagram')}
            >
              Diagram
            </Button>
          </div>
        </div>

        {!canCompare ? (
          <EmptyState
            title="Select at least two companies"
            detail="A comparison needs something to compare against."
          />
        ) : error ? (
          <FetchErrorState error={error} onRetry={() => void refetch()} />
        ) : isLoading && !data ? (
          <OwnerListLoading rows={2} />
        ) : data && data.sharedOwners.length === 0 ? (
          <EmptyState
            title="No shared control found"
            detail={`No person reaches ${percent(fetchedThreshold, 0)} of more than one of the selected companies. That is a finding, not an absence of data — lower the threshold to test it further.`}
          />
        ) : data ? (
          <>
            {/*
              Every selected company sits at the base, a shared controller is drawn
              once with a route to each company it controls, the meeting point Q3
              already returned is marked, and a bidder sharing nothing is drawn as
              a disconnected structure rather than dropped (US6 scenario 6).
            */}
            {view === 'diagram' && diagramModel ? (
              <OwnershipDiagram
                model={diagramModel}
                selectedId={selectedOwnerId}
                onSelect={setSelectedOwnerId}
                emptyLabel="No shared control to draw at this threshold."
              />
            ) : null}

            <ul className="space-y-4">
              {data.sharedOwners.map(owner => (
                <li key={owner.id} className="rounded-md border border-border bg-card p-5">
                  <p className="font-medium">{owner.name}</p>

                  <ul className="mt-3 divide-y divide-border border-y border-border">
                    {owner.holdings.map(holding => (
                      <li
                        key={holding.companyId}
                        className="flex items-center justify-between gap-4 py-2"
                      >
                        <Link
                          href={`/company/${holding.companyId}`}
                          className="min-w-0 truncate underline-offset-4 hover:underline"
                        >
                          {holding.companyName}
                        </Link>
                        <span className="font-mono tabular-nums">
                          {percent(holding.effective)}
                        </span>
                      </li>
                    ))}
                  </ul>

                  <p className="mt-3 text-sm text-muted-foreground">
                    {owner.meetingPoint ? (
                      <>
                        The chains meet at{' '}
                        <Link
                          href={`/company/${owner.meetingPoint.id}`}
                          className="text-foreground underline underline-offset-4"
                        >
                          {owner.meetingPoint.name}
                        </Link>
                        , which sits on the route to {owner.meetingPoint.reach} of
                        the selected companies.
                      </>
                    ) : (
                      'These holdings run through separate structures — no single intermediate sits on the route to more than one of them.'
                    )}
                  </p>
                </li>
              ))}
            </ul>

            {/* FR-009 again: the cap is disclosed rather than silent. */}
            {data.sharedOwners.length === SHARED_OWNER_CAP ? (
              <p className="text-xs text-muted-foreground">
                Showing the first {SHARED_OWNER_CAP} shared controllers.
              </p>
            ) : null}
          </>
        ) : null}
      </section>
    </div>
  )
}
