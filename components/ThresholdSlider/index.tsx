'use client'

import { useId } from 'react'
import { Slider } from '@/components/ui/slider'
import { percent } from '@/lib/format'
import { MAX_THRESHOLD, MIN_THRESHOLD } from '@/lib/threshold'

/**
 * The disclosure threshold, 5% to 50%, default 25%.
 *
 * The value lives in one `useState` on the page — never in a URL search param and
 * never in the query cache (R8). It is UI state that *keys* a fetch; TanStack
 * Query holds what came back at that key, not the key itself. Putting the
 * threshold in the cache would mean the owner list and the flags panel could
 * disagree about what the current threshold is.
 *
 * The API accepts the full [0, 1] range. This 5–50% band is a client constraint:
 * below 5% every filler holding in the graph appears, and above 50% the question
 * stops being about disclosure. The band and the default both come from
 * `lib/threshold.ts`, which `lib/request.ts` reads as well — the control the
 * reader moves and the endpoint that answers it cannot disagree about 25%.
 *
 * **The caption is deliberately not a `<label htmlFor>`.** Radix renders
 * `Slider.Root` as a `<span>`, which is not a labelable element, and the node
 * carrying `role="slider"` is the thumb inside it. So the caption is an id'd
 * element and the association is made with `aria-labelledby`, which
 * `components/ui/slider.tsx` forwards down to the thumb along with
 * `aria-valuetext`. Left on the root, neither ever reaches the control.
 */
export function ThresholdSlider({
  value,
  onChange,
}: {
  value: number
  onChange: (next: number) => void
}) {
  const labelId = useId()

  return (
    <div className="rounded-md border border-border bg-card p-4">
      <div className="flex items-baseline justify-between gap-4">
        <span id={labelId} className="text-sm font-medium">
          Disclosure threshold
        </span>
        <span className="font-mono tabular-nums">{percent(value, 0)}</span>
      </div>

      <Slider
        className="mt-4"
        min={MIN_THRESHOLD}
        max={MAX_THRESHOLD}
        step={0.01}
        value={[value]}
        onValueChange={([next]) => onChange(next)}
        aria-labelledby={labelId}
        aria-valuetext={percent(value, 0)}
      />

      <p className="mt-3 text-sm text-muted-foreground">
        Owners are listed when their stake across <em>all</em> chains reaches this
        figure. Lower it to see holdings that stay under a disclosure line
        individually but add up.
      </p>
    </div>
  )
}
