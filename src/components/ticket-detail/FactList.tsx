import type { ReactNode } from 'react';
import { formatDateTime, formatDateTimeLong } from '../../utils/format';

/** Compact label/value pairs for outcome records ("Resolved by", "Closed at", …). */
export function FactList({ children }: { children: ReactNode }) {
  return <dl className="space-y-1.5 text-sm">{children}</dl>;
}

export function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap justify-between gap-x-4">
      <dt className="text-slate-500">{label}</dt>
      <dd className="min-w-0 text-right wrap-anywhere text-slate-800">{children}</dd>
    </div>
  );
}

export function FactTime({ iso }: { iso: string }) {
  return (
    <time dateTime={iso} title={formatDateTimeLong(iso)} className="tabular-nums">
      {formatDateTime(iso)} ET
    </time>
  );
}
