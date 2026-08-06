'use client';

import Link from 'next/link';
import { useFetchCompanies } from '@/app/api/companies/useFetchCompanies';
import { idToSearchFragment } from '@/lib/format';
import { ExampleChips } from '@/components/ExampleChips';

export function NotFoundState({ id }: { id: string }) {
  const fragment = idToSearchFragment(id);
  const { data: nearest } = useFetchCompanies(fragment ?? '');

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">
          No such company
        </h1>
        <p className="text-muted-foreground">
          Nothing on the register carries the id{' '}
          <span className="font-mono text-foreground">{id}</span>.
        </p>
      </div>

      {nearest && nearest.length > 0 ? (
        <section className="space-y-3">
          <h2 className="text-sm font-medium text-muted-foreground">
            Closest matches for &ldquo;{fragment}&rdquo;
          </h2>
          <ul className="divide-y divide-border rounded-md border border-border">
            {nearest.slice(0, 5).map((company) => (
              <li key={company.id}>
                <Link
                  href={`/company/${company.id}`}
                  className="flex items-center justify-between gap-4 px-4 py-3 hover:bg-muted"
                >
                  <span>{company.name}</span>
                  <span className="font-mono text-sm text-muted-foreground">
                    {company.jurisdiction}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="space-y-3">
        <h2 className="text-sm font-medium text-muted-foreground">
          Or start from one of the four bidders
        </h2>
        <ExampleChips />
      </section>
    </div>
  );
}
