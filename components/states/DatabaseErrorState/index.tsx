'use client';

import { Button } from '@/components/ui/button';
import { RefreshCw } from '@/lib/icons';

export function DatabaseErrorState({
  onRetry,
  title = 'Could not reach the database',
  message = 'The ownership database is unreachable. It pauses when idle, so this usually clears on a second try.',
  compact = false,
}: {
  onRetry?: () => void;
  title?: string;
  message?: string;
  compact?: boolean;
}) {
  return (
    <div
      role="alert"
      className={
        compact
          ? 'rounded-md border border-border bg-muted/40 p-4'
          : 'rounded-md border border-border bg-muted/40 p-6'
      }
    >
      <p className="font-medium">{title}</p>
      <p className="mt-1 max-w-md text-sm text-muted-foreground">{message}</p>
      {onRetry ? (
        <Button variant="outline" size="sm" className="mt-4" onClick={onRetry}>
          <RefreshCw className="size-4" aria-hidden="true" />
          Try again
        </Button>
      ) : null}
    </div>
  );
}
