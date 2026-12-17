import { useState } from 'react';
import { Link, useRevalidator } from 'react-router';
import { ArrowRight, CheckCircle2, Circle, CircleDot, ClipboardCheck, LoaderCircle, Route, Search, Send } from 'lucide-react';
import { can, type AuthUser } from '../../auth/permissions';
import type { Ticket } from '../../types/ticket';
import { formatDateTime } from '../../utils/format';
import { demoTicketService } from '../demoTicketService';
import { GUIDED_PATH, type EvidenceItem } from './definitions';
import { SIMULATION_STATUS_LABELS, type SimulationView } from './progress';

const primaryButton =
  'inline-flex h-9 items-center justify-center gap-1.5 rounded-md bg-blue-700 px-3 text-sm font-medium text-white hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:opacity-70';
const quietButton =
  'inline-flex items-center gap-1 rounded-sm text-sm font-medium text-blue-700 hover:text-blue-800 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:opacity-70';

/** Starts, restarts or advances the simulation, then reloads the page's data. */
function useSimulationCommand(ticketId: string) {
  const revalidator = useRevalidator();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = async (command: 'start' | 'advance') => {
    setBusy(true);
    setError('');
    try {
      const service = demoTicketService();
      if (command === 'start') service.startSimulation(ticketId);
      else service.advanceSimulation(ticketId);
      await revalidator.revalidate();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That step could not be taken.');
    } finally {
      setBusy(false);
    }
  };
  return { run, busy, error };
}

function EvidenceCard({ item, tone = 'slate' }: { item: EvidenceItem; tone?: 'slate' | 'emerald' }) {
  const ring = tone === 'emerald' ? 'border-emerald-200 bg-emerald-50/60' : 'border-slate-200 bg-slate-50';
  return (
    <li className={`rounded-md border px-3 py-2.5 ${ring}`}>
      <p className="text-xs font-semibold tracking-wide text-slate-600 uppercase">{item.source}</p>
      <p className="mt-1 text-sm text-slate-900">{item.finding}</p>
      <p className="mt-1.5 text-sm text-slate-700">
        <span className="font-medium text-slate-900">What this tells you: </span>
        {item.meaning}
      </p>
    </li>
  );
}

