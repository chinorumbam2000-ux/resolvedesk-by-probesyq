import { useEffect, useState } from 'react';
import { Outlet, ScrollRestoration } from 'react-router';
import { X } from 'lucide-react';
import { onSessionEnded } from '../../auth/session';
import { useCurrentUser } from '../../auth/useCurrentUser';
import { IS_DEMO } from '../../config/runtime';
import { DemoBanner } from '../../demo/DemoBanner';
import { ReauthDialog } from './ReauthDialog';
import { Sidebar } from './Sidebar';
import { TopBar } from './TopBar';
import { DemoNotice } from './DemoNotice';
import { NavigationProgress } from './NavigationProgress';

/** The signed-in application: navigation for the user's role, their identity, and the page. */
export function AppShell() {
  const user = useCurrentUser();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [reauthenticate, setReauthenticate] = useState(false);

  // A change failed because the session ended: ask the user to sign in again in place.
  useEffect(() => onSessionEnded(() => setReauthenticate(true)), []);

  useEffect(() => {
    if (!mobileNavOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileNavOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileNavOpen]);

  return (
    <div className="min-h-dvh bg-slate-50">
      <ScrollRestoration />
      <NavigationProgress />
      <a
        href="#main-content"
        className="sr-only z-50 rounded-md bg-white px-4 py-2 text-sm font-medium text-blue-700 shadow focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to main content
      </a>

      {/* Desktop sidebar */}
      <div className="fixed inset-y-0 left-0 z-30 hidden w-64 lg:block">
        <Sidebar user={user} />
      </div>

      {/* Mobile navigation drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-40 lg:hidden" id="mobile-navigation" role="dialog" aria-modal="true" aria-label="Navigation">
          <div className="absolute inset-0 bg-slate-900/40" onClick={() => setMobileNavOpen(false)} aria-hidden="true" />
          <div className="absolute inset-y-0 left-0 w-72 max-w-[85vw] shadow-xl">
            <Sidebar user={user} onNavigate={() => setMobileNavOpen(false)} />
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              aria-label="Close navigation"
              autoFocus
              className="absolute top-4 right-3 rounded-md p-1.5 text-slate-500 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-blue-600"
            >
              <X className="size-5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      <div className="flex min-h-dvh flex-col lg:pl-64">
        <TopBar user={user} onOpenNavigation={() => setMobileNavOpen(true)} navigationOpen={mobileNavOpen} />
        <main id="main-content" tabIndex={-1} className="flex-1 px-4 py-6 focus:outline-none sm:px-6 lg:px-8 lg:py-8">
          <div className="mx-auto max-w-7xl">
            {IS_DEMO && <DemoBanner user={user} />}
            <Outlet />
          </div>
        </main>
        {!IS_DEMO && (
          <footer className="px-4 pb-6 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-7xl">
              <DemoNotice />
            </div>
          </footer>
        )}
      </div>

      {reauthenticate && <ReauthDialog user={user} onClose={() => setReauthenticate(false)} />}
    </div>
  );
}
