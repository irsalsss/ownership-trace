'use client'

import { useMemo } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { postFetcher } from '@/lib/query'
import type { ComparisonResult } from '@/lib/types'

/**
 * Q2 + Q3 — shared control across several companies.
 *
 * The ids are sorted here, once, and the sorted list feeds both the cache key and
 * the request body. Deriving them separately meant two selections in different
 * orders shared a cache entry while posting different payloads — harmless while
 * the answer is order-independent, and exactly the kind of thing that stops being
 * harmless quietly. Sorting inside the hook makes that impossible to get wrong at
 * a call site.
 */
export function useFetchComparison(
  companyIds: string[],
  threshold: number,
  enabled = true
) {
  const sortedIds = useMemo(() => [...companyIds].sort(), [companyIds])

  return useQuery({
    queryKey: ['compare', sortedIds.join(','), threshold],
    queryFn: () =>
      postFetcher<ComparisonResult>('/api/compare', {
        companyIds: sortedIds,
        threshold,
      }),
    enabled,
    placeholderData: keepPreviousData,
  })
}
