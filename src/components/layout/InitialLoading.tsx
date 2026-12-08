import { APP_NAME } from '../../config/app';

/**
 * Shown while the first page's data loads from the API. The message fades in
 * only if loading takes more than a moment, so a fast start stays quiet.
 */
export function InitialLoading() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-slate-50" aria-busy="true">
      <p role="status" className="rd-progress-delay text-sm text-slate-500">
        Loading {APP_NAME}…
      </p>
    </div>
  );
}