/** The steps, with the current one's guidance. */
function StepList({ view }: { view: SimulationView }) {
  return (
    <ol className="space-y-2" aria-label="Simulation steps">
      {view.tasks.map((task, i) => {
        const current = view.current?.id === task.id;
        const Icon = task.done ? CheckCircle2 : current ? CircleDot : Circle;
        return (
          <li key={task.id} aria-current={current ? 'step' : undefined} className="flex gap-2">
            <Icon
              className={`mt-0.5 size-4 shrink-0 ${task.done ? 'text-emerald-600' : current ? 'text-blue-700' : 'text-slate-300'}`}
              aria-hidden="true"
            />
            <div className="min-w-0">
              <p className={`text-sm ${current ? 'font-semibold text-slate-900' : task.done ? 'text-slate-600' : 'text-slate-500'}`}>
                {i + 1}. {task.label}
                <span className="sr-only">{task.done ? ' (done)' : current ? ' (current step)' : ''}</span>
              </p>
              {current && <p className="mt-0.5 text-sm text-slate-700">{task.guidance}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** Shown when the escalation step is reached: why another team, what to hand off, and who stays responsible. */
function EscalationBrief({ view }: { view: SimulationView }) {
  const escalation = view.definition.escalation;
  if (!escalation || view.current?.id !== 'escalate') return null;
  return (
    <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm">
      <p className="flex items-center gap-1.5 font-semibold text-amber-900">
        <Send className="size-4" aria-hidden="true" />
        Escalate to {escalation.destination}
      </p>
      <dl className="mt-1.5 space-y-1.5 text-slate-800">
        <div>
          <dt className="inline font-medium">Why: </dt>
          <dd className="inline">{escalation.why}</dd>
        </div>
        <div>
          <dt className="inline font-medium">Hand off: </dt>
          <dd className="inline">{escalation.handoff}</dd>
        </div>
        <div>
          <dt className="inline font-medium">Your responsibility: </dt>
          <dd className="inline">{escalation.ownership}</dd>
        </div>
      </dl>
    </div>
  );
}

/** Concise case summary once the ticket is closed and the department has recovered. */
function CaseSummary({ view }: { view: SimulationView }) {
  const d = view.definition;
  const rows: [string, string][] = [
    ['Workflow affected', d.impact.workflow],
    ['Department', d.department],
    ['Escalation', d.escalation ? `${d.escalation.destination}: ${d.escalation.why}` : `None needed. ${d.noEscalation ?? ''}`.trim()],
    ['Root cause', d.reference.rootCause],
    ['Corrective action', d.reference.correctiveAction],
    ['Validation', d.reference.validation],
    ['Operational recovery', d.recovery.finding],
  ];
  return (
    <div className="rounded-md border border-emerald-200 bg-emerald-50/60 px-4 py-3">
      <h3 className="flex items-center gap-1.5 text-sm font-semibold text-emerald-900">
        <ClipboardCheck className="size-4" aria-hidden="true" />
        Case summary
      </h3>
      <dl className="mt-2 grid grid-cols-1 gap-x-6 gap-y-2 text-sm md:grid-cols-[11rem_minmax(0,1fr)]">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="font-medium text-slate-700">{label}</dt>
            <dd className="text-slate-900">{value}</dd>
          </div>
        ))}
        <dt className="font-medium text-slate-700">Status progression</dt>
        <dd>
          <ol className="flex flex-wrap gap-x-2 gap-y-1 text-slate-900">
            {view.progression.map((p, i) => (
              <li key={`${p.at}-${i}`} className="whitespace-nowrap">
                {i > 0 && <span aria-hidden="true">→ </span>}
                {p.to} <span className="text-slate-500">({formatDateTime(p.at)})</span>
              </li>
            ))}
          </ol>
        </dd>
      </dl>
      <p className="mt-3 text-sm text-slate-600">
        The case summary gives the reference answer. Your own notes, escalation, resolution and validation are recorded in the
        sections below and in the Activity Timeline.
      </p>
    </div>
  );
}

/**
 * The guided simulation on a ticket's workspace (recruiter demo only). The
 * ticket's own sections hold what the analyst records; this panel holds what
 * only the simulation knows: the steps, the evidence revealed so far, the
 * escalation hand-off, and the department's recovery.
 */
export function GuidedSimulationPanel({ ticket, user }: { ticket: Ticket; user: AuthUser }) {
  const simulation = demoTicketService().getSimulation(ticket.id);
  const { run, busy, error } = useSimulationCommand(ticket.id);
  if (!simulation) return null;
  const { definition: d, view } = simulation;
  const canWork = can(user, 'ticket:add_note');

  if (!view) {
    return (
      <section aria-labelledby="guided-sim-title" className="mt-6 rounded-lg border border-blue-200 bg-blue-50/60 px-4 py-3 text-sm">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="min-w-0">
            <h2 id="guided-sim-title" className="flex items-center gap-1.5 font-semibold text-blue-900">
              <Route className="size-4" aria-hidden="true" />
              Guided incident available
            </h2>
            <p className="mt-0.5 text-slate-700">
              Replay this incident from when it was reported and work it yourself. Focus: {d.focus.charAt(0).toLowerCase() + d.focus.slice(1)}.
            </p>
          </div>
          {canWork && (
            <button type="button" className={`${primaryButton} sm:ml-auto`} disabled={busy} onClick={() => void run('start')}>
              {busy && <LoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden="true" />}
              Start guided incident
            </button>
          )}
        </div>
        {error && (
          <p role="alert" className="mt-2 font-medium text-rose-800">
            {error}
          </p>
        )}
      </section>
    );
  }

  const completed = view.status === 'completed';
  return (
    <section aria-labelledby="guided-sim-title" className="mt-6 rounded-lg border border-blue-200 bg-white shadow-xs">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-blue-100 bg-blue-50/60 px-4 py-3 sm:px-5">
        <Route className="size-4 shrink-0 text-blue-700" aria-hidden="true" />
        <h2 id="guided-sim-title" className="text-sm font-semibold text-slate-900">
          Guided incident · {SIMULATION_STATUS_LABELS[view.status]}
        </h2>
        <p className="text-sm text-slate-600">
          {d.department} · {d.systems.join(' → ')}
        </p>
        <div className="flex items-center gap-4 sm:ml-auto">
          {canWork && (
            <button type="button" className={quietButton} disabled={busy} onClick={() => void run('start')}>
              Start again
            </button>
          )}
          <Link to={GUIDED_PATH} className={quietButton}>
            All guided incidents
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 px-4 py-4 sm:px-5 xl:grid-cols-[18rem_minmax(0,1fr)]">
        <div>
          <h3 className="mb-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">Steps</h3>
          <StepList view={view} />
        </div>

        <div className="min-w-0 space-y-3">
          {completed ? (
            <CaseSummary view={view} />
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Available evidence</h3>
                <span className="text-xs text-slate-500">
                  {view.evidence.length} of {d.evidence.length} checks
                </span>
              </div>
              {view.evidence.length === 0 && (
                <p className="text-sm text-slate-600">
                  No checks yet. Start where the problem was reported, then follow the path the data takes: {d.systems.join(' → ')}.
                </p>
              )}
              <ol className="space-y-2" aria-label="Evidence found">
                {view.evidence.map((item) => (
                  <EvidenceCard key={item.action} item={item} />
                ))}
                {view.correction && <EvidenceCard item={view.correction} />}
                {view.recovery && <EvidenceCard item={view.recovery} tone="emerald" />}
              </ol>
              <EscalationBrief view={view} />
              {view.nextReveal && canWork && (
                <button type="button" className={primaryButton} disabled={busy} onClick={() => void run('advance')}>
                  {busy ? <LoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden="true" /> : <Search className="size-4" aria-hidden="true" />}
                  {view.nextReveal}
                </button>
              )}
              {error && (
                <p role="alert" className="text-sm font-medium text-rose-800">
                  {error}
                </p>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  );
}

/**
 * The department's current state during a started simulation, shown inside
 * the ticket's Clinical & Operational Impact section (which keeps the impact
 * and workaround as recorded at intake).
 */
export function GuidedImpactStatus({ ticketId }: { ticketId: string }) {
  const view = demoTicketService().getSimulation(ticketId)?.view;
  if (!view) return null;
  const { impact, definition: d } = view;
  const tone =
    impact.state === 'restored'
      ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
      : impact.state === 'recovering'
        ? 'border-blue-200 bg-blue-50 text-blue-900'
        : impact.state === 'stabilized'
          ? 'border-amber-200 bg-amber-50 text-amber-900'
          : 'border-rose-200 bg-rose-50 text-rose-900';
  return (
    <div className={`mb-4 rounded-md border px-3 py-2.5 ${tone}`} aria-live="polite" data-testid="guided-impact">
      <p className="text-xs font-semibold tracking-wide uppercase">
        Department now: {impact.label}
      </p>
      <dl className="mt-1.5 grid grid-cols-1 gap-x-4 gap-y-1 text-sm text-slate-800 sm:grid-cols-[9rem_minmax(0,1fr)]">
        <dt className="font-medium">Affected workflow</dt>
        <dd>{d.impact.workflow}</dd>
        <dt className="font-medium">Current state</dt>
        <dd>{impact.stage.disruption}</dd>
        <dt className="font-medium">Backlog</dt>
        <dd>{impact.stage.backlog}</dd>
        <dt className="font-medium">Workaround</dt>
        <dd>{impact.workaroundActive ? 'In use' : 'Ended'}</dd>
      </dl>
    </div>
  );
}
