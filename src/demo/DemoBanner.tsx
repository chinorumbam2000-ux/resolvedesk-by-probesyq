import { useEffect, useState } from 'react';
import { Link, useLocation, useRevalidator } from 'react-router';
import { ArrowRight, ExternalLink, RotateCcw, Route } from 'lucide-react';
import { can, type AuthUser } from '../auth/permissions';
import { RECRUITER_DEMO_NOTICE, REPOSITORY_URL } from '../config/app';
import { demoTicketService } from './demoTicketService';
import { GUIDED_INCIDENT, GUIDED_INCIDENT_START, guidedStopFor } from './guidedIncident';

const linkClass =
  'inline-flex items-center gap-1 rounded-sm font-medium text-blue-700 hover:text-blue-800 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600';

/** The guide shown on each of the guided incident's tickets. */
function GuidedStopPanel({ pathname }: { pathname: string }) {
  const current = guidedStopFor(pathname);
  if (!current) return null;
  const { stop, index } = current;
  const next = GUIDED_INCIDENT.stops[index + 1];
  const total = GUIDED_INCIDENT.stops.length;

  return (
    <div className="mt-3 border-t border-blue-200/70 pt-3" aria-labelledby="guided-stop-title">
      <p id="guided-stop-title" className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-blue-900 uppercase">
        <Route className="size-3.5" aria-hidden="true" />
        {GUIDED_INCIDENT.title} · Step {index + 1} of {total}
      </p>
      <p className="mt-1 font-medium text-slate-900">{stop.label}</p>
      <p className="mt-1 max-w-4xl text-slate-700">{stop.focus}</p>
      <p className="mt-2">
        {next ? (
          <Link to={`/tickets/${next.ticketId}`} className={linkClass}>
            Next: {next.label} ({next.ticketId})
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        ) : (
          <Link to="/" className={linkClass}>
            Back to the dashboard
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        )}
      </p>
    </div>
  );
}

/**
 * The recruiter demo's banner above every page: what this build is, the
 * guided incident, Reset Demo, and the link to the full-stack source.
 */
export function DemoBanner({ user }: { user: AuthUser }) {
  const { pathname } = useLocation();
  const revalidator = useRevalidator();
  const [status, setStatus] = useState('');
  const supportTeam = can(user, 'ticket:view_all');
  const onGuidedStop = supportTeam && guidedStopFor(pathname) !== null;

  useEffect(() => {
    if (!status) return;
    const timer = window.setTimeout(() => setStatus(''), 6000);
    return () => window.clearTimeout(timer);
  }, [status]);

  const reset = async () => {
    demoTicketService().reset();
    await revalidator.revalidate();
    setStatus('Demo data reset to the original synthetic dataset.');
  };

  return (
    <section aria-label="Recruiter demo" className="mb-6 rounded-lg border border-blue-200 bg-blue-50/60 px-4 py-3 text-sm">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span className="inline-flex shrink-0 items-center rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold text-blue-800 ring-1 ring-blue-600/20 ring-inset">
          {RECRUITER_DEMO_NOTICE.title}
        </span>
        <p className="min-w-0 text-slate-700">Demo-session changes reset when the page is refreshed.</p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 sm:ml-auto">
          {supportTeam && !onGuidedStop && (
            <Link to={GUIDED_INCIDENT_START} className={linkClass}>
              <Route className="size-3.5" aria-hidden="true" />
              Try a guided incident
            </Link>
          )}
          <button type="button" onClick={() => void reset()} className={linkClass}>
            <RotateCcw className="size-3.5" aria-hidden="true" />
            Reset Demo
          </button>
          <a href={REPOSITORY_URL} target="_blank" rel="noopener noreferrer" className={linkClass}>
            View Full Source on GitHub
            <ExternalLink className="size-3.5" aria-hidden="true" />
            <span className="sr-only">(opens in a new tab)</span>
          </a>
        </div>
      </div>
      <p role="status" className={status ? 'mt-2 font-medium text-blue-900' : 'sr-only'}>
        {status}
      </p>
      {onGuidedStop && <GuidedStopPanel pathname={pathname} />}
    </section>
  );
}
