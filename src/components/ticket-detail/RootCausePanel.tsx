import { Search } from 'lucide-react';
import type { Ticket } from '../../types/ticket';
import { DetailSection } from './DetailSection';
import { PendingState } from './PendingState';

/** Confirmed root cause, or an explicit "not yet confirmed" state. Nothing is inferred. */
export function RootCausePanel({ ticket }: { ticket: Ticket }) {
  return (
    <DetailSection title="Root Cause" icon={Search}>
      {ticket.rootCause ? (
        <p className="text-sm leading-relaxed break-words whitespace-pre-line text-slate-800">{ticket.rootCause}</p>
      ) : (
        <PendingState
          hint={ticket.troubleshootingNotes.length > 0 ? 'Current findings are recorded in the investigation notes.' : undefined}
        >
          Root cause has not yet been confirmed.
        </PendingState>
      )}
    </DetailSection>
  );
}
