import { useLoaderData, useNavigate } from 'react-router';
import { AUTH_MESSAGES } from '../auth/permissions';
import { notifySessionEnded } from '../auth/session';
import { CreateTicketForm } from '../components/create-ticket/CreateTicketForm';
import { SubmitError } from '../components/create-ticket/submitError';
import { PhiNotice } from '../components/create-ticket/PhiNotice';
import { PageHeader } from '../components/ui/PageHeader';
import { APP_NAME } from '../config/app';
import type { createTicketLoader } from '../routes/loaders';
import { AuthenticationRequiredError, PermissionDeniedError, TicketValidationError, createTicket } from '../services/ticketService';
import type { DraftErrors, TicketDraft } from '../utils/ticketIntake';
import type { TicketCreatedState } from '../utils/ticketDetail';

const NEXT_STEPS = [
  'A ticket ID is assigned and the ticket enters the support queue as New.',
  'An application analyst reviews the impact, confirms priority, and assigns the ticket.',
  'Investigation, escalation and resolution are documented on the ticket.',
];

const REQUESTER_NEXT_STEPS = [
  'A ticket ID is assigned and the ticket enters the support queue as New.',
  'An application analyst reviews the impact, confirms priority, and takes ownership.',
  'Follow its status and progress under My Tickets.',
];

const SESSION_ENDED_MESSAGE =
  'Your session has ended, so the ticket was not created. Sign in again to continue; your entries are still here.';

export function CreateTicketPage() {
  const navigate = useNavigate();
  const { user, onBehalf } = useLoaderData<typeof createTicketLoader>();
  const nextSteps = onBehalf ? NEXT_STEPS : REQUESTER_NEXT_STEPS;

  const handleSubmit = async (draft: TicketDraft): Promise<DraftErrors | undefined> => {
    let ticketId: string;
    try {
      ticketId = (await createTicket(draft)).id;
    } catch (error) {
      if (error instanceof TicketValidationError) return error.errors;
      if (error instanceof AuthenticationRequiredError) {
        notifySessionEnded();
        throw new SubmitError(SESSION_ENDED_MESSAGE);
      }
      if (error instanceof PermissionDeniedError) throw new SubmitError(AUTH_MESSAGES.forbidden);
      throw error;
    }
    const state: TicketCreatedState = { createdTicketId: ticketId };
    // Replace the form in history so Back does not return to a submitted form.
    await navigate(`/tickets/${ticketId}`, { replace: true, state });
    return undefined;
  };

  return (
    <>
      <title>{`Create Ticket · ${APP_NAME}`}</title>
      <PageHeader
        title="Create Ticket"
        description="Report an issue with the EHR, laboratory system, interfaces or another clinical application."
      />

      <div className="mt-6 grid max-w-3xl grid-cols-1 items-start gap-6 xl:max-w-none xl:grid-cols-[minmax(0,48rem)_minmax(0,20rem)] xl:gap-8">
        <div className="xl:col-start-2 xl:row-start-1">
          <PhiNotice />
        </div>

        <div className="min-w-0 xl:col-start-1 xl:row-span-2 xl:row-start-1">
          <CreateTicketForm
            onSubmit={handleSubmit}
            requester={onBehalf ? null : { name: user.displayName, jobTitle: user.jobTitle }}
            cancelPath={onBehalf ? '/tickets' : '/my-tickets'}
          />
        </div>

        <aside
          aria-labelledby="next-steps-title"
          className="rounded-lg border border-slate-200 bg-white p-4 text-sm sm:p-5 xl:col-start-2 xl:row-start-2"
        >
          <h2 id="next-steps-title" className="font-semibold text-slate-900">
            What happens after you submit
          </h2>
          <ol className="mt-3 space-y-2.5">
            {nextSteps.map((step, index) => (
              <li key={step} className="flex gap-2.5 text-slate-600">
                <span
                  className="flex size-5 shrink-0 items-center justify-center rounded-full bg-blue-50 text-xs font-semibold text-blue-800"
                  aria-hidden="true"
                >
                  {index + 1}
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
        </aside>
      </div>
    </>
  );
}
