/**
 * The one shadcn primitive this repo tests, because it is the one this repo
 * changed. Upstream leaves the accessible name on `Slider.Root`, which Radix
 * renders as a plain `<span>` — the element carrying `role="slider"` is the
 * Thumb, so a name left on the Root never reaches the control and a screen
 * reader announces an unnamed slider. The other primitives are vendored
 * unmodified and are upstream's to prove.
 */

import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Slider } from '@/components/ui/slider'

describe('Slider', () => {
  it('forwards aria-label to the thumb, where the role lives', () => {
    render(<Slider value={[25]} aria-label="Disclosure threshold" />)
    expect(screen.getByRole('slider', { name: 'Disclosure threshold' })).toBeInTheDocument()
  })

  it('forwards aria-labelledby, which is what a non-labelable root needs', () => {
    render(
      <>
        <span id="caption">Disclosure threshold</span>
        <Slider value={[25]} aria-labelledby="caption" />
      </>,
    )
    expect(screen.getByRole('slider', { name: 'Disclosure threshold' })).toBeInTheDocument()
  })

  it('forwards aria-valuetext, so a fraction is not announced as "0.25"', () => {
    render(<Slider value={[0.25]} min={0} max={1} aria-valuetext="25%" />)
    expect(screen.getByRole('slider')).toHaveAttribute('aria-valuetext', '25%')
  })

  /**
   * The forwarding is per-thumb, not once for the component. A range slider with
   * the name on only the first thumb announces the second as unnamed.
   */
  it('names every thumb on a range, not just the first', () => {
    render(<Slider value={[20, 60]} aria-label="Range" />)
    expect(screen.getAllByRole('slider', { name: 'Range' })).toHaveLength(2)
  })

  /**
   * The `_values` fallback of `[min, max]` renders two `Thumb`s, but Radix only
   * exposes a control for each value it actually holds — uncontrolled and unset,
   * that is one. Asserted rather than corrected: this file is vendored shadcn and
   * the app always passes a controlled `value`, so the fallback is unreachable in
   * practice. Worth knowing before anyone builds a range slider on it.
   */
  it('exposes one control when uncontrolled and unset, despite the two-thumb fallback', () => {
    render(<Slider aria-label="Range" />)
    expect(screen.getAllByRole('slider')).toHaveLength(1)
  })

  it('reports the bounds it was given', () => {
    render(<Slider value={[0.25]} min={0.05} max={0.5} aria-label="Threshold" />)
    const slider = screen.getByRole('slider')
    expect(slider).toHaveAttribute('aria-valuemin', '0.05')
    expect(slider).toHaveAttribute('aria-valuemax', '0.5')
    expect(slider).toHaveAttribute('aria-valuenow', '0.25')
  })
})
