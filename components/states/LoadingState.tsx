import { Skeleton } from '@/components/ui/skeleton';

export function OwnerListLoading({ rows = 3 }: { rows?: number }) {
  return (
    <ul
      className="divide-y divide-border"
      aria-busy="true"
      aria-label="Loading owners"
    >
      {Array.from({ length: rows }, (_, i) => (
        <li key={i} className="flex items-center justify-between gap-4 py-4">
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-48" />
            <Skeleton className="h-3 w-32" />
          </div>
          <Skeleton className="h-6 w-16" />
        </li>
      ))}
    </ul>
  );
}

export function SearchResultsLoading() {
  return (
    <ul
      className="divide-y divide-border"
      aria-busy="true"
      aria-label="Searching"
    >
      {Array.from({ length: 4 }, (_, i) => (
        <li key={i} className="flex items-center justify-between gap-4 py-3">
          <Skeleton className="h-4 w-56" />
          <Skeleton className="h-4 w-10" />
        </li>
      ))}
    </ul>
  );
}

export function FlagPanelLoading() {
  return (
    <ul className="space-y-3" aria-busy="true" aria-label="Loading flags">
      {Array.from({ length: 2 }, (_, i) => (
        <li key={i} className="space-y-2 rounded-md border border-border p-4">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-3 w-full max-w-md" />
        </li>
      ))}
    </ul>
  );
}

export function FactsLoading() {
  return (
    <div
      className="space-y-3"
      aria-busy="true"
      aria-label="Loading company facts"
    >
      <Skeleton className="h-4 w-64" />
      <Skeleton className="h-4 w-52" />
      <Skeleton className="h-4 w-40" />
    </div>
  );
}
