import { useRouteError } from 'react-router';
import { CloudOff, TriangleAlert } from 'lucide-react';
import { APP_NAME } from '../config/app';
import { TicketServiceUnavailableError, UNAVAILABLE_MESSAGE } from '../services/ticketErrors';

/**
 * Last-resort fallback for an error outside any page (pages have their own
 * error display inside the application shell), for example when the service
 * cannot be reached to check who is signed in. Technical details are never
 * shown to the user.
 */
export function RouteErrorPage() {
  const unavailable = useRouteError() instanceof TicketServiceUnavailableError;
  const Icon = unavailable ? CloudOff : TriangleAlert;
  return (
    <main className="flex min-h-dvh items-center justify-center bg-slate-50 p-6">
      <title>{`${unavailable ? 'Unavailable' : 'Error'} · ${APP_NAME}`}</title>
      <div role="alert" className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-6 text-center shadow-xs">
        <Icon className={`mx-auto size-6 ${unavailable ? 'text-amber-700' : 'text-red-600'}`} aria-hidden="true" />
        <h1 className="mt-3 text-base font-semibold text-slate-900">{unavailable ? `${APP_NAME} is unavailable` : 'Something went wrong'}</h1>
        <p className="mt-2 text-sm text-slate-600">
          {unavailable ? UNAVAILABLE_MESSAGE : `${APP_NAME} could not display this page. Please try again.`}
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-5 inline-block rounded-sm text-sm font-medium text-blue-700 hover:text-blue-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
        >
          Try again
        </button>
      </div>
    </main>
  );
}
