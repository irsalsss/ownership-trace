import type { ReactNode } from 'react';

export function EmptyState({
  title,
  detail,
  action,
}: {
  title: string;
  detail?: string;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-md border border-dashed border-border px-5 py-8 text-center">
      <p className="font-medium">{title}</p>
      {detail ? (
        <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
          {detail}
        </p>
      ) : null}
      {action ? <div className="mt-4 flex justify-center">{action}</div> : null}
    </div>
  );
}
