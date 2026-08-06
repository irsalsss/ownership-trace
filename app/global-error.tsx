'use client';

import { useEffect } from 'react';
import './globals.css';

/**
 * The last-resort boundary: it catches a failure in the root layout itself.
 *
 * Because the thing that failed *is* the root layout, this file replaces it
 * rather than rendering inside it, so it has to supply its own `<html>` and
 * `<body>`. Missing those is the classic way this file silently does nothing —
 * React has nowhere to mount and the reader gets the browser's own error page.
 *
 * **Nothing is imported from `components/`.** Every other screen in the app
 * reaches for `DatabaseErrorState`, and this one deliberately does not: a
 * boundary whose whole job is to survive a failure in the shell should not
 * depend on the shell's component tree, its providers or its fonts. The markup
 * below is plain, and the only import beyond React is the stylesheet — the
 * font stacks in `globals.css` all end in `ui-sans-serif`, so the page still
 * reads correctly with `next/font`'s variables absent.
 *
 * `reset()` re-renders the whole tree, which for a root-layout failure is a
 * closer analogue of a reload than a segment retry is.
 */
export default function GlobalError({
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
    <html lang="en" className="h-full antialiased">
      <body className="flex min-h-full flex-col bg-background text-foreground">
        <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center gap-6 px-5 py-16">
          <div className="space-y-2">
            <h1 className="text-2xl font-semibold tracking-tight">
              Ownership Trace could not start
            </h1>
            <p className="max-w-md text-muted-foreground">
              The application shell failed to render. This is not a problem with
              the company you were looking at, and reloading usually clears it.
            </p>
          </div>
          <div>
            <button
              type="button"
              onClick={reset}
              className="cursor-pointer rounded-md border border-border px-4 py-2 text-sm font-medium transition-colors hover:bg-muted"
            >
              Reload the application
            </button>
          </div>
        </main>
      </body>
    </html>
  );
}
