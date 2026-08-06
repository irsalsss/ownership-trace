import Link from 'next/link'
import { BIDDERS } from '@/lib/bidders'

/**
 * The four bidders as one-click entry points (FR-002).
 *
 * Each carries its editorial hook, because "Cascadia Infrastructure LLC" tells a
 * first-time reader nothing and "one person controls 39.9% of it through two
 * separate chains" tells them why to click. The set comes from `lib/bidders.ts`,
 * which the seed also reads — no endpoint lists them, because they are fixed by
 * the scenario and the copy could never have come from the graph.
 */
export function ExampleChips() {
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {BIDDERS.map(bidder => (
        <li key={bidder.id}>
          <Link
            href={`/company/${bidder.id}`}
            className="block h-full rounded-md border border-border bg-card p-4 transition-colors hover:border-primary/40 hover:bg-accent focus-visible:border-primary focus-visible:outline-none"
          >
            <span className="flex items-baseline justify-between gap-3">
              <span className="font-medium">{bidder.name}</span>
              <span className="font-mono text-xs text-muted-foreground">
                {bidder.jurisdiction}
              </span>
            </span>
            <span className="mt-1 block text-sm text-muted-foreground">
              {bidder.hook}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}
