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
        },
        // React Flow's own selection is driven from here rather than left to its
        // internal store, so the library and the page can never disagree about
        // who is selected — see the keyboard note on `onSelectionChange` below.
        selected: node.id === selectedId,
        draggable: false,
        selectable: true,
      })),
    [positioned, emphasised, selectedId, highlightIds]
  )

  /*
    These three are `useCallback` rather than inline for a reason that is not
    style. React Flow's `SelectionListener` holds `onSelectionChange` in an
    effect's dependency array, so an inline function re-runs that effect on
    every render and fires the handler when no selection changed — which can
    clear a selection the written list owns. Stable identities keep it firing
    only when the selection actually moved.
  */
  const handleSelectionChange = useCallback(
    ({ nodes: selection }: { nodes: Node[] }) => {
      const next = selection[0]?.id ?? null
      if (next !== selectedId) onSelect(next)
    },
    [selectedId, onSelect]
  )

  const handleNodeClick = useCallback(
    (_: unknown, node: Node) => {
      if (node.id === selectedId) onSelect(null)
    },
    [selectedId, onSelect]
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
    produces — selection included — is computed and then dropped on the floor.
    Selection still reached the page only because `getSelectionChanges` (~line
    775) is called with `mutateItem = true` and writes `item.selected` straight
    into `nodeLookup`, and an unrelated `setState({ nodesSelectionActive: … })`
    then happened to notify zustand so `onSelectionChange` re-read it. That is an
    ordering detail inside somebody else's store, not a contract, and a patch
    release is allowed to reorder it.

    So the change stream is subscribed to explicitly. It writes nothing back:
    `selected` is derived from the `selectedId` prop, and applying a change here
    would fight the controlled model and re-introduce the render loop that error
    #185 came from. It is `useCallback` because `onNodesChange` is in
    `reactFlowFieldsToTrack` (~line 206) — an unstable identity re-runs the
    `StoreUpdater` effect on every render, which is the same defect by a
    different prop.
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
          /*
            Selection is read from `onSelectionChange`, not from `onNodeClick`
            alone. React Flow's node key handler calls its *internal*
            `handleNodeClick` and never the click callback, so with `onNodeClick`
            as the only path a keyboard user could focus a node, press Enter, and
            move nothing but React Flow's private state — the picture and the
            page then disagreed about who was selected. `onSelectionChange` fires
            for the pointer and the keyboard alike, and Escape arrives through it
            as an empty selection.
          */
          onSelectionChange={handleSelectionChange}
          /*
            Clicking the already-selected node is the one case the selection
            change cannot carry: React Flow treats a click on a selected node as
            a no-op, so nothing changes and nothing fires. This is what makes a
            second click close it again.
          */
          onNodeClick={handleNodeClick}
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
          elementsSelectable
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
}

function EntityNode({ data }: NodeProps) {
  const entity = data as EntityData
  const Icon = entity.kind === 'Person' ? User : Building2

  return (
    <div
      style={{ width: NODE_WIDTH, minHeight: NODE_HEIGHT }}
      className={[
        'rounded-md border px-3 py-2 text-left motion-safe:transition-opacity',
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
      <div className="flex items-start gap-2">
        {/*
          The glyph is decorative. Labelling it made a screen reader announce
          "Person" and only then the person's name, which is the kind arriving
          before the thing it describes and reads as a stray word.
        */}
        <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <div className="min-w-0">
          {/*
            The kind is still announced, just after the name and as text rather
            than as a property of an image. The `<details>` fallback below names
            entities without ever saying which are people, so dropping it here
            would drop it from the page.
          */}
          <p className="truncate text-xs font-medium leading-tight">
            {entity.name}
            <span className="sr-only">, {entity.kind}</span>
          </p>
          {entity.effective !== undefined ? (
            <p className="font-mono text-xs tabular-nums text-muted-foreground">
              {percent(entity.effective)}
              {entity.isNew ? ' · new' : ''}
            </p>
          ) : entity.isMeetingPoint ? (
            <p className="text-xs text-muted-foreground">where the chains meet</p>
          ) : null}
        </div>
      </div>
      <Handle type="source" position={Position.Bottom} className="!opacity-0" />
    </div>
  )
}

