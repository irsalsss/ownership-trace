'use client';

import { useEffect } from 'react';
import { DatabaseErrorState } from '@/components/states/DatabaseErrorState';

/**
 * The route-segment error boundary.
 *
 * `error` is read, not merely typed. A boundary that accepts the prop and
 * ignores it throws away the only signal a production render failure ever
 * produces: in a production build Next replaces the message with an opaque
 * `digest` before it reaches the browser, so if this component does not log the
 * object, nothing does and the failure is invisible outside a local
 * reproduction.
 *
 * `console.error` inside an Effect rather than during render, because logging is
 * a side effect and a render that runs twice under Strict Mode should not
 * produce two log lines. The whole object goes in, not `error.message` — the
 * `digest` is what ties a line in the browser console to the real stack in the
 * function log.
 */
export default function ErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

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
