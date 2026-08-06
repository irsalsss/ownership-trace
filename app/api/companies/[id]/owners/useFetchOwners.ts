'use client'

import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { fetcher } from '@/lib/query'
import type { BeneficialOwner } from '@/lib/types'

/**
 * Q1 — beneficial owners at a threshold.
 *
 * `placeholderData: keepPreviousData` is what stops the list flashing empty
 * mid-drag on the threshold slider: the previous threshold's rows stay on screen
 * while the new ones are in flight, so the panel changes rather than disappears.
 */
export function useFetchOwners(id: string, threshold: number, enabled = true) {
  return useQuery({
    queryKey: ['companies', id, 'owners', threshold],
    queryFn: () =>
      fetcher<BeneficialOwner[]>(
        `/api/companies/${id}/owners?threshold=${threshold}`
      ),
    enabled,
    placeholderData: keepPreviousData,
  })
}
