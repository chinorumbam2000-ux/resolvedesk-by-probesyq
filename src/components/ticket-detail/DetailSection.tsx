import { useId, type ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

interface DetailSectionProps {
  title: string;
  icon: LucideIcon;
  /** Short right-aligned context, e.g. an entry count. */
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
}

/** Titled panel used by every section of the ticket workspace. */
export function DetailSection({ title, icon: Icon, aside, children, className = '' }: DetailSectionProps) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className={`rounded-lg border border-slate-200 bg-white shadow-xs ${className}`}>
      <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-3 sm:px-5">
        <Icon className="size-4 shrink-0 text-slate-400" aria-hidden="true" />
        <h2 id={headingId} className="text-sm font-semibold text-slate-900">
          {title}
        </h2>
        {aside && <div className="ml-auto text-xs text-slate-500">{aside}</div>}
      </div>
      <div className="px-4 py-4 sm:px-5">{children}</div>
    </section>
  );
}
