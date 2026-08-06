'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useFetchCompanies } from '@/app/api/companies/useFetchCompanies';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/states/EmptyState';
import { FetchErrorState } from '@/components/states/FetchErrorState';
import { SearchResultsLoading } from '@/components/states/LoadingState';
import { Search, X } from '@/lib/icons';
import { QUERY_LIMITS } from '@/lib/limits';
import { useDebounce } from '@/hooks/useDebounce';

const MIN_QUERY = 2;
const DEBOUNCE_MS = 250;
const SEARCH_CAP = QUERY_LIMITS.SEARCH;

/**
 * The landing search box (FR-001, Q7).
 *
 * **Every result is a link, not a button.** A row that navigates on `onClick`
 * has no href, so cmd-click, middle-click, "open in new tab", the status-bar
 * URL preview and Next's viewport prefetch all silently do nothing — and the
 * rest of the app (`ExampleChips`, `NotFoundState`, `FlagPanel`, the compare
 * page) already navigates with `next/link`. Navigation that reads as
 * navigation everywhere else must read that way here too.
 */
export function SearchInput() {
  const [query, setQuery] = useState('');
  const debounced = useDebounce(query.trim(), DEBOUNCE_MS);

  const shouldSearch = debounced.length >= MIN_QUERY;
  const { data, error, isLoading, refetch } = useFetchCompanies(
    debounced,
    shouldSearch,
  );

  /*
    What the live region below says. The visible list answers the question for
    anyone who can see it; a screen-reader user gets nothing at all from a list
    that quietly swaps itself out underneath the caret, so the same four
    outcomes — searching, a count, a miss, a failed request — are stated in
    words. The branch order matches the JSX exactly, or the two could disagree.

    The wording deliberately differs from the visible copy. Identical sentences
    would be read twice in a row by a screen reader walking the page, which
    sounds like a bug rather than a confirmation.
  */
  const status = !shouldSearch
    ? ''
    : error
      ? 'The search could not run. The database did not answer.'
      : isLoading && !data
        ? `Searching for “${debounced}”…`
        : !data
          ? ''
          : data.length === 0
            ? `Nothing matched “${debounced}”.`
            : `${data.length} ${data.length === 1 ? 'company' : 'companies'} matched “${debounced}”${
                data.length === SEARCH_CAP ? ', the most this list shows' : ''
              }.`;

  return (
    <div className="space-y-4">
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search a company by name — two characters is enough"
          aria-label="Search companies by name"
          className="h-12 pl-10 pr-10 text-base"
        />
        {query ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Clear search"
            onClick={() => setQuery('')}
            className="absolute right-1 top-1/2 size-8 -translate-y-1/2"
          >
            <X className="size-4" aria-hidden="true" />
          </Button>
        ) : null}
      </div>

      {/*
        `sr-only` rather than a second visible line: the list underneath already
        tells a sighted reader everything this says. It stays mounted across
        every branch below so the region exists before its text changes — a
        live region inserted at the same moment as its content is not reliably
        announced.
      */}
      <p role="status" className="sr-only">
        {status}
      </p>

      {!shouldSearch ? null : error ? (
        <FetchErrorState compact error={error} onRetry={() => void refetch()} />
      ) : isLoading && !data ? (
        <SearchResultsLoading />
      ) : data && data.length === 0 ? (
        <EmptyState
          title={`No company matches “${debounced}”`}
          detail="Try a shorter fragment, or start from one of the four bidders below."
        />
      ) : data ? (
        <div className="rounded-md border border-border">
          <ul className="divide-y divide-border">
            {data.map((company) => (
              <li key={company.id}>
                <Link
                  href={`/company/${company.id}`}
                  className="flex w-full items-center justify-between gap-4 px-4 py-3 text-left hover:bg-muted focus-visible:bg-muted focus-visible:outline-none"
                >
                  <span className="flex items-center gap-2">
                    <span>{company.name}</span>
                    {company.isBidder ? (
                      <Badge variant="secondary">Bidder</Badge>
                    ) : null}
                  </span>
                  <span className="font-mono text-sm text-muted-foreground">
                    {company.jurisdiction}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          {/* FR-009: a truncated list is never presented as a complete one. */}
          {data.length === SEARCH_CAP ? (
            <p className="border-t border-border px-4 py-2 text-xs text-muted-foreground">
              Showing the first {SEARCH_CAP} matches. Narrow the fragment to see
              others.
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
