import { factor, percent } from '@/lib/format';
import { Building2, Equal, User } from '@/lib/icons';
import type { OwnershipPath } from '@/lib/types';

/**
 * The signature element: one ownership chain, written out as ledger tape.
 *
 * The point of the whole product is that the arithmetic is *shown*. A reader who
 * has never heard the phrase "beneficial ownership" should be able to restate
 * the multiplication unaided (SC-002), so every step carries its stake, every
 * entity carries a glyph saying whether it is a person or a company, and the
 * product is written on its own line rather than appearing from nowhere.
 *
 * `weights[i]` is the stake `nodes[i]` holds in `nodes[i + 1]`, so there is
 * always exactly one more node than weight. Percentages go through
 * `lib/format.ts` — a `toFixed` here is how two panels start disagreeing about
 * precision (FR-032).
 */
export function PathBreakdown({
  path,
  capped = false,
}: {
  path: OwnershipPath;
  capped?: boolean;
}) {
  const [owner, ...rest] = path.nodes;

  return (
    <div className="overflow-x-auto">
      <div className="min-w-max space-y-1 py-1 text-sm">
        <p className="flex items-center gap-2 font-medium">
          <NodeGlyph kind={owner.kind} />
          {owner.name}
        </p>

        {rest.map((node, index) => (
          <p
            key={`${node.id}-${index}`}
            className="flex items-center gap-2"
            style={{ paddingLeft: `${(index + 1) * 1.15}rem` }}
          >
            <span aria-hidden="true" className="text-muted-foreground">
              └
            </span>
            <span className="w-14 shrink-0 text-right font-mono tabular-nums text-muted-foreground">
              {percent(path.weights[index], 0)}
            </span>
            <NodeGlyph kind={node.kind} />
            <span>{node.name}</span>
          </p>
        ))}

        <p className="flex items-center gap-2 pt-1 font-mono tabular-nums">
          <Equal className="size-4 text-muted-foreground" aria-hidden="true" />
          <span>
            {path.weights.map((weight) => factor(weight)).join(' × ')} ={' '}
            <span className="font-medium">{percent(path.effective)}</span>
          </span>
        </p>
      </div>

      {capped ? (
        <p className="pt-2 text-xs text-muted-foreground">
          These are the largest chains, not all of them.
        </p>
      ) : null}
    </div>
  );
}

/**
 * `role="img"` is load-bearing, not decoration. lucide renders a bare `<svg>`,
 * and an `aria-label` on an element with no role is not reliably exposed — the
 * glyph is the only thing distinguishing a person from a company on this line,
 * so losing it loses the fact.
 */
function NodeGlyph({ kind }: { kind: OwnershipPath['nodes'][number]['kind'] }) {
  const Icon = kind === 'Person' ? User : Building2;
  return (
    <Icon
      className="size-4 shrink-0 text-muted-foreground"
      role="img"
      aria-label={kind === 'Person' ? 'Person' : 'Company'}
    />
  );
}
