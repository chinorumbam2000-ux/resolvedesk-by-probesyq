import { PRIORITY_DEFINITIONS, type TicketPriority } from '../../types/ticket';

const priorityStyles: Record<TicketPriority, { badge: string; bars: string; level: number }> = {
  Critical: { badge: 'bg-red-600 text-white ring-red-700', bars: 'bg-white', level: 4 },
  High: { badge: 'bg-orange-50 text-orange-800 ring-orange-600/25', bars: 'bg-orange-600', level: 3 },
  Medium: { badge: 'bg-yellow-50 text-yellow-800 ring-yellow-600/30', bars: 'bg-yellow-600', level: 2 },
  Low: { badge: 'bg-slate-50 text-slate-700 ring-slate-500/20', bars: 'bg-slate-500', level: 1 },
};

/** Priority label with a 4-step signal indicator, so priority never relies on color alone. */
export function PriorityBadge({ priority }: { priority: TicketPriority }) {
  const style = priorityStyles[priority];
  return (
    <span
      title={PRIORITY_DEFINITIONS[priority]}
      className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset ${style.badge}`}
    >
      <span className="flex h-2.5 items-end gap-px" aria-hidden="true">
        {[1, 2, 3, 4].map((step) => (
          <span
            key={step}
            className={`w-[3px] rounded-[1px] ${step <= style.level ? style.bars : `${style.bars} opacity-25`}`}
            style={{ height: `${25 * step}%` }}
          />
        ))}
      </span>
      {priority}
    </span>
  );
}
