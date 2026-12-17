import { useEffect, useState } from 'react';
import { Link, useLocation, useRevalidator } from 'react-router';
import { ExternalLink, RotateCcw, Route } from 'lucide-react';
import { can, type AuthUser } from '../auth/permissions';
import { RECRUITER_DEMO_NOTICE, REPOSITORY_URL } from '../config/app';
import { demoTicketService } from './demoTicketService';
import { GUIDED_PATH } from './simulations/definitions';

const linkClass =
  'inline-flex items-center gap-1 rounded-sm font-medium text-blue-700 hover:text-blue-800 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600';

/**
 * The recruiter demo's compact banner above every page: the persistent
 * synthetic-data label, the guided incidents, Reset Demo and the source link.
 * The entry page explains the demo once; Switch role is in the top bar.
 */
export function DemoBanner({ user }: { user: AuthUser }) {
  const { pathname } = useLocation();
  const revalidator = useRevalidator();
  const [status, setStatus] = useState('');
  const supportTeam = can(user, 'ticket:view_all');

  useEffect(() => {
    if (!status) return;
    const timer = window.setTimeout(() => setStatus(''), 6000);
    return () => window.clearTimeout(timer);
  }, [status]);

  const reset = async () => {
    demoTicketService().reset();
    await revalidator.revalidate();
    setStatus('Demo data reset to the original synthetic dataset. Guided incidents start again.');
  };

  return (
    <section aria-label="Recruiter demo" className="mb-6 rounded-lg border border-blue-200 bg-blue-50/60 px-4 py-3 text-sm">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span className="inline-flex shrink-0 items-center rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold text-blue-800 ring-1 ring-blue-600/20 ring-inset">
          {RECRUITER_DEMO_NOTICE.title}
        </span>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 sm:ml-auto">
          {supportTeam && pathname !== GUIDED_PATH && (
            <Link to={GUIDED_PATH} className={linkClass}>
              <Route className="size-3.5" aria-hidden="true" />
              Try a guided incident
            </Link>
          )}
          <button type="button" onClick={() => void reset()} className={linkClass}>
            <RotateCcw className="size-3.5" aria-hidden="true" />
            Reset Demo
          </button>
          <a href={REPOSITORY_URL} target="_blank" rel="noopener noreferrer" className={linkClass}>
            View Source
            <ExternalLink className="size-3.5" aria-hidden="true" />
            <span className="sr-only">(opens in a new tab)</span>
          </a>
        </div>
      </div>
      <p role="status" className={status ? 'mt-2 font-medium text-blue-900' : 'sr-only'}>
        {status}
      </p>
    </section>
  );
}
