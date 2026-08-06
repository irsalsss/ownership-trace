import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ThresholdSlider } from '@/components/ThresholdSlider'
import { DEFAULT_THRESHOLD, MAX_THRESHOLD, MIN_THRESHOLD } from '@/lib/threshold'

describe('ThresholdSlider', () => {
  /**
   * Radix renders `Slider.Root` as a `<span>`, which is not a labelable element,
   * and the node carrying `role="slider"` is the thumb inside it. So the caption
   * is an id'd element wired with `aria-labelledby`, which `components/ui/slider`
   * forwards down to the thumb. Left on the root, the name never reaches the
   * control and a screen reader announces an unnamed slider.
   */
  it('gives the control an accessible name, on the thumb where it is looked for', () => {
    render(<ThresholdSlider value={DEFAULT_THRESHOLD} onChange={vi.fn()} />)
    expect(screen.getByRole('slider', { name: 'Disclosure threshold' })).toBeInTheDocument()
  })

  /**
   * The raw `aria-valuenow` is a fraction, which announces as "0.25". The
   * `aria-valuetext` is what makes it audible as a threshold.
   */
  it('announces the value as a percentage, not as a fraction', () => {
    render(<ThresholdSlider value={DEFAULT_THRESHOLD} onChange={vi.fn()} />)
    expect(screen.getByRole('slider')).toHaveAttribute('aria-valuetext', '25%')
  })

  it('carries the 5%–50% band from lib/threshold, not from a local copy', () => {
    render(<ThresholdSlider value={DEFAULT_THRESHOLD} onChange={vi.fn()} />)
    const slider = screen.getByRole('slider')
    expect(slider).toHaveAttribute('aria-valuemin', String(MIN_THRESHOLD))
    expect(slider).toHaveAttribute('aria-valuemax', String(MAX_THRESHOLD))
  })

  it('shows the current value at the shared precision, zero decimals', () => {
    render(<ThresholdSlider value={0.05} onChange={vi.fn()} />)
    expect(screen.getByText('5%')).toBeInTheDocument()
  })

  /**
   * Fractions, never percentages. A `25` reaching this component instead of
   * `0.25` would render "2500%" — this is the boundary that catches it.
   */
  it('is driven by a 0–1 fraction', () => {
    render(<ThresholdSlider value={0.5} onChange={vi.fn()} />)
    expect(screen.getByText('50%')).toBeInTheDocument()
  })

  it('reports a keyboard step as a fraction, matching what it was given', async () => {
    const onChange = vi.fn()
    render(<ThresholdSlider value={DEFAULT_THRESHOLD} onChange={onChange} />)

    await userEvent.tab()
    await userEvent.keyboard('{ArrowRight}')

    expect(onChange).toHaveBeenCalledTimes(1)
    const [next] = onChange.mock.calls[0]
    expect(next).toBeGreaterThan(DEFAULT_THRESHOLD)
    expect(next).toBeLessThanOrEqual(MAX_THRESHOLD)
  })

  it('is keyboard reachable', async () => {
    render(<ThresholdSlider value={DEFAULT_THRESHOLD} onChange={vi.fn()} />)
    await userEvent.tab()
    expect(screen.getByRole('slider')).toHaveFocus()
  })

  it('explains what the threshold does, in the reader\'s terms', () => {
    render(<ThresholdSlider value={DEFAULT_THRESHOLD} onChange={vi.fn()} />)
    expect(screen.getByText(/stake across/)).toHaveTextContent(
      /Owners are listed when their stake across all chains reaches this figure/,
    )
  })
})
