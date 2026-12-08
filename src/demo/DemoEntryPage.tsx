import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { ArrowRight, ExternalLink, Headset, LoaderCircle, Route, ShieldCheck, UserRound } from 'lucide-react';
import { DEMO_ACCOUNTS } from '../data/demoAccounts';
import { homePathFor, ROLE_LABELS, type UserRole } from '../auth/permissions';
import { rememberSession, safeNextPath } from '../auth/session';
import { BrandMark } from '../components/layout/BrandLockup';
import { DemoNotice } from '../components/layout/DemoNotice';
import { APP_NAME, APP_SUBTITLE, APP_VENDOR, RECRUITER_DEMO_NOTICE, REPOSITORY_URL } from '../config/app';
import { DEMO_PERSONAS, demoTicketService } from './demoTicketService';
import { GUIDED_INCIDENT, GUIDED_INCIDENT_START } from './guidedIncident';

const ROLE_CHOICES: { role: UserRole; description: string; icon: typeof Headset }[] = [
  {
    role: 'analyst',
    description: 'Explore ticket triage, investigation, escalation, root-cause documentation and validation.',
    icon: Headset,
  },
  {
    role: 'requester',
    description: 'See how a healthcare employee submits and follows a support issue.',
    icon: UserRound,
  },
  {
    role: 'admin',
    description: 'View the operational experience plus user visibility.',
    icon: ShieldCheck,
  },
];

const persona = (role: UserRole) => DEMO_ACCOUNTS.find((a) => a.id === DEMO_PERSONAS[role])!;

const FULL_STACK = [
  'PostgreSQL persistence',
  'a Fastify API',
  'authentication',
  'server-side sessions',
  'role-based access control (RBAC)',
  'transactional workflow actions',
  'concurrency protection',
];

/**
 * The recruiter demo's entry page, in place of signing in: choose a role and
 * explore the synthetic dataset as that role's persona. Nothing is sent
 * anywhere; the full application's sign-in, sessions and API are in the
 * source repository.
 */
export function DemoEntryPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = safeNextPath(params.get('next'));
  const [busy, setBusy] = useState<UserRole | 'guided' | null>(null);

  const explore = async (role: UserRole, path?: string) => {
    setBusy(path ? 'guided' : role);
    const user = await demoTicketService().chooseRole(role);
    rememberSession(user);
    await navigate(path ?? next ?? homePathFor(user), { replace: true });
  };

  return (
    <div className="flex min-h-dvh flex-col bg-slate-50">
      <title>{`Explore ${APP_NAME} · Recruiter Demo`}</title>
      <main id="main-content" className="flex flex-1 justify-center px-4 py-8 sm:py-12">
        <div className="w-full max-w-3xl">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <BrandMark className="size-10" />
              <div className="leading-tight">
                <p className="text-lg font-semibold tracking-tight text-slate-900">
                  {APP_NAME} <span className="font-medium text-slate-500">by {APP_VENDOR}</span>
                </p>
                <p className="text-xs font-medium text-slate-500">{APP_SUBTITLE}</p>
              </div>
            </div>
            <span className="inline-flex items-center rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-800">
              {RECRUITER_DEMO_NOTICE.title}
            </span>
          </div>

          <p className="mt-6 max-w-2xl text-[15px] leading-relaxed text-slate-700">
            A working healthcare support platform developed as part of the ProbeSyQ product ecosystem, currently
            demonstrated with synthetic healthcare support scenarios: intake, triage, investigation, escalation,
            root-cause documentation and validated resolution of EHR, LIS and clinical systems issues.
          </p>

          <section aria-labelledby="explore-title" className="mt-8">
            <h1 id="explore-title" className="text-xl font-semibold tracking-tight text-slate-900">
              Explore {APP_NAME}
            </h1>
            <p className="mt-1 text-sm text-slate-600">Choose a role to see the application as that person.</p>

            <ul className="mt-4 grid gap-3 sm:grid-cols-3">
              {ROLE_CHOICES.map(({ role, description, icon: Icon }) => {
                const account = persona(role);
                return (
                  <li key={role} className="flex">
                    <button
                      type="button"
                      onClick={() => void explore(role)}
                      disabled={busy !== null}
                      aria-label={`Explore as ${ROLE_LABELS[role]}`}
                      aria-describedby={`role-${role}-description role-${role}-persona`}
                      className="group flex w-full flex-col rounded-lg border border-slate-200 bg-white p-4 text-left shadow-xs hover:border-blue-300 hover:bg-blue-50/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:opacity-70"
                    >
                      <span className="flex items-center gap-2 text-[15px] font-semibold text-slate-900">
                        <Icon className="size-[18px] shrink-0 text-blue-700" aria-hidden="true" />
                        {ROLE_LABELS[role]}
                      </span>
                      <span id={`role-${role}-description`} className="mt-2 flex-1 text-sm text-slate-600">
                        {description}
                      </span>
                      <span id={`role-${role}-persona`} className="mt-3 text-xs text-slate-500">
                        As {account.displayName}, {account.jobTitle}
                      </span>
                      <span className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-blue-700 group-hover:text-blue-800">
                        {busy === role ? (
                          <LoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden="true" />
                        ) : (
                          <ArrowRight className="size-4" aria-hidden="true" />
                        )}
                        Explore as {ROLE_LABELS[role]}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <p className="mt-3 text-sm text-slate-600">No account is required. All data in this public demo is synthetic.</p>
          </section>

          <section aria-labelledby="guided-title" className="mt-6 flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <Route className="mt-0.5 size-5 shrink-0 text-slate-500" aria-hidden="true" />
              <div>
                <h2 id="guided-title" className="text-sm font-semibold text-slate-900">
                  Try a guided incident
                </h2>
                <p className="mt-0.5 text-sm text-slate-600">{GUIDED_INCIDENT.summary}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void explore('analyst', GUIDED_INCIDENT_START)}
              disabled={busy !== null}
              className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 self-start rounded-md border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:opacity-70 sm:self-center"
            >
              {busy === 'guided' && <LoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden="true" />}
              View example incident
            </button>
          </section>

          <section aria-labelledby="architecture-title" className="mt-6 rounded-lg border border-slate-200 bg-white p-4 sm:p-5">
            <h2 id="architecture-title" className="text-sm font-semibold text-slate-900">
              Full application architecture
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
              This page is a static build that runs entirely in your browser. The complete implementation includes{' '}
              {FULL_STACK.slice(0, -1).join(', ')} and {FULL_STACK.at(-1)}. The demo applies the same workflow rules and
              role permissions to an in-memory copy of the synthetic dataset.
            </p>
            <a
              href={REPOSITORY_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-blue-700 hover:text-blue-800 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
            >
              View full-stack source on GitHub
              <ExternalLink className="size-3.5" aria-hidden="true" />
              <span className="sr-only">(opens in a new tab)</span>
            </a>
          </section>

          <div className="mt-6">
            <DemoNotice />
          </div>
        </div>
      </main>
    </div>
  );
}
