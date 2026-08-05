import { OwnerListLoading } from '@/components/states/LoadingState'
import { Skeleton } from '@/components/ui/skeleton'

/**
 * Route-level loading, shaped like the answer rather than like a spinner
 * (FR-029). It resolves before either client fetch settles, which is why each
 * panel still carries its own loading state.
 */
export default function CompanyLoading() {
  return (
    <div className="mx-auto w-full max-w-5xl space-y-10 px-5 py-10">
      <div className="space-y-2">
        <Skeleton className="h-8 w-80" />
        <Skeleton className="h-4 w-40" />
      </div>
      <div className="space-y-4">
        <Skeleton className="h-6 w-64" />
        <OwnerListLoading />
      </div>
    </div>
  )
}
