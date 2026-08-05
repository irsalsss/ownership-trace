'use client'

import { Checkbox } from '@/components/ui/checkbox'
import { BIDDERS } from '@/lib/bidders'

const MIN_SELECTED = 2
const MAX_SELECTED = 4

/**
 * Which companies to compare: two to four, the four bidders pre-selected.
 *
 * Dropping below two is refused with an explanation rather than an error — a
 * comparison of one company is not a failed request, it is a question that has
 * not been asked yet (Story 2 scenario 5).
 */
export function CompanyPicker({
  selected,
  onChange,
}: {
  selected: string[]
  onChange: (next: string[]) => void
}) {
  const toggle = (id: string) => {
    const next = selected.includes(id)
      ? selected.filter(existing => existing !== id)
      : [...selected, id]
    if (next.length > MAX_SELECTED) return
    onChange(next)
  }

  const belowMinimum = selected.length < MIN_SELECTED

  return (
    <fieldset className="rounded-md border border-border bg-card p-4">
      <legend className="px-1 text-sm font-medium">Companies to compare</legend>

      <ul className="mt-2 grid gap-2 sm:grid-cols-2">
        {BIDDERS.map(bidder => {
          const isSelected = selected.includes(bidder.id)
          const atCap = !isSelected && selected.length >= MAX_SELECTED
          return (
            <li key={bidder.id}>
              <label
                className={`flex cursor-pointer items-center gap-3 rounded-md border p-3 ${
                  isSelected ? 'border-primary/40 bg-accent' : 'border-border'
                } ${atCap ? 'opacity-50' : ''}`}
              >
                <Checkbox
                  checked={isSelected}
                  disabled={atCap}
                  onCheckedChange={() => toggle(bidder.id)}
                  aria-label={bidder.name}
                />
                <span className="min-w-0">
                  <span className="block truncate text-sm">{bidder.name}</span>
                  <span className="block font-mono text-xs text-muted-foreground">
                    {bidder.jurisdiction}
                  </span>
                </span>
              </label>
            </li>
          )
        })}
      </ul>

      <p className="mt-3 text-sm text-muted-foreground" role={belowMinimum ? 'status' : undefined}>
        {belowMinimum
          ? 'Pick at least two companies — a comparison needs something to compare against.'
          : `Comparing ${selected.length} of a possible ${MAX_SELECTED}.`}
      </p>
    </fieldset>
  )
}
