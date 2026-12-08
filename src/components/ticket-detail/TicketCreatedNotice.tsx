import { Link } from 'react-router';
import { CircleCheckBig } from 'lucide-react';

/** Confirmation shown on the detail page right after a ticket is submitted. */
export function TicketCreatedNotice({ ticketId }: { ticketId: string }) {
  return (
    <div
      role="status"
      className="mb-4 flex flex-col gap-2 rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-950 sm:flex-row sm:items-center sm:justify-between"
    >
      <p className="flex items-start gap-2">
        <CircleCheckBig className="mt-0.5 size-4 shrink-0 text-emerald-700" aria-hidden="true" />
        <span>
          <span className="font-semibold">Ticket {ticketId} created.</span> It is now in the support queue with
          status New, awaiting triage and assignment.
        </span>
      </p>
      <Link
        to="/tickets/new"
        className="shrink-0 self-start rounded-sm pl-6 font-medium text-emerald-800 underline underline-offset-2 hover:text-emerald-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 sm:self-auto sm:pl-0"
      >
        Create another ticket
      </Link>
    </div>
  );
}
