import type { ReactNode } from 'react';
import { CircleDashed } from 'lucide-react';

/** Muted statement that a workflow step has not happened yet. Never a blank card. */
export function PendingState({ children, hint }: { children: ReactNode; hint?: ReactNode }) {
  return (
    <div className="text-sm">
      <p className="flex items-start gap-2 text-slate-600">
        <CircleDashed className="mt-0.5 size-4 shrink-0 text-slate-400" aria-hidden="true" />
        {children}
      </p>
      {hint && <p className="mt-1 pl-6 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}
