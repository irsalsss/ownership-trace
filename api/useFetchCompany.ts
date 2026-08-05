'use client'

import { useQuery } from '@tanstack/react-query'
import { fetcher } from '@/lib/query'
import type { Company } from '@/lib/types'

/** Q8 — the register facts for one company. A 404 here means the id does not exist. */
export function useFetchCompany(id: string) {
  return useQuery({
    queryKey: ['companies', id],
    queryFn: () => fetcher<Company>(`/api/companies/${id}`),
  })
}
