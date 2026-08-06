import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import {
  OwnershipDiagram,
  SelectedOwnerChains,
} from '@/components/OwnershipDiagram'
import type { BeneficialOwner, DiagramModel } from '@/lib/types'

function model(overrides: Partial<DiagramModel> = {}): DiagramModel {
  return {
    nodes: [
      { id: 'p-nadia', name: 'Nadia Or', kind: 'Person', depth: 2, isSubject: false, effective: 0.24 },
      { id: 'c-meridian', name: 'Meridian Holdings', kind: 'Company', depth: 1, isSubject: false },
      { id: 'c-cascadia', name: 'Cascadia', kind: 'Company', depth: 0, isSubject: true },
    ],
    edges: [
      { id: 'e-1', source: 'p-nadia', target: 'c-meridian', percent: 0.8 },
      { id: 'e-2', source: 'c-meridian', target: 'c-cascadia', percent: 0.3 },
    ],
    omitted: 0,
    ...overrides,
  }
}

function props(overrides = {}) {
  return { model: model(), selectedId: null, onSelect: vi.fn(), ...overrides }
}

describe('OwnershipDiagram', () => {
  describe('when there is nothing to draw', () => {
    it('says so rather than rendering an empty box', () => {
      render(
        <OwnershipDiagram
          {...props({
            model: model({
              nodes: [model().nodes[2]],
              edges: [],
            }),
          })}
        />,
      )
      expect(screen.getByText('Nothing to draw at this threshold.')).toBeInTheDocument()
    })

    it('takes the caller\'s wording when the compare view gives one', () => {
      render(
        <OwnershipDiagram
          {...props({
            model: model({ nodes: [], edges: [] }),
            emptyLabel: 'No shared controller reaches this threshold.',
          })}
        />,
      )
      expect(
        screen.getByText('No shared controller reaches this threshold.'),
      ).toBeInTheDocument()
    })
  })

  /**
   * FR-049 and V12. The picture is supplementary; the structure has to be
   * readable without it, and this is the same data the diagram draws rather than
   * a summary of it. It is also the part of this component that does not depend
   * on a canvas being measurable, which is what makes it assertable here.
   */
  describe('the text alternative', () => {
    it('writes every edge out as a sentence', () => {
      render(<OwnershipDiagram {...props()} />)

      const list = within(screen.getByRole('list'))
      const items = list.getAllByRole('listitem').map(item => item.textContent)
      expect(items).toEqual([
        'Nadia Or holds 80.0% of Meridian Holdings',
        'Meridian Holdings holds 30.0% of Cascadia',
      ])
    })

    it('is reachable, and says what it is', () => {
      render(<OwnershipDiagram {...props()} />)
      expect(screen.getByText('Read this structure as a list')).toBeInTheDocument()
    })

    it('handles an unlabelled edge without printing "undefined"', () => {
      render(
        <OwnershipDiagram
          {...props({
            model: model({
              edges: [{ id: 'e-1', source: 'p-nadia', target: 'c-meridian' }],
            }),
          })}
        />,
      )
      expect(screen.getByRole('listitem')).toHaveTextContent(
        'Nadia Or holds a stake in Meridian Holdings',
      )
    })

    /**
     * Percentages go through `lib/format.ts` so the arrow labels and the owner
     * list cannot drift apart at one threshold and agree at another (FR-043,
     * FR-032, SC-015).
     */
    it('formats the stakes at the shared precision, from the raw fraction', () => {
      render(<OwnershipDiagram {...props()} />)
      expect(screen.getAllByRole('listitem')[0]).toHaveTextContent('80.0%')
    })
  })

  /** FR-047: a diagram that truncates silently reads as complete. */
  describe('truncation', () => {
    it('says nothing when the whole structure is drawn', () => {
      render(<OwnershipDiagram {...props()} />)
      expect(screen.queryByText(/left out to keep the picture readable/)).not.toBeInTheDocument()
    })

    it('names how many owners were left out, and where the full record is', () => {
      render(<OwnershipDiagram {...props({ model: model({ omitted: 3 }) })} />)
      expect(screen.getByText(/the 3 smallest owners are left out/)).toBeInTheDocument()
      expect(screen.getByText(/The written list above is the complete record/)).toBeInTheDocument()
    })

    it('says "owner is" for one', () => {
      render(<OwnershipDiagram {...props({ model: model({ omitted: 1 }) })} />)
      expect(screen.getByText(/the 1 smallest owner is left out/)).toBeInTheDocument()
    })
  })

  /**
   * Selection, which this component owns outright — React Flow's own selection
   * is switched off, so a node is a real `<button>` and the click is the whole
   * protocol.
   */
  describe('selection', () => {
    /*
      `getByLabelText` and not `getByRole(…, { name })`, and the reason is jsdom
      rather than the markup. React Flow's `NodeWrapper` renders `visibility:
      hasDimensions ? 'visible' : 'hidden'` (bundle ~line 2346) and jsdom
      measures every element as 0×0, so every node here is `visibility: hidden`
      — and the accessible-name algorithm returns an empty string for a hidden
      element, which makes a `name` match impossible in this environment. The
      label is still the accessible name a browser announces; this query reads it
      from the attribute rather than through the name computation.
    */
    const node = (label: string) => screen.getByLabelText(label)

    it('reports the entity a reader picked', async () => {
      const onSelect = vi.fn()
      render(<OwnershipDiagram {...props({ onSelect })} />)

      await userEvent.click(node('Nadia Or, Person'))

      expect(onSelect).toHaveBeenCalledExactlyOnceWith('p-nadia')
    })

    it('closes the selection when the same entity is picked again', async () => {
      const onSelect = vi.fn()
      render(<OwnershipDiagram {...props({ selectedId: 'p-nadia', onSelect })} />)

      await userEvent.click(node('Nadia Or, Person'))

      expect(onSelect).toHaveBeenCalledExactlyOnceWith(null)
    })

    it('says which entity is picked, so a screen reader hears it too', () => {
      render(<OwnershipDiagram {...props({ selectedId: 'p-nadia' })} />)

      expect(node('Nadia Or, Person')).toHaveAttribute('aria-pressed', 'true')
      expect(node('Meridian Holdings, Company')).toHaveAttribute('aria-pressed', 'false')
    })

    /**
     * The second React error #185 regression, and the one the `fitViewOptions`
     * hoist could not fix.
     *
     * React Flow keeps its own copy of the selection in `nodeLookup`. When this
     * component also passed `selected` on the node objects and read the result
     * back through `onSelectionChange`, the two copies had no way to reconcile —
     * `onNodesChange` drops the library's changes — so each one reported the
     * other's state, `selectedId` alternated between an id and `null`, and
     * `StoreUpdater.useEffect → setNodes` blew React's nested-update limit.
     *
     * The invariant that fixes it: **a selection arriving as a prop must never
     * come back out.** Nothing but a click may call `onSelect`.
     */
    it('never reports a selection it was merely handed', () => {
      const onSelect = vi.fn()
      const stable = model()
      const { rerender } = render(
        <OwnershipDiagram model={stable} selectedId={null} onSelect={onSelect} />,
      )

      rerender(<OwnershipDiagram model={stable} selectedId="p-nadia" onSelect={onSelect} />)
      rerender(<OwnershipDiagram model={stable} selectedId="c-meridian" onSelect={onSelect} />)
      rerender(<OwnershipDiagram model={stable} selectedId={null} onSelect={onSelect} />)

      expect(onSelect).not.toHaveBeenCalled()
    })
  })

  /**
   * The first React error #185 regression. `fitViewOptions` is in React Flow's
   * `StoreUpdater` tracked-prop list and is compared by identity, so a fresh
   * object literal per render wrote to the store every render and re-armed
   * `setNodes` through `requestAnimationFrame` — an unbounded update cycle that
   * killed the first hosted build. Re-rendering with an unchanged model must
   * settle; if the loop came back this test would not finish.
   */
  it('settles on re-render rather than re-entering the setNodes cycle', () => {
    const stable = model()
    const { rerender } = render(
      <OwnershipDiagram model={stable} selectedId={null} onSelect={vi.fn()} />,
    )

    for (let i = 0; i < 5; i++) {
      rerender(<OwnershipDiagram model={stable} selectedId={null} onSelect={vi.fn()} />)
    }

    expect(screen.getAllByRole('listitem')).toHaveLength(2)
  })

  /**
   * FR-046: selecting a person must not move a node. The remounting key is keyed
   * on the model's shape alone — keying it on selection would re-fit the viewport
   * on every click, which is the re-layout-on-selection behaviour the diagram is
   * specified not to have.
   */
  it('redraws the same structure when only the selection changed', () => {
    const stable = model()
    const { rerender } = render(
      <OwnershipDiagram model={stable} selectedId={null} onSelect={vi.fn()} />,
    )
    const before = screen.getAllByRole('listitem').map(item => item.textContent)

    rerender(<OwnershipDiagram model={stable} selectedId="p-nadia" onSelect={vi.fn()} />)

    expect(screen.getAllByRole('listitem').map(item => item.textContent)).toEqual(before)
  })
})

