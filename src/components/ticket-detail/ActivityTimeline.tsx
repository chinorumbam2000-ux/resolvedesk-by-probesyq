import {
  ArrowRightLeft,
  CircleCheckBig,
  ClipboardCheck,
  CornerUpRight,
  FileCheck2,
  FilePlus2,
  Flag,
  History,
  Lock,
  NotebookPen,
  UserCheck,
  type LucideIcon,
} from 'lucide-react';
import type { ActivityEventType, Analyst, ActivityEvent } from '../../types/ticket';
import { formatDateTimeLong, formatTime } from '../../utils/format';
import { describePerson, eventLabel, groupEventsByDay, shouldShowActor } from '../../utils/ticketDetail';
import { DetailSection } from './DetailSection';

/** Icon and marker style per event type. Every marker also has a text label. */
const eventStyles: Record<ActivityEventType, { icon: LucideIcon; marker: string }> = {
  created: { icon: FilePlus2, marker: 'bg-blue-50 text-blue-700 ring-blue-200' },
  assigned: { icon: UserCheck, marker: 'bg-white text-slate-500 ring-slate-200' },
  status_changed: { icon: ArrowRightLeft, marker: 'bg-white text-slate-500 ring-slate-200' },
  priority_changed: { icon: Flag, marker: 'bg-orange-50 text-orange-700 ring-orange-200' },
  note_added: { icon: NotebookPen, marker: 'bg-white text-slate-500 ring-slate-200' },
  escalated: { icon: CornerUpRight, marker: 'bg-violet-50 text-violet-700 ring-violet-200' },
  resolution_added: { icon: FileCheck2, marker: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
  validation_completed: { icon: ClipboardCheck, marker: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
  resolved: { icon: CircleCheckBig, marker: 'bg-emerald-600 text-white ring-emerald-600' },
  closed: { icon: Lock, marker: 'bg-slate-700 text-white ring-slate-700' },
};

function TimelineEntry({ event, analysts, isLast }: { event: ActivityEvent; analysts: Analyst[]; isLast: boolean }) {
  const { icon: Icon, marker } = eventStyles[event.type];
  return (
    <li className="relative flex gap-3 pb-5 last:pb-0">
      {!isLast && <span className="absolute top-8 bottom-0 left-[15px] w-px bg-slate-200" aria-hidden="true" />}
      <span className={`relative flex size-8 shrink-0 items-center justify-center rounded-full ring-1 ${marker}`}>
        <Icon className="size-4" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1 pt-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <p className="text-sm font-semibold text-slate-900">{eventLabel(event)}</p>
          <time
            dateTime={event.timestamp}
            title={formatDateTimeLong(event.timestamp)}
            className="text-xs text-slate-500 tabular-nums"
          >
            {formatTime(event.timestamp)} ET
          </time>
        </div>
        <p className="mt-0.5 text-sm break-words text-slate-700">{event.message}</p>
        {shouldShowActor(event) && (
          <p className="mt-0.5 text-xs text-slate-500">by {describePerson(event.actor, analysts)}</p>
        )}
      </div>
    </li>
  );
}

/** Complete chronological support history, grouped by facility calendar day. */
export function ActivityTimeline({ events, analysts }: { events: ActivityEvent[]; analysts: Analyst[] }) {
  const days = groupEventsByDay(events);

  return (
    <DetailSection title="Activity Timeline" icon={History} aside={`${events.length} ${events.length === 1 ? 'event' : 'events'}`}>
      <div className="space-y-6">
        {days.map((day) => (
          <div key={day.key}>
            <h3 className="mb-3 text-xs font-semibold tracking-wide text-slate-500 uppercase">
              <time dateTime={day.key}>{day.label}</time>
            </h3>
            <ol>
              {day.events.map((event, index) => (
                <TimelineEntry
                  key={event.id}
                  event={event}
                  analysts={analysts}
                  isLast={index === day.events.length - 1}
                />
              ))}
            </ol>
          </div>
        ))}
      </div>
    </DetailSection>
  );
}
