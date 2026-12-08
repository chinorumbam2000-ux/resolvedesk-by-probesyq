import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

interface MetricCardProps {
  label: string;
  value: ReactNode;
  icon: LucideIcon;
  /** One line of context beneath the value. */
  detail: ReactNode;
  /** "attention" marks a metric that signals clinical or operational risk. */
  tone?: 'default' | 'attention';
}

export function MetricCard({ label, value, icon: Icon, detail, tone = 'default' }: MetricCardProps) {
  const iconStyle = tone === 'attention' ? 'bg-red-50 text-red-700' : 'bg-blue-50 text-blue-700';
  return (
    <div className="flex flex-col rounded-lg border border-slate-200 bg-white p-3.5 shadow-xs sm:p-4">
      <div className="flex items-start justify-between gap-3">
        <h3 className="text-sm font-medium text-slate-600">{label}</h3>
        <span className={`flex size-8 shrink-0 items-center justify-center rounded-md ${iconStyle}`}>
          <Icon className="size-4" aria-hidden="true" />
        </span>
      </div>
      <p className="mt-1 text-2xl font-semibold sm:text-3xl tracking-tight text-slate-900">{value}</p>
      <p className="mt-1 text-xs text-slate-500">{detail}</p>
    </div>
  );
}
