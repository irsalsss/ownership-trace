'use client'

import { useCallback, useMemo } from 'react'
import {
  Background,
  Handle,
  Position,
  ReactFlow,
  type Edge,
  type Node,
  type NodeChange,
  type NodeProps,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { PathBreakdown } from '@/components/PathBreakdown'
import { percent } from '@/lib/format'
import { layout, NODE_HEIGHT, NODE_WIDTH } from '@/lib/graphLayout'
import { Building2, User } from '@/lib/icons'
import type { BeneficialOwner, DiagramModel } from '@/lib/types'

/*
  Module constants, not object literals in the JSX, and this one is load-bearing.

  React Flow's `StoreUpdater` tracks a fixed list of props and uses their values
  *as its effect's dependency array*, comparing each by identity:

      else if (fieldName === 'fitViewOptions')
          store.setState({ fitViewOptions: fieldValue })
      }, fieldsToTrack.map((fieldName) => props[fieldName]))

  `fitViewOptions` is on that list. A fresh `{ padding: 0.18 }` per render made
  the dependency array differ every render, so the effect wrote to the store
  every render; with `fitViewQueued` set, the node queue re-arms `setNodes`
  through `requestAnimationFrame`, that notifies subscribers, and each
  notification schedules another React update. Production died on React error
  #185 — "Maximum update depth exceeded" — with `setNodes` at the bottom of the
  stack. Hoisting the object is the whole fix.

  `proOptions` is not on the tracked list, so it was never part of the loop; it
  is hoisted to keep the rule "no object literals on this element" simple enough
  that the next edit cannot get it wrong.

  `nodeTypes` sits with them for the same reason: it is a mapping object handed
  to the same element, and the rule "nothing on `<ReactFlow>` is built during
  render" is only enforceable if it is visible in one place.
*/
const FIT_VIEW_OPTIONS = { padding: 0.18 }
const PRO_OPTIONS = { hideAttribution: false }
const NODE_TYPES = { entity: EntityNode }

/**
 * US6 — the supplementary diagram form of a panel that already exists.
 *
 * It draws the entities and stakes the written view is already showing, and
 * nothing else (FR-040). Every percentage goes through `lib/format.ts`, so the
 * arrow labels and the owner list cannot drift apart at one threshold and agree
 * at another (FR-043, FR-032, SC-015).
 *
 * **The library's defaults are switched off rather than inherited.** React Flow
 * ships dragging, panning, zooming and freely positioned nodes turned on;
 * FR-045 requires a deterministic arrangement and FR-046 requires that selecting
 * a person moves no node. A capability that arrives because it shipped enabled
 * is scope nobody chose, and it is not defensible in an interview (R24).
 *
 * Selection is a class change and never a re-layout: de-emphasised nodes stay
 * visible and stay where they were.
 */
export function OwnershipDiagram({
  model,
  selectedId,
  onSelect,
  highlightIds,
  emptyLabel,
}: {
  model: DiagramModel
  selectedId: string | null
  onSelect: (id: string | null) => void
  /** Ids revealed by the current threshold, marked as the owner list marks them. */
  highlightIds?: ReadonlySet<string>
  emptyLabel?: string
}) {
  const positioned = useMemo(() => layout(model), [model])

  // The chains that pass through the selected person, so the rest can recede.
  const emphasised = useMemo(() => {
    if (!selectedId) return null
    const keep = new Set<string>([selectedId])
    let grew = true
    while (grew) {
      grew = false
      for (const edge of model.edges) {
        if (keep.has(edge.source) && !keep.has(edge.target)) {
          keep.add(edge.target)
          grew = true
        }
      }
    }
    return keep
  }, [selectedId, model.edges])

  /*
    **`selected` has exactly one writer, and it is this component.**

    Do not put `selected` on the node object itself — `data.selected` below is
    ours and only drives the styling — do not set `selectable`, and do not turn
    `elementsSelectable` back on. React Flow keeps its own copy of the selection
    inside `nodeLookup`, and there are two ways it gets written:

      1. `setNodes` → `adoptUserNodes`, which rebuilds every entry from the
         controlled `nodes` prop — so from `selectedId`.
      2. the library's own click handling — `addSelectedNodes` /
         `unselectNodesAndEdges` — which mutates `nodeLookup` in place and then
         hands its changes to `onNodesChange`.

    `onNodesChange` here writes nothing back (it cannot: `selected` is derived
    from a prop), so writer 2's version of the truth never reaches writer 1. And
    `onSelectionChange` reports whatever is in `nodeLookup`, i.e. whichever
    writer went last. Feed that back into `setSelectedOwnerId` and the two copies
    chase each other: every report produces a new `nodes` prop, every new prop
    re-runs `StoreUpdater`'s effect, that calls `setNodes`, which fires
    `onSelectionChange` again with the other value. Measured on the company page
    before this change: `selectedId` alternating `c-meridian` → `null` →
    `c-meridian` until React threw #185 — "Maximum update depth exceeded" —
    from `StoreUpdater.useEffect → setNodes`.

    Hoisting `FIT_VIEW_OPTIONS` fixed a *different* #185, one caused by an
    unstable prop identity. It could never have fixed this one, which is a state
    ping-pong and survives any amount of memoisation.

    So React Flow is no longer allowed to hold a selection at all. It draws; the
    page decides. `EntityNode` renders a real `<button>` and reports the click,
    which also gives the keyboard a genuine control rather than the library's
    node focus — see the note there.
  */
  const nodes: Node[] = useMemo(
    () =>
      positioned.map(node => ({
        id: node.id,
        type: 'entity',
        position: { x: node.x, y: node.y },
        data: {
          ...node,
          dimmed: emphasised ? !emphasised.has(node.id) : false,
          selected: node.id === selectedId,
          isNew: highlightIds?.has(node.id) ?? false,
          // Clicking the selected entity again closes it. This is the whole
          // selection protocol; there is no other path into `onSelect`.
          onToggle: () => onSelect(node.id === selectedId ? null : node.id),
        },
        draggable: false,
      })),
    [positioned, emphasised, selectedId, highlightIds, onSelect]
  )

  const handlePaneClick = useCallback(() => onSelect(null), [onSelect])

  /*
    Present on purpose, and empty on purpose — the emptiness is the point, so do
    not "clean it up".

    `nodes` above is a controlled prop, which sets `hasDefaultNodes` to false in
    the store. Read `triggerNodeChanges` in the bundle
    (`node_modules/@xyflow/react/dist/esm/index.mjs`, ~line 3511):

        triggerNodeChanges: (changes) => {
          const { onNodesChange, setNodes, nodes, hasDefaultNodes } = get()
          if (changes?.length) {
            if (hasDefaultNodes) { … }
            onNodesChange?.(changes)
          }
        }

    With `hasDefaultNodes` false and no `onNodesChange`, every change the library
    produces is computed and then dropped on the floor. Subscribing explicitly
    makes that visible rather than implicit, and it is the reason nothing here
    may hold selection state: a change that is dropped is a writer whose version
    of the truth never reconciles, which is exactly the divergence described on
    `nodes` above.

    It writes nothing back, and it must not start to. Applying a change would
    fight the controlled model. It is `useCallback` because `onNodesChange` is in
    `reactFlowFieldsToTrack` (~line 206) — an unstable identity re-runs the
    `StoreUpdater` effect on every render, which is a *third* route to #185,
    distinct from both the `fitViewOptions` identity bug and the selection
    ping-pong.
  */
  const handleNodesChange = useCallback((_changes: NodeChange[]) => {}, [])

  /*
    Remounting key. `fitView` only arms itself when its prop *value* changes, and
    it is the constant `true`, so React Flow fits the viewport once at mount and
    never again. Every manual escape is off by design (FR-045/FR-046 — see the
    note on the element), so when the threshold slider widens the model, dagre
    hands back a taller graph into the same fixed-height box and the new nodes
    render below the fold with no way to reach them. Changing the key remounts,
    which re-arms the fit; the picture genuinely changed, so that is correct.

    `selectedId` and `highlightIds` are deliberately excluded. FR-046 requires
    that selecting a person moves no node, and keying on selection would remount
    and re-fit on every click — the exact re-layout-on-selection behaviour the
    diagram is specified not to have. Only the model's shape belongs here.
  */
  const modelKey = useMemo(
    () => `${model.nodes.map(node => node.id).join('|')}#${model.edges.length}`,
    [model.nodes, model.edges]
  )

  const edges: Edge[] = useMemo(
    () =>
      model.edges.map(edge => ({
        id: edge.id,
        source: edge.source,
        target: edge.target,
        label: edge.percent === undefined ? undefined : percent(edge.percent, 0),
        animated: false,
        style: {
          stroke: 'var(--border)',
          opacity:
            emphasised && !(emphasised.has(edge.source) && emphasised.has(edge.target))
              ? 0.35
              : 1,
        },
        labelStyle: { fontSize: 11, fill: 'var(--muted-foreground)' },
        labelBgStyle: { fill: 'var(--background)' },
      })),
    [model.edges, emphasised]
  )

  if (model.nodes.length <= 1) {
    return (
      <div className="rounded-md border border-dashed border-border px-5 py-8 text-center text-sm text-muted-foreground">
        {emptyLabel ?? 'Nothing to draw at this threshold.'}
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <div className="h-[420px] rounded-md border border-border bg-card">
        <ReactFlow
          key={modelKey}
          nodes={nodes}
          onNodesChange={handleNodesChange}
          edges={edges}
          nodeTypes={NODE_TYPES}
          onPaneClick={handlePaneClick}
          fitView
          fitViewOptions={FIT_VIEW_OPTIONS}
          /*
            React Flow defaults `minZoom` to 0.5 and `fitView` clamps to it, so a
            graph taller than roughly twice the container simply cannot be fitted
            — and with panning and zooming off, whatever spills out is
            unreachable. A deep chain at a low threshold clears 840px easily.
            0.2 buys the headroom; the fit still stops as soon as the graph fits.
          */
          minZoom={0.2}
          nodesDraggable={false}
          nodesConnectable={false}
          /*
            Both off on purpose, and load-bearing — see the note on `nodes`.
            `elementsSelectable={false}` is what stops React Flow writing to its
            own selection state, which is what makes this component the only
            writer. `nodesFocusable={false}` stops the node wrapper taking a tab
            stop that leads nowhere now that the library's Enter handling is
            disconnected; the `<button>` inside each node is the tab stop.
          */
          elementsSelectable={false}
          nodesFocusable={false}
          panOnDrag={false}
          panOnScroll={false}
          zoomOnScroll={false}
          zoomOnPinch={false}
          zoomOnDoubleClick={false}
          preventScrolling={false}
          proOptions={PRO_OPTIONS}
        >
          <Background gap={20} color="var(--border)" />
        </ReactFlow>
      </div>

      {/*
        FR-049 and V12: the structure is available as text, so a screen-reader
        user learns who owns what and at what stake without the picture. This is
        the same data the diagram draws, not a summary of it.
      */}
      <details className="text-sm">
        <summary className="cursor-pointer text-muted-foreground">
          Read this structure as a list
        </summary>
        <ul className="mt-2 space-y-1">
          {model.edges.map(edge => {
            const from = model.nodes.find(node => node.id === edge.source)
            const to = model.nodes.find(node => node.id === edge.target)
            return (
              <li key={edge.id}>
                {from?.name} holds{' '}
                {edge.percent === undefined ? 'a stake in' : `${percent(edge.percent)} of`}{' '}
                {to?.name}
              </li>
            )
          })}
        </ul>
      </details>

      {/*
        FR-047: a diagram that truncates silently reads as complete. Same honesty
        rule as the caps on the written list.
      */}
      {model.omitted > 0 ? (
        <p className="text-xs text-muted-foreground">
          Part of the structure is shown: the {model.omitted} smallest
          {model.omitted === 1 ? ' owner is' : ' owners are'} left out to keep the
          picture readable. The written list above is the complete record.
        </p>
      ) : null}
    </div>
  )
}

/**
 * The selected person's arithmetic, beside the diagram (US6 scenario 5).
 *
 * It lives in this file rather than on the page so that deleting US6 deletes it
 * too — SC-018 requires the diagram to come out cleanly, and a derived value
 * left behind on the page is exactly the coupling that requirement is watching
 * for.
 */
export function SelectedOwnerChains({
  owners,
  selectedId,
}: {
  owners: BeneficialOwner[]
  selectedId: string | null
}) {
  const owner = owners.find(candidate => candidate.id === selectedId)
  if (!owner) return null

  return (
    <div className="space-y-4 rounded-md border border-border bg-card p-4">
      <p className="text-sm font-medium">
        {owner.name} — {percent(owner.effective)} across {owner.pathCount}{' '}
        {owner.pathCount === 1 ? 'chain' : 'chains'}
      </p>
      {/*
        Keyed by the route itself, not by index. A path *is* its sequence of
        nodes, so the joined ids are unique within one owner's list by
        construction, and they stay attached to the same chain when the
        threshold reorders or drops paths — an index key would have React reuse
        one chain's expanded state for a different chain.
      */}
      {owner.paths.map(path => (
        <PathBreakdown key={path.nodes.map(node => node.id).join('>')} path={path} />
      ))}
    </div>
  )
}

interface EntityData extends Record<string, unknown> {
  name: string
  kind: 'Person' | 'Company'
  isSubject: boolean
  isMeetingPoint?: boolean
  effective?: number
  dimmed: boolean
  selected: boolean
  isNew: boolean
  onToggle: () => void
}

/*
  A real `<button>`, not a div React Flow happens to make clickable.

  The library's selection is switched off (see the note on `nodes`), so this is
  the only thing that reports a click — and because it is a button it answers
  Enter and Space and carries its own accessible name and pressed state without
  depending on React Flow's node focus, which was the previous keyboard path and
  only ever moved the library's private state.
*/
function EntityNode({ data }: NodeProps) {
  const entity = data as EntityData
  const Icon = entity.kind === 'Person' ? User : Building2

  return (
    <button
      type="button"
      onClick={entity.onToggle}
      /*
        Named explicitly rather than from its own content. The visible label is
        truncated with `truncate`, and a long company name would otherwise be
        announced as whatever happens to fit the box. The kind comes after the
        name for the same reason the icon is `aria-hidden` below: "Person" ahead
        of the person reads as a stray word.
      */
      aria-label={`${entity.name}, ${entity.kind}`}
      aria-pressed={entity.selected}
      /*
        `pointerEvents` is required, not decoration, and it is inline because
        what it answers is inline. React Flow's `NodeWrapper` writes
        `pointerEvents: 'none'` on the node unless the node is selectable or
        draggable or the flow was given a mouse handler (`hasPointerEvents`,
        bundle ~line 2345) — and this diagram is deliberately none of those. A
        child may re-enable pointer events under a `none` parent, so the button
        takes its own clicks back without the library needing a handler it would
        route through the selection state this component owns.
      */
      style={{ width: NODE_WIDTH, minHeight: NODE_HEIGHT, pointerEvents: 'auto' }}
      className={[
        'rounded-md border px-3 py-2 text-left motion-safe:transition-opacity',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        entity.isSubject
          ? 'border-primary bg-accent'
          : entity.isMeetingPoint
            ? 'border-primary/60 bg-card'
            : 'border-border bg-card',
        entity.selected ? 'ring-2 ring-ring' : '',
        entity.dimmed ? 'opacity-40' : 'opacity-100',
      ].join(' ')}
    >
      <Handle type="target" position={Position.Top} className="!opacity-0" />
      {/*
        `<span>` and not `<div>`/`<p>`: a button may only contain phrasing
        content, and the layout is unchanged because each one is display-flex or
        display-block through its class.
      */}
      <span className="flex items-start gap-2">
        {/*
          The glyph is decorative. Labelling it made a screen reader announce
          "Person" and only then the person's name, which is the kind arriving
          before the thing it describes and reads as a stray word.
        */}
        <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <span className="min-w-0">
          {/*
            No `sr-only` copy of the kind here any more — the `aria-label` above
            carries it, and a second copy would be announced twice or not at
            all depending on the reader. The `<details>` fallback below names
            entities without ever saying which are people, so the label is the
            only place a screen reader learns it.
          */}
          <span className="block truncate text-xs font-medium leading-tight">
            {entity.name}
          </span>
          {entity.effective !== undefined ? (
            <span className="block font-mono text-xs tabular-nums text-muted-foreground">
              {percent(entity.effective)}
              {entity.isNew ? ' · new' : ''}
            </span>
          ) : entity.isMeetingPoint ? (
            <span className="block text-xs text-muted-foreground">where the chains meet</span>
          ) : null}
        </span>
      </span>
      <Handle type="source" position={Position.Bottom} className="!opacity-0" />
    </button>
  )
}

