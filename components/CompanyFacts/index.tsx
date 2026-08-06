import { useId } from 'react'
import { percent } from '@/lib/format'
import { Building2, Landmark, User } from '@/lib/icons'
import type { Company } from '@/lib/types'

/**
 * The plain filing details, at the bottom of the page (FR-025, FR-026).
 *
 * These are the facts a register would actually hand you: where the company is
 * registered, when it was incorporated, whether it is still active, who sits on
 * the board and who holds shares *directly*. They sit last because they are the
 * least interesting answer on the page — and they must still be present, because
 * the directors are where control-without-ownership becomes visible.
 *
 * The jurisdiction reads "KY — Cayman Islands (offshore)" rather than a bare
 * code, which is why Q8 traverses `REGISTERED_IN` (R17).
 */
export function CompanyFacts({ company }: { company: Company }) {
  const shareholdersLabelId = useId()

  return (
    <div className="grid gap-8 md:grid-cols-2">
      <dl className="space-y-3 text-sm">
        <div className="flex gap-3">
          <dt className="w-32 shrink-0 text-muted-foreground">Jurisdiction</dt>
          <dd className="flex items-center gap-2">
            <Landmark className="size-4 text-muted-foreground" aria-hidden="true" />
            <span>
              <span className="font-mono">{company.jurisdiction}</span>
              {company.jurisdictionName ? ` — ${company.jurisdictionName}` : ''}
              {company.isOffshore ? ' (offshore)' : ''}
            </span>
          </dd>
        </div>
        <div className="flex gap-3">
          <dt className="w-32 shrink-0 text-muted-foreground">Incorporated</dt>
          <dd className="font-mono tabular-nums">{company.incorporated}</dd>
        </div>
        <div className="flex gap-3">
          <dt className="w-32 shrink-0 text-muted-foreground">Status</dt>
          <dd className="capitalize">{company.status}</dd>
        </div>
        <div className="flex gap-3">
          <dt className="w-32 shrink-0 text-muted-foreground">Directors</dt>
          <dd>
            {company.directors.length === 0 ? (
              <span className="text-muted-foreground">
                None on file — this company has no board.
              </span>
            ) : (
              <ul className="space-y-1">
                {company.directors.map((director, index) => (
                  <li key={`${director.name}-${index}`} className="flex items-center gap-2">
                    <User className="size-4 text-muted-foreground" aria-hidden="true" />
                    <span>{director.name}</span>
                    <span className="text-muted-foreground">{director.role}</span>
                  </li>
                ))}
              </ul>
            )}
          </dd>
        </div>
      </dl>

      <div className="space-y-2">
        <h3 id={shareholdersLabelId} className="text-sm text-muted-foreground">
          Direct shareholders
        </h3>
        {company.shareholders.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No shareholding is recorded against this company.
          </p>
        ) : (
          // Named after its heading, so the two lists on this screen are
          // distinguishable to a screen reader reading the list landmarks
          // rather than the prose around them.
          <ul
            aria-labelledby={shareholdersLabelId}
            className="divide-y divide-border border-y border-border text-sm"
          >
            {company.shareholders.map((shareholder, index) => (
              <li
                key={`${shareholder.name}-${index}`}
                className="flex items-center justify-between gap-4 py-2"
              >
                <span className="flex min-w-0 items-center gap-2">
                  {/* role="img" — a lucide <svg> with only an aria-label is not
                      reliably announced, and the glyph is what says whether this
                      shareholder is a human being. */}
                  {shareholder.kind === 'Person' ? (
                    <User
                      className="size-4 shrink-0 text-muted-foreground"
                      role="img"
                      aria-label="Person"
                    />
                  ) : (
                    <Building2
                      className="size-4 shrink-0 text-muted-foreground"
                      role="img"
                      aria-label="Company"
                    />
                  )}
                  <span className="truncate">{shareholder.name}</span>
                </span>
                <span className="font-mono tabular-nums">
                  {percent(shareholder.percent)}
                </span>
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs text-muted-foreground">
          Direct holdings only. The owners panel above traces these through every
          layer above them.
        </p>
      </div>
    </div>
  )
}
