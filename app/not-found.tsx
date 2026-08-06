import Link from 'next/link';

/**
 * The 404 for a URL that matches no route at all.
 *
 * Distinct from `components/states/NotFoundState`, and the difference is worth
 * keeping straight: that component answers "this company id is not on the
 * register" and can therefore offer the nearest name matches, because it knows
 * what was asked for. This file answers "there is no such page", where there is
 * no id to search on and nothing useful to guess. So it does the one honest
 * thing available and points back at the two entry points the app has.
 *
 * A server component with no data fetch: it renders inside the root layout,
 * which already supplies the header, the footer and the query provider.
 */
export default function NotFound() {
  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 px-5 py-16">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">Page not found</h1>
        <p className="max-w-md text-muted-foreground">
          That address does not match anything in this application. It may have
          been mistyped, or it may be a link to a screen that never existed.
        </p>
      </div>

      <div className="flex flex-wrap gap-3 text-sm">
        <Link
          href="/"
          className="rounded-md border border-border px-4 py-2 font-medium transition-colors hover:bg-muted"
        >
          Search for a company
        </Link>
        <Link
          href="/compare"
          className="rounded-md border border-border px-4 py-2 font-medium transition-colors hover:bg-muted"
        >
          Compare bidders
        </Link>
      </div>
    </div>
  );
}
