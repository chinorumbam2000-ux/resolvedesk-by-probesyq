import { useRef, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { CircleAlert, Info, LoaderCircle, LogIn } from 'lucide-react';
import { homePathFor } from '../auth/permissions';
import { rememberSession, safeNextPath } from '../auth/session';
import { FieldError } from '../components/form/FormField';
import { controlClass } from '../components/form/controlClass';
import { BrandMark } from '../components/layout/BrandLockup';
import { DemoNotice } from '../components/layout/DemoNotice';
import { APP_NAME, APP_SUBTITLE, APP_VENDOR } from '../config/app';
import { SIGN_IN_LIMITS } from '../services/apiContract';
import { ticketService } from '../services/ticketService';

const REASONS: Record<string, string> = {
  expired: 'Your session has ended. Sign in again to continue.',
  'signed-out': 'You have signed out.',
};

/** Synthetic demo sign-in names (the password is chosen during local setup; see the README). */
const DEMO_ACCOUNTS = [
  { role: 'Application Analyst', email: 'tadiwa.chimukoko@resolvedesk.example' },
  { role: 'Requester', email: 'tatenda.mhlanga@resolvedesk.example' },
  { role: 'Support Administrator', email: 'admin@resolvedesk.example' },
];

/**
 * Sign in to ResolveDesk. The password is sent once to the API, which starts a
 * server-side session (HttpOnly cookie); nothing is stored in the browser.
 */
export function SignInPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const failureRef = useRef<HTMLDivElement>(null);

  const reason = REASONS[params.get('reason') ?? ''];
  const next = safeNextPath(params.get('next'));

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    const missing = {
      email: email.trim() ? undefined : 'Enter your email address.',
      password: password ? undefined : 'Enter your password.',
    };
    setErrors(missing);
    setFailure(null);
    if (missing.email || missing.password) {
      (missing.email ? emailRef : passwordRef).current?.focus();
      return;
    }

    setSubmitting(true);
    try {
      const result = await ticketService.signIn(email.trim(), password);
      if (result.ok) {
        rememberSession(result.user);
        await navigate(next ?? homePathFor(result.user), { replace: true });
        return;
      }
      setFailure(result.message);
    } catch {
      setFailure('Sign-in is temporarily unavailable. Please try again.');
    }
    setPassword('');
    setSubmitting(false);
    requestAnimationFrame(() => failureRef.current?.focus());
  };

  return (
    <div className="flex min-h-dvh flex-col bg-slate-50">
      <title>{`Sign in · ${APP_NAME}`}</title>
      <main id="main-content" className="flex flex-1 items-start justify-center px-4 py-10 sm:items-center sm:py-12">
        <div className="w-full max-w-md">
          <div className="flex items-center gap-3">
            <BrandMark className="size-10" />
            <div className="leading-tight">
              <p className="text-lg font-semibold tracking-tight text-slate-900">
                {APP_NAME} <span className="font-medium text-slate-500">by {APP_VENDOR}</span>
              </p>
              <p className="text-xs font-medium text-slate-500">{APP_SUBTITLE}</p>
            </div>
          </div>

          <section aria-labelledby="sign-in-title" className="mt-6 rounded-lg border border-slate-200 bg-white p-5 shadow-xs sm:p-7">
            <h1 id="sign-in-title" className="text-xl font-semibold tracking-tight text-slate-900">
              Sign in to {APP_NAME}
            </h1>
            <p className="mt-1 text-sm text-slate-600">Use your ResolveDesk account.</p>

            {reason && !failure && (
              <p role="status" className="mt-4 flex items-start gap-2 rounded-md border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-900">
                <Info className="mt-0.5 size-4 shrink-0 text-blue-700" aria-hidden="true" />
                {reason}
              </p>
            )}

            {failure && (
              <div
                ref={failureRef}
                tabIndex={-1}
                role="alert"
                className="mt-4 flex items-start gap-2 rounded-md border border-rose-300 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-800 focus:outline-none"
              >
                <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                {failure}
              </div>
            )}

            <form noValidate onSubmit={handleSubmit} aria-label="Sign in" className="mt-5 space-y-4">
              <div>
                <label htmlFor="sign-in-email" className="block text-sm font-medium text-slate-800">
                  Email
                </label>
                <input
                  ref={emailRef}
                  id="sign-in-email"
                  name="email"
                  type="email"
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  maxLength={SIGN_IN_LIMITS.email}
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  aria-invalid={errors.email ? true : undefined}
                  aria-describedby={errors.email ? 'sign-in-email-error' : undefined}
                  className={controlClass(Boolean(errors.email), 'mt-1.5 h-10')}
                />
                {errors.email && <FieldError id="sign-in-email-error" message={errors.email} />}
              </div>

              <div>
                <label htmlFor="sign-in-password" className="block text-sm font-medium text-slate-800">
                  Password
                </label>
                <input
                  ref={passwordRef}
                  id="sign-in-password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  maxLength={SIGN_IN_LIMITS.password}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  aria-invalid={errors.password ? true : undefined}
                  aria-describedby={errors.password ? 'sign-in-password-error' : undefined}
                  className={controlClass(Boolean(errors.password), 'mt-1.5 h-10')}
                />
                {errors.password && <FieldError id="sign-in-password-error" message={errors.password} />}
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-md bg-blue-700 px-4 text-sm font-semibold text-white shadow-xs hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:opacity-70"
              >
                {submitting ? (
                  <LoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden="true" />
                ) : (
                  <LogIn className="size-4" aria-hidden="true" />
                )}
                {submitting ? 'Signing in…' : 'Sign in'}
              </button>
            </form>
          </section>

          <details className="mt-4 rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600 open:pb-4">
            <summary className="cursor-pointer font-medium text-slate-700 marker:text-slate-400">Demo accounts</summary>
            <p className="mt-2">
              These synthetic accounts exist only in this demonstration. Their password is chosen during local setup
              (see the README).
            </p>
            <dl className="mt-3 space-y-2">
              {DEMO_ACCOUNTS.map((account) => (
                <div key={account.email}>
                  <dt className="text-xs font-medium text-slate-500">{account.role}</dt>
                  <dd className="font-mono text-[13px] break-all text-slate-800">{account.email}</dd>
                </div>
              ))}
            </dl>
          </details>

          <div className="mt-4">
            <DemoNotice />
          </div>
        </div>
      </main>
    </div>
  );
}
