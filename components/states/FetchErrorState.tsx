'use client';

import { DatabaseErrorState } from '@/components/states/DatabaseErrorState';
import { describeFetchError } from '@/lib/query';

export function FetchErrorState({
  error,
  onRetry,
  compact = false,
}: {
  error: unknown;
  onRetry?: () => void;
  compact?: boolean;
}) {
  const { title, message, canRetry } = describeFetchError(error);

  return (
    <DatabaseErrorState
      title={title}
      message={message}
      onRetry={canRetry ? onRetry : undefined}
      compact={compact}
    />
  );
}
