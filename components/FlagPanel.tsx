import Link from 'next/link'
import { percent } from '@/lib/format'
import { TriangleAlert } from '@/lib/icons'
import { QUERY_LIMITS } from '@/lib/limits'
import type { Flag, FlagKind } from '@/lib/types'

/**
 * Each kind is capped by its own query, so truncation is tested per kind.
 *
 * The single `flags.length === 35` test this replaces was the sum of three
 * independent `LIMIT`s, and a sum only fires when all three max out at once:
 * twenty truncated sub-threshold flags with no loop and no dormant shareholder
 * came to twenty, matched nothing, and the cap went undisclosed — the exact
 * silence FR-009 forbids.
 */
const FLAG_CAPS: Record<FlagKind, number> = {
  'sub-threshold-aggregation': QUERY_LIMITS.SUB_THRESHOLD_FLAGS,
  'circular-ownership': QUERY_LIMITS.CIRCULAR_FLAGS,
  'dormant-shareholder': QUERY_LIMITS.DORMANT_FLAGS,
}

const FLAG_NOUNS: Record<FlagKind, string> = {
  'sub-threshold-aggregation': 'owners whose holdings add up',
  'circular-ownership': 'ownership loops',
  'dormant-shareholder': 'dormant shareholders',
}

/** The kinds that came back at their own cap, so the panel can name each one. */
function cappedKinds(flags: Flag[]): FlagKind[] {
  const counts = new Map<FlagKind, number>()
  for (const flag of flags) {
    counts.set(flag.kind, (counts.get(flag.kind) ?? 0) + 1)
  }
  return [...counts.entries()]
    .filter(([kind, count]) => count === FLAG_CAPS[kind])
    .map(([kind]) => kind)
}

/**
 * A stable key per flag. `key={index}` reorders with the threshold, because Q4's
 * rows come and go as it moves while Q5's and Q6's do not.
 */
function flagKey(flag: Flag): string {
  switch (flag.kind) {
    case 'sub-threshold-aggregation':
      return `${flag.kind}:${flag.personId}`
    case 'circular-ownership':
      return `${flag.kind}:${flag.cycleIds.join('>')}`
    case 'dormant-shareholder':
      return `${flag.kind}:${flag.companyId}`
  }
}

/**
 * The red flags on a company: one `.map()` and one `switch (flag.kind)`.
 *
 * **This is the only file in the app allowed to use `--flag` or `TriangleAlert`.**
 * Amber and the warning glyph carry one meaning between them, and the moment
 * either appears on a hover state or a neutral badge the panel stops meaning
 * anything (the amber rule, FR-024). `T072` greps for both.
 *
 * Every flag links to what it concerns, and always by **id** (FR-023): two
 * companies can share a display name, so a name is never a link target. For the
 * loop that means `cycleIds[i]` linked and `cycle[i]` rendered — the two lists
 * arrive from Q5 positionally aligned and are not re-zipped here.
 */
export function FlagPanel({ flags }: { flags: Flag[] }) {
  if (flags.length === 0) {
    return (
      <div className="rounded-md border border-dashed border-border px-5 py-6">
        <p className="font-medium">No flags found</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Nothing in this company&apos;s structure matched the three patterns
          checked: holdings that stay under the line individually but add up,
          ownership that loops back on itself, and dormant shell shareholders.
        </p>
      </div>
    )
  }

  const capped = cappedKinds(flags)

  return (
    <div className="space-y-3">
      <ul className="space-y-3">
        {flags.map(flag => (
          <li
            key={flagKey(flag)}
            className="rounded-md border border-[color:var(--flag)]/30 bg-[color:var(--flag-surface)] p-4"
          >
            <div className="flex gap-3">
              <TriangleAlert
                className="mt-0.5 size-4 shrink-0 text-[color:var(--flag)]"
                aria-hidden="true"
              />
              <div className="min-w-0 space-y-1">{renderFlag(flag)}</div>
            </div>
          </li>
        ))}
      </ul>

      {capped.length > 0 ? (
        <p className="text-xs text-muted-foreground">
          Showing{' '}
          {capped
            .map(kind => `the first ${FLAG_CAPS[kind]} ${FLAG_NOUNS[kind]}`)
            .join(', and ')}
          . There may be more.
        </p>
      ) : null}
    </div>
  )
}

function renderFlag(flag: Flag) {
  switch (flag.kind) {
    case 'sub-threshold-aggregation':
      return (
        <>
          <p className="font-medium">
            <Link href={`#owner-${flag.personId}`} className="underline underline-offset-4">
              {flag.name}
            </Link>{' '}
            holds {percent(flag.total)} in total, and no single chain reaches the
            line
          </p>
          <p className="text-sm">
            Their largest single chain is {percent(flag.largestSinglePath)}. Each
            holding on its own would sit below a disclosure threshold; together
            they do not.
          </p>
        </>
      )

    case 'circular-ownership':
      return (
        <>
          <p className="font-medium">Ownership loops back on itself</p>
          <p className="text-sm">
            {flag.cycle.map((name, i) => (
              <span key={`${flag.cycleIds[i]}-${i}`}>
                {i > 0 ? ' → ' : ''}
                <Link
                  href={`/company/${flag.cycleIds[i]}`}
                  className="underline underline-offset-4"
                >
                  {name}
                </Link>
              </span>
            ))}
          </p>
          <p className="text-sm text-muted-foreground">
            A structure that owns itself has no natural end point, so no person
            sits at the top of this chain.
          </p>
        </>
      )

    case 'dormant-shareholder':
      return (
        <>
          <p className="font-medium">
            A dormant company holds shares directly:{' '}
            <Link
              href={`/company/${flag.companyId}`}
              className="underline underline-offset-4"
            >
              {flag.name}
            </Link>
          </p>
          <p className="text-sm">
            Incorporated in {flag.jurisdiction} in {flag.incorporated}, and filed
            as dormant. A shareholder that does no business of its own is holding
            the stake for somebody.
          </p>
        </>
      )
  }
}
