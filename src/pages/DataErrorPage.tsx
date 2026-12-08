import { Link, useRevalidator, useRouteError } from 'react-router';
import { ArrowLeft, CloudOff, Lock, RotateCw, TriangleAlert } from 'lucide-react';
import { APP_NAME } from '../config/app';
import { PermissionDeniedError, TicketServiceUnavailableError, UNAVAILABLE_MESSAGE } from '../services/ticketErrors';

const buttonClass =
  'mt-5 inline-flex min-h-9 items-center gap-1.5 rounded-md bg-blue-700 px-3.5 py-2 text-sm font-medium text-white hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:opacity-70';

/**
 * Shown inside the application shell (navigation stays available) when a
 * page's data could not be loaded, the user's role does not allow the page,
 * or the page failed to display. Never shows technical details (those are in
 * the server log) or the permission rules involved.
 */
export function DataErrorPage() {
  const error = useRouteError();
  if (error instanceof PermissionDeniedError) return <AccessDenied />;
  return <LoadError error={error} />;
}

function AccessDenied() {
  return (
    <>
      <title>{`Access denied · ${APP_NAME}`}</title>
      <section role="alert" aria-labelledby="data-error-title" className="rounded-lg border border-slate-200 bg-white px-6 py-12 text-center">
        <div className="mx-auto flex size-11 items-center justify-center rounded-full bg-slate-100">
          <Lock className="size-5 text-slate-600" aria-hidden="true" />
        </div>
        <h1 id="data-error-title" className="mt-4 text-base font-semibold text-slate-900">
          Access denied
        </h1>
        <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">You do not have permission to view this page.</p>
        <Link
          to="/"
          className="mt-5 inline-flex items-center gap-1.5 rounded-md text-sm font-medium text-blue-700 hover:text-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Go to your home page
        </Link>
      </section>
    </>
  );
}

function LoadError({ error }: { error: unknown }) {
  const revalidator = useRevalidator();
  const unavailable = error instanceof TicketServiceUnavailableError;
  const retrying = revalidator.state === 'loading';

  return (
    <>
      <title>{`${unavailable ? 'Ticket data unavailable' : 'Something went wrong'} · ${APP_NAME}`}</title>
      <section role="alert" aria-labelledby="data-error-title" className="rounded-lg border border-slate-200 bg-white px-6 py-12 text-center">
        <div className="mx-auto flex size-11 items-center justify-center rounded-full bg-amber-50">
          {unavailable ? (
            <CloudOff className="size-5 text-amber-700" aria-hidden="true" />
          ) : (
            <TriangleAlert className="size-5 text-amber-700" aria-hidden="true" />
          )}
        </div>
        <h1 id="data-error-title" className="mt-4 text-base font-semibold text-slate-900">
          {unavailable ? 'Ticket data unavailable' : 'Something went wrong'}
        </h1>
        <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">
          {unavailable ? UNAVAILABLE_MESSAGE : 'This page could not be displayed. Please try again.'}
        </p>
        {unavailable ? (
          <button type="button" className={buttonClass} onClick={() => void revalidator.revalidate()} disabled={retrying}>
            <RotateCw className={`size-4 ${retrying ? 'motion-safe:animate-spin' : ''}`} aria-hidden="true" />
            {retrying ? 'Trying again…' : 'Try again'}
          </button>
        ) : (
          <button type="button" className={buttonClass} onClick={() => window.location.reload()}>
            <RotateCw className="size-4" aria-hidden="true" />
            Reload page
          </button>
        )}
      </section>
    </>
  );
}
