import { useState } from 'react';
import { Link, useLoaderData, useNavigate } from 'react-router';
import { ArrowRight, CheckCircle2, CircleDashed, LoaderCircle, PlayCircle } from 'lucide-react';
import { PageHeader } from '../../components/ui/PageHeader';
import { APP_NAME } from '../../config/app';
import { demoTicketService } from '../demoTicketService';
import { GUIDED_SUMMARY } from './definitions';
import type { guidedIncidentsLoader } from './guidedIncidentsLoader';
import { SIMULATION_STATUS_LABELS, type SimulationStatus } from './progress';

const STATUS_STYLE: Record<SimulationStatus, { icon: typeof CircleDashed; className: string }> = {
  not_started: { icon: CircleDashed, className: 'bg-slate-100 text-slate-700 ring-slate-500/20' },
  in_progress: { icon: PlayCircle, className: 'bg-blue-50 text-blue-800 ring-blue-600/20' },
  completed: { icon: CheckCircle2, className: 'bg-emerald-50 text-emerald-800 ring-emerald-600/20' },
};

const primaryButton =
  'inline-flex h-9 items-center justify-center gap-1.5 rounded-md bg-blue-700 px-3 text-sm font-medium text-white hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:opacity-70';
const secondaryButton =
  'inline-flex h-9 items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:opacity-70';

/**
 * The guided incident selector. Each simulation replays a seeded laboratory
 * ticket from the point it was reported; the visitor works it with the normal
 * ticket actions. Progress lasts for this page session (Reset Demo clears it).
 */
export function GuidedIncidentsPage() {
  const { simulations, canWork } = useLoaderData<typeof guidedIncidentsLoader>();
  const navigate = useNavigate();
  const [starting, setStarting] = useState<string | null>(null);

  const start = async (ticketId: string) => {
    setStarting(ticketId);
    demoTicketService().startSimulation(ticketId);
    await navigate(`/tickets/${ticketId}`);
  };

  return (
    <>
      <title>{`Guided incidents · ${APP_NAME}`}</title>
      <PageHeader title="Guided incidents" description={GUIDED_SUMMARY} />
      <p className="mt-3 max-w-3xl text-sm text-slate-600">
        Each incident is synthetic. ResolveDesk records and manages the investigation; the analyzers, LIS, interface engine
        and EHR are separate systems, and fixes in them are made by the team that owns them.
      </p>

      <ul className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-2" aria-label="Guided incidents">
        {simulations.map(({ definition: d, status }) => {
          const style = STATUS_STYLE[status];
          const StatusIcon = style.icon;
          const titleId = `guided-${d.ticketId}`;
          return (
            <li key={d.ticketId} aria-labelledby={titleId} className="flex flex-col rounded-lg border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex items-start justify-between gap-3">
                <h2 id={titleId} className="text-sm font-semibold text-slate-900">
                  <span className="font-mono text-blue-700">{d.ticketId}</span> · {d.title}
                </h2>
                <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${style.className}`}>
                  <StatusIcon className="size-3.5" aria-hidden="true" />
                  {SIMULATION_STATUS_LABELS[status]}
                </span>
              </div>
              <p className="mt-1 text-sm text-slate-700">
                {d.department} · {d.systems.join(' → ')}
              </p>
              <p className="mt-1 text-sm text-slate-600">Focus: {d.focus}</p>
              <div className="mt-4 flex flex-wrap gap-2 pt-1">
                {status === 'not_started' && canWork && (
                  <button type="button" className={primaryButton} disabled={starting !== null} onClick={() => void start(d.ticketId)}>
                    {starting === d.ticketId && <LoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden="true" />}
                    Start <span className="sr-only">{d.ticketId}</span>
                  </button>
                )}
                {status !== 'not_started' && (
                  <Link to={`/tickets/${d.ticketId}`} className={status === 'in_progress' ? primaryButton : secondaryButton}>
                    {status === 'in_progress' ? 'Continue' : 'Review'} <span className="sr-only">{d.ticketId}</span>
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </Link>
                )}
                {status === 'completed' && canWork && (
                  <button type="button" className={secondaryButton} disabled={starting !== null} onClick={() => void start(d.ticketId)}>
                    Start again <span className="sr-only">{d.ticketId}</span>
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
