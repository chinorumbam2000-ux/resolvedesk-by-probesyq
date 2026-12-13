import { useState, type FormEvent } from 'react';
import { CircleAlert, LoaderCircle } from 'lucide-react';
import type { AuthUser } from '../../auth/permissions';
import { rememberSession, SIGN_IN_PATH } from '../../auth/session';
import { SIGN_IN_LIMITS } from '../../services/apiContract';
import { ticketService } from '../../services/ticketService';
import { FieldError } from '../form/FormField';
import { controlClass } from '../form/controlClass';
import { Dialog } from '../ui/Dialog';

/**
 * Shown when a change could not be saved because the session had ended. The
 * user signs in again here, on top of the open form, so nothing they typed is
 * lost; they then submit the form again.
 */
export function ReauthDialog({ user, onClose }: { user: AuthUser; onClose: () => void }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (submitting) return;
    setFailure(null);
    if (!password) {
      setError('Enter your password.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const result = await ticketService.signIn(user.email, password);
      if (result.ok && result.user.id === user.id) {
        rememberSession(result.user);
        onClose();
        return;
      }
      if (result.ok) {
        // Not the same account: start over as that user.
        window.location.replace('/');
        return;
      }
      setFailure(result.message);
    } catch {
      setFailure('Sign-in is temporarily unavailable. Please try again.');
    }
    setPassword('');
    setSubmitting(false);
  };

  return (
    <Dialog
      title="Sign in again"
      description={
        <>
          Your session has ended, so your change was not saved. Sign in as{' '}
          <span className="font-medium text-slate-800">{user.displayName}</span> to continue; the form keeps what you
          entered.
        </>
      }
      onClose={onClose}
    >
      <form noValidate onSubmit={handleSubmit} aria-label="Sign in again">
        <div className="space-y-4 px-4 py-5 sm:px-6">
          <div role="alert" className="empty:hidden">
            {failure && (
              <p className="flex items-start gap-2 rounded-md border border-rose-300 bg-rose-50 px-3 py-2.5 text-sm text-rose-800">
                <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                {failure}
              </p>
            )}
          </div>
          <div>
            <p className="text-sm text-slate-600">
              Email <span className="ml-1 font-mono text-[13px] break-all text-slate-800">{user.email}</span>
            </p>
          </div>
          <div>
            <label htmlFor="reauth-password" className="block text-sm font-medium text-slate-800">
              Password
            </label>
            <input
              id="reauth-password"
              type="password"
              autoComplete="current-password"
              maxLength={SIGN_IN_LIMITS.password}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? 'reauth-password-error' : undefined}
              className={controlClass(Boolean(error), 'mt-1.5 h-10')}
            />
            {error && <FieldError id="reauth-password-error" message={error} />}
          </div>
          <p className="text-xs text-slate-500">
            Not {user.displayName}?{' '}
            <a href={SIGN_IN_PATH} className="font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900">
              Sign in with a different account
            </a>{' '}
            (unsaved entries on this page will be lost).
          </p>
        </div>
        <div className="flex flex-col-reverse gap-2 border-t border-slate-200 bg-slate-50 px-4 py-3 sm:flex-row sm:justify-end sm:px-6">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-10 items-center justify-center rounded-md border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            Not now
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-md bg-blue-700 px-4 text-sm font-semibold text-white shadow-xs hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-wait disabled:opacity-80"
          >
            {submitting && <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />}
            {submitting ? 'Signing in…' : 'Sign in'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
