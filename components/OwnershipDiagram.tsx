'use client'

import { useMemo } from 'react'
import {
  Background,
  Handle,
  Position,
  ReactFlow,
  type Edge,
  type Node,
  type NodeProps,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { PathBreakdown } from '@/components/PathBreakdown'
import { percent } from '@/lib/format'
import { layout, NODE_HEIGHT, NODE_WIDTH } from '@/lib/graphLayout'
import { Building2, User } from '@/lib/icons'
import type { BeneficialOwner, DiagramModel } from '@/lib/types'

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
          nodes={nodes}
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
          onSelectionChange={({ nodes: selection }) => {
            const next = selection[0]?.id ?? null
            if (next !== selectedId) onSelect(next)
          }}
          /*
            Clicking the already-selected node is the one case the selection
            change cannot carry: React Flow treats a click on a selected node as
            a no-op, so nothing changes and nothing fires. This is what makes a
            second click close it again.
          */
          onNodeClick={(_, node) => {
            if (node.id === selectedId) onSelect(null)
          }}
          onPaneClick={() => onSelect(null)}
          fitView
          fitViewOptions={{ padding: 0.18 }}
          nodesDraggable={false}
          nodesConnectable={false}
          elementsSelectable
          panOnDrag={false}
          panOnScroll={false}
          zoomOnScroll={false}
          zoomOnPinch={false}
          zoomOnDoubleClick={false}
          preventScrolling={false}
          proOptions={{ hideAttribution: false }}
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
      {owner.paths.map((path, index) => (
        <PathBreakdown key={index} path={path} />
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
        'rounded-md border px-3 py-2 text-left transition-opacity',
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
        <Icon
          className="mt-0.5 size-4 shrink-0 text-muted-foreground"
          role="img"
          aria-label={entity.kind === 'Person' ? 'Person' : 'Company'}
        />
        <div className="min-w-0">
          <p className="truncate text-xs font-medium leading-tight">{entity.name}</p>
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

const NODE_TYPES = { entity: EntityNode }
