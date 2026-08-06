'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useFetchCompanies } from '@/api/useFetchCompanies';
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

export function SearchInput() {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const debounced = useDebounce(query.trim(), DEBOUNCE_MS);

  const shouldSearch = debounced.length >= MIN_QUERY;
  const { data, error, isLoading, refetch } = useFetchCompanies(
    debounced,
    shouldSearch,
  );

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
                <button
                  type="button"
                  onClick={() => router.push(`/company/${company.id}`)}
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
                </button>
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
