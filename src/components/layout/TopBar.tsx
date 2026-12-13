import { useState } from 'react';
import { LoaderCircle, LogOut, Menu } from 'lucide-react';
import type { AuthUser } from '../../auth/permissions';
import { forgetSession, SIGN_IN_PATH } from '../../auth/session';
import { APP_NAME, APP_SUBTITLE, APP_VENDOR } from '../../config/app';
import { IS_DEMO } from '../../config/runtime';
import { SwitchRoleButton } from '../../demo/SwitchRoleButton';
import { ticketService } from '../../services/ticketService';
import { BrandMark } from './BrandLockup';

interface TopBarProps {
  user: AuthUser;
  onOpenNavigation: () => void;
  navigationOpen: boolean;
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

/**
 * Ends the session on the server, then loads the sign-in page fresh, which
 * discards everything the page had in memory.
 */
function SignOutButton() {
  const [state, setState] = useState<'idle' | 'busy' | 'failed'>('idle');

  const signOut = async () => {
    setState('busy');
    try {
      await ticketService.signOut();
    } catch {
      setState('failed');
      return;
    }
    forgetSession();
    window.location.replace(`${SIGN_IN_PATH}?reason=signed-out`);
  };

  const label = state === 'failed' ? 'Sign out failed. Try again' : state === 'busy' ? 'Signing out…' : 'Sign out';
  return (
    <button
      type="button"
      onClick={signOut}
      disabled={state === 'busy'}
      aria-label={label}
      title={state === 'failed' ? 'Sign out failed. Try again.' : undefined}
      className={`inline-flex h-9 items-center gap-1.5 rounded-md border px-2.5 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:opacity-70 ${
        state === 'failed' ? 'border-rose-300 bg-rose-50 text-rose-800' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
      }`}
    >
      {state === 'busy' ? (
        <LoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden="true" />
      ) : (
        <LogOut className="size-4" aria-hidden="true" />
      )}
      <span className="hidden sm:inline">{state === 'failed' ? 'Try again' : 'Sign out'}</span>
    </button>
  );
}

export function TopBar({ user, onOpenNavigation, navigationOpen }: TopBarProps) {
  return (
    <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center gap-3 border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-6 lg:px-8">
      <button
        type="button"
        onClick={onOpenNavigation}
        aria-label="Open navigation"
        aria-expanded={navigationOpen}
        aria-controls="mobile-navigation"
        className="-ml-1.5 rounded-md p-1.5 text-slate-600 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-blue-600 lg:hidden"
      >
        <Menu className="size-5" aria-hidden="true" />
      </button>

      <div className="flex min-w-0 items-center gap-2.5 lg:hidden">
        <BrandMark className="size-7 shrink-0" />
        <span className="truncate text-[15px] font-semibold text-slate-900">
          {APP_NAME} <span className="hidden font-medium text-slate-500 min-[480px]:inline">by {APP_VENDOR}</span>
        </span>
      </div>

      <p className="hidden truncate text-sm font-medium text-slate-600 lg:block">{APP_SUBTITLE}</p>

      <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-3">
        {/* The recruiter demo's banner carries its synthetic-data label instead. */}
        {!IS_DEMO && (
          <span
            className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 ring-1 ring-amber-600/20 ring-inset"
            title="Synthetic data only. No PHI."
          >
            <span className="size-1.5 rounded-full bg-amber-500" aria-hidden="true" />
            <span className="hidden sm:inline">Demo environment</span>
            <span className="sm:hidden">Demo</span>
          </span>
        )}

        <div className="flex items-center gap-2 border-l border-slate-200 pl-2 sm:gap-3 sm:pl-3" data-testid="current-user">
          <span
            className="flex size-8 shrink-0 items-center justify-center rounded-full bg-blue-50 text-xs font-semibold text-blue-800 ring-1 ring-blue-600/15"
            aria-hidden="true"
          >
            {initials(user.displayName)}
          </span>
          <p className="min-w-0 leading-tight">
            <span className="sr-only">Signed in as </span>
            <span className="hidden max-w-[12rem] truncate text-sm font-medium text-slate-900 md:block">{user.displayName}</span>
            <span className="sr-only md:hidden">{user.displayName}</span>
            <span className="sr-only">, </span>
            <span className="hidden max-w-[12rem] truncate text-xs text-slate-500 md:block">{user.jobTitle}</span>
            <span className="sr-only md:hidden">{user.jobTitle}</span>
          </p>
          {IS_DEMO ? <SwitchRoleButton /> : <SignOutButton />}
        </div>
      </div>
    </header>
  );
}
