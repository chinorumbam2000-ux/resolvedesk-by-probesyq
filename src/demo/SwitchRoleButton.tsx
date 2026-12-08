import { useNavigate } from 'react-router';
import { Repeat } from 'lucide-react';
import { forgetSession, SIGN_IN_PATH } from '../auth/session';
import { demoTicketService } from './demoTicketService';

/**
 * The recruiter demo's replacement for Sign out: back to the role selector.
 * It navigates within the page (no reload), so demo-session changes stay
 * available to the next role, for example a ticket a requester just submitted.
 */
export function SwitchRoleButton() {
  const navigate = useNavigate();

  const switchRole = async () => {
    await demoTicketService().signOut();
    forgetSession();
    await navigate(SIGN_IN_PATH, { replace: true });
  };

  return (
    <button
      type="button"
      onClick={() => void switchRole()}
      aria-label="Switch role"
      className="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
    >
      <Repeat className="size-4" aria-hidden="true" />
      <span className="hidden sm:inline">Switch role</span>
    </button>
  );
}
