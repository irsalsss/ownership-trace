'use client';

import { DatabaseErrorState } from '@/components/states/DatabaseErrorState';

export default function ErrorBoundary({
  reset,
}: {
  error: Error;
  reset: () => void;
}) {
  return (
    <div className="mx-auto w-full max-w-5xl px-5 py-16">
      <DatabaseErrorState
        onRetry={reset}
        title="Something went wrong on this page"
        message="The page failed while rendering. Reloading usually clears it."
      />
    </div>
  );
}
