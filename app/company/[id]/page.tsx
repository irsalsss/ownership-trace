'use client'

import { use, useDeferredValue, useMemo, useState } from 'react'
import { useFetchCompany } from '@/app/api/companies/[id]/useFetchCompany'
import { useFetchFlags } from '@/app/api/companies/[id]/flags/useFetchFlags'
import { useFetchOwners } from '@/app/api/companies/[id]/owners/useFetchOwners'
import { CompanyFacts } from '@/components/CompanyFacts'
import { FlagPanel } from '@/components/FlagPanel'
import { OwnerList } from '@/components/OwnerList'
import { OwnershipDiagram, SelectedOwnerChains } from '@/components/OwnershipDiagram'
import { toDiagramModel } from '@/lib/graph'
import { ThresholdSlider } from '@/components/ThresholdSlider'
import { EmptyState } from '@/components/states/EmptyState'
import { FetchErrorState } from '@/components/states/FetchErrorState'
import {
  FactsLoading,
  FlagPanelLoading,
  OwnerListLoading,
} from '@/components/states/LoadingState'
import { NotFoundState } from '@/components/states/NotFoundState'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { percent } from '@/lib/format'
import { FetchError } from '@/lib/query'
import { DEFAULT_THRESHOLD } from '@/lib/threshold'

/**
 * Company detail.
 *
 * Panel order is FR-026 and is not cosmetic: owners first, because that is the
 * question the product exists to answer; the threshold control immediately below
 * them, so it reads as governing that list rather than the page; the chain
 * breakdowns inside the owner rows; then the flags; then the plain register
 * facts last.
 *
 * **One `useState` holds the threshold**, and both the owners fetch and the flags
 * fetch key on it. FR-013 governs both panels, and a flags panel reading a
 * hardcoded 0.25 while the slider sits at 10% would contradict the owner list on
 * the same page.
 *
 * Each panel owns its own four states. `app/error.tsx` catches render-time
 * throws, not failed fetches, and `loading.tsx` resolves before either client
 * fetch settles — so neither covers what happens here.
 */
