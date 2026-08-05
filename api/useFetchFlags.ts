'use client'

import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { fetcher } from '@/lib/query'
import type { Flag } from '@/lib/types'

/**
 * Q4 + Q5 + Q6 — the red flags for one company at a threshold.
 *
 * Keyed on the same threshold as the owner list (FR-013). A flags panel holding a
 * hardcoded default while the slider sits at 10% would contradict the list on the
 * same page.
 */
export function useFetchFlags(id: string, threshold: number, enabled = true) {
  return useQuery({
    queryKey: ['companies', id, 'flags', threshold],
    queryFn: () =>
      fetcher<Flag[]>(`/api/companies/${id}/flags?threshold=${threshold}`),
    enabled,
    placeholderData: keepPreviousData,
  })
}
