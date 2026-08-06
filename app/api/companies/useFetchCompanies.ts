'use client'

import { useQuery } from '@tanstack/react-query'
import { fetcher } from '@/lib/query'
import type { CompanySummary } from '@/lib/types'

/** Q7 — name search. Backs both the landing search box and the not-found suggestions. */
export function useFetchCompanies(query: string, enabled = true) {
  return useQuery({
    queryKey: ['companies', 'search', query],
    queryFn: () =>
      fetcher<CompanySummary[]>(`/api/companies?q=${encodeURIComponent(query)}`),
    enabled: enabled && query.length > 0,
  })
}