export default function CompanyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const [threshold, setThreshold] = useState(DEFAULT_THRESHOLD)

  /*
    The slider fires on every 1% step of a drag, and each distinct value is two
    requests — Q1 is a *1..6 traversal and Q4/Q5/Q6 ride along with it. Keying
    the fetches on the live value put a 5%→50% drag at roughly ninety round trips
    against a 0.5 vCPU instance.

    `useDeferredValue` is the fix rather than a debounce timer: React drops the
    intermediate renders it never had time to commit, so the keys settle on the
    values the reader actually paused at instead of on every value the pointer
    crossed. The slider itself still reads `threshold`, so the control stays
    live under the thumb while the panels catch up behind it.
  */
  const fetchedThreshold = useDeferredValue(threshold)

  /*
    The written list and the diagram read these two. Selection is shared, so
    marking a person in one marks the same person in the other (FR-046), and the
    disclosure is pure UI state that never reaches the query cache (FR-040).

    It is a boolean and not a `'written' | 'diagram'` pair on purpose: the
    written list never goes away — it is the complete record (SC-018) and the
    diagram is appended beneath it. A two-valued "view" implied an exclusivity
    the page has never had, and the button that set it said as much out loud
    through `aria-pressed`. See the `OwnerList` docblock.
  */
  const [isDiagramShown, setIsDiagramShown] = useState(false)
  const [selectedOwnerId, setSelectedOwnerId] = useState<string | null>(null)

  const detail = useFetchCompany(id)

  /*
    A 404 on the detail means the company does not exist, so the other three
    endpoints have nothing to answer about. They are disabled rather than the
    page merely returning early below — hooks run before that return, and three
    traversals per mistyped id is work the database should never see.
  */
  const isMissing = detail.error instanceof FetchError && detail.error.status === 404

  const owners = useFetchOwners(id, fetchedThreshold, !isMissing)

  // The "new at this threshold" set is a difference between two fetched results,
  // never a copy of a previous one held in React state (R4). No badge can appear
  // at or above the baseline, because nothing has been revealed yet.
  const baseline = useFetchOwners(
    id,
    DEFAULT_THRESHOLD,
    !isMissing && fetchedThreshold < DEFAULT_THRESHOLD
  )

  const flags = useFetchFlags(id, fetchedThreshold, !isMissing)

  const newlyVisibleIds = useMemo(() => {
    if (fetchedThreshold >= DEFAULT_THRESHOLD || !owners.data || !baseline.data) {
      return new Set<string>()
    }
    const atBaseline = new Set(baseline.data.map(owner => owner.id))
    return new Set(
      owners.data.filter(owner => !atBaseline.has(owner.id)).map(owner => owner.id)
    )
  }, [fetchedThreshold, owners.data, baseline.data])

  /*
    The diagram model is built once per result, not once per render. Built inline
    in the JSX it was a new object every time, which defeated the `useMemo` around
    dagre inside `OwnershipDiagram` — a full re-layout ran on every selection
    click and every revalidation.
  */
  const diagramModel = useMemo(
    () =>
      owners.data && detail.data
        ? toDiagramModel(owners.data, { id: detail.data.id, name: detail.data.name })
        : null,
    [owners.data, detail.data]
  )

  if (isMissing) {
    return (
      <div className="mx-auto w-full max-w-5xl px-5 py-12">
        <NotFoundState id={id} />
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-5xl space-y-10 px-5 py-10">
      <header className="space-y-2">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">
            {/* "Loading" is only true while it is loading. A failed detail fetch
                left this reading "Loading company…" for as long as the page was
                open, while the panel below it said the database was unreachable. */}
            {detail.data?.name ??
              (detail.error ? 'Company details unavailable' : 'Loading company…')}
          </h1>
          {detail.data?.isBidder ? <Badge variant="secondary">Bidder</Badge> : null}
          {detail.data?.status === 'dormant' ? <Badge variant="outline">Dormant</Badge> : null}
        </div>
        <p className="font-mono text-sm text-muted-foreground">{id}</p>
      </header>

      {/* 1. Beneficial owners — above every other panel (FR-026). */}
      <section className="space-y-4">
        <h2 className="text-lg font-medium">Who ultimately controls this company</h2>

        {owners.error ? (
          <FetchErrorState error={owners.error} onRetry={() => void owners.refetch()} />
        ) : !owners.data ? (
          <OwnerListLoading />
        ) : owners.data.length === 0 ? (
          <EmptyState
            title={`Nobody reaches ${percent(fetchedThreshold, 0)} of this company`}
            detail="Ownership may be spread across many small holdings, or the chains may run deeper than six steps. Lower the threshold to see what is there."
            action={
              <Button variant="outline" size="sm" onClick={() => setThreshold(0.05)}>
                Show owners from 5%
              </Button>
            }
          />
        ) : (
          <>
            <OwnerList
              owners={owners.data}
              /* The caption counts the rows below it, so it reads the threshold
                 those rows were fetched at, not the one under the thumb. */
              threshold={fetchedThreshold}
              newlyVisibleIds={newlyVisibleIds}
              selectedId={selectedOwnerId}
              onSelect={setSelectedOwnerId}
              isDiagramShown={isDiagramShown}
              onToggleDiagram={setIsDiagramShown}
            />

            {/*
              The diagram is supplementary to the panel above it and built from
              the same fetched result — revealing it issues no request and
              preserves the active threshold (SC-016). It starts hidden
              (FR-038), and the written list stays on screen when it is shown,
              because that list is the complete record (SC-018).
            */}
            {isDiagramShown && diagramModel ? (
              <div className="space-y-4">
                <OwnershipDiagram
                  model={diagramModel}
                  selectedId={selectedOwnerId}
                  onSelect={setSelectedOwnerId}
                  highlightIds={newlyVisibleIds}
                  emptyLabel={`Nobody reaches ${percent(fetchedThreshold, 0)} of this company, so there is nothing to draw. Lower the threshold.`}
                />

                {/* US6 scenario 5 — selecting surfaces that person's arithmetic. */}
                <SelectedOwnerChains owners={owners.data} selectedId={selectedOwnerId} />
              </div>
            ) : null}
          </>
        )}
      </section>

      {/* 2. The control that governs the list above it. */}
      <section>
        <h2 className="sr-only">Disclosure threshold</h2>
        <ThresholdSlider value={threshold} onChange={setThreshold} />
      </section>

      {/* 3. Flags — its own request, so its own four states. */}
      <section className="space-y-4">
        <h2 className="text-lg font-medium">Red flags</h2>
        {flags.error ? (
          <FetchErrorState compact error={flags.error} onRetry={() => void flags.refetch()} />
        ) : !flags.data ? (
          <FlagPanelLoading />
        ) : (
          <FlagPanel flags={flags.data} />
        )}
      </section>

      {/* 4. The plain filing details, last. */}
      <section className="space-y-4">
        <h2 className="text-lg font-medium">Register facts</h2>
        {detail.error ? (
          <FetchErrorState compact error={detail.error} onRetry={() => void detail.refetch()} />
        ) : !detail.data ? (
          <FactsLoading />
        ) : (
          <CompanyFacts company={detail.data} />
        )}
      </section>
    </div>
  )
}