describe('SelectedOwnerChains', () => {
  const owners: BeneficialOwner[] = [
    {
      id: 'p-nadia',
      name: 'Nadia Or',
      effective: 0.399,
      pathCount: 2,
      paths: [
        {
          nodes: [
            { id: 'p-nadia', name: 'Nadia Or', kind: 'Person' },
            { id: 'c-cascadia', name: 'Cascadia', kind: 'Company' },
          ],
          weights: [0.24],
          effective: 0.24,
        },
      ],
    },
  ]

  it('renders nothing when nobody is selected', () => {
    const { container } = render(
      <SelectedOwnerChains owners={owners} selectedId={null} />,
    )
    expect(container).toBeEmptyDOMElement()
  })

  it('renders nothing for an id the owner list does not carry', () => {
    const { container } = render(
      <SelectedOwnerChains owners={owners} selectedId="p-someone-else" />,
    )
    expect(container).toBeEmptyDOMElement()
  })

  it('names the selected owner with their total and their true chain count', () => {
    render(<SelectedOwnerChains owners={owners} selectedId="p-nadia" />)
    expect(screen.getByText('Nadia Or — 39.9% across 2 chains')).toBeInTheDocument()
  })

  it('shows the arithmetic for each chain it carries', () => {
    render(<SelectedOwnerChains owners={owners} selectedId="p-nadia" />)
    expect(screen.getByText(/0\.24 =/)).toBeInTheDocument()
    expect(screen.getByText('24.0%')).toBeInTheDocument()
  })
})
