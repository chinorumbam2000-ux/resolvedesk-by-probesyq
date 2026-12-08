import { useEffect, useRef, useState, type FormEvent } from 'react';
import { flushSync } from 'react-dom';
import { useFetcher } from 'react-router';
import type { TicketActionIntent, TicketActionResponse } from '../../routes/loaders';
import type { Analyst, Ticket } from '../../types/ticket';
import {
  latestEventId,
  type ActionContext,
  type ActionErrors,
  type ActionField,
  type ActionResult,
  type Actor,
} from '../../utils/ticketWorkflow';

export interface ActionSuccess {
  intent: TicketActionIntent;
  ticket: Ticket;
}

interface UseActionFormOptions<V extends Record<string, string>> {
  intent: TicketActionIntent;
  ticket: Ticket;
  actor: Actor;
  analysts: Analyst[];
  initial: V;
  /** The workflow rule for this action (the same one the service enforces). */
  rule: (ticket: Ticket, input: unknown, ctx: ActionContext) => ActionResult;
  /**
   * Values the form submits but the analyst does not edit, read from the
   * ticket as currently shown (for example the escalation being responded to).
   */
  context?: Record<string, string>;
  /** Element id for each field, used to move focus to the first problem. */
  fieldIds: Partial<Record<ActionField, string>>;
  onSuccess: (result: ActionSuccess) => void;
}

const FOCUS_ORDER: ActionField[] = [
  'form',
  'analystId',
  'status',
  'priority',
  'destination',
  'title',
  'details',
  'reason',
  'notes',
  'reference',
  'rootCause',
  'resolutionSummary',
  'validationPerformed',
  'closureNote',
];

/**
 * State for an analyst-action dialog. Validation uses the shared workflow rule
 * so the dialog shows exactly the errors the server would return; the server
 * still re-validates on submit, and its errors are shown the same way.
 *
 * Every submission carries `basedOn`, the latest activity event of the ticket
 * as shown. If another analyst (or another tab) changed the ticket in the
 * meantime, the server refuses the change and says so; the page then reloads
 * the ticket while the dialog keeps the analyst's entries, so they can review
 * the latest activity and submit again.
 */
export function useActionForm<V extends Record<string, string>>({
  intent,
  ticket,
  actor,
  analysts,
  initial,
  rule,
  context,
  fieldIds,
  onSuccess,
}: UseActionFormOptions<V>) {
  const fetcher = useFetcher<TicketActionResponse>();
  const [values, setValues] = useState<V>(initial);
  const [attempted, setAttempted] = useState(false);
  /** A service response the analyst has since edited the form after (its errors no longer apply). */
  const [dismissed, setDismissed] = useState<TicketActionResponse | undefined>(undefined);
  const handled = useRef<TicketActionResponse | undefined>(undefined);
  const onSuccessRef = useRef(onSuccess);
  useEffect(() => {
    onSuccessRef.current = onSuccess;
  });

  const submitting = fetcher.state !== 'idle';
  const response = !submitting ? fetcher.data : undefined;
  const serverErrors = response && !response.ok && response !== dismissed ? response.errors : null;
  const input = { ...values, ...context, basedOn: latestEventId(ticket) };
  const check = () => rule(ticket, input, { actor, analysts, now: new Date() });
  const clientResult = attempted ? check() : null;
  const errors: ActionErrors = serverErrors ?? (clientResult && !clientResult.ok ? clientResult.errors : {});

  const focusFirstProblem = (problems: ActionErrors) => {
    const first = FOCUS_ORDER.find((field) => problems[field]);
    if (!first) return;
    const id = first === 'form' ? `${intent}-form-error` : fieldIds[first];
    const target =
      first === 'form'
        ? document.getElementById(id!)
        : document.querySelector<HTMLElement>(`#${id} input:not(:disabled), input#${id}, textarea#${id}`);
    target?.focus();
  };

  const set = (field: keyof V) => (value: string) => {
    setDismissed(fetcher.data);
    setValues((current) => ({ ...current, [field]: value }));
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    const result = check();
    if (!result.ok) {
      flushSync(() => setAttempted(true)); // render the errors, then move focus to the first one
      focusFirstProblem(result.errors);
      return;
    }
    setAttempted(true);
    void fetcher.submit({ intent, input }, { method: 'post', encType: 'application/json' });
  };

  // Handle each service response once, after the page data has reloaded.
  useEffect(() => {
    if (!response || handled.current === response) return;
    handled.current = response;
    if (response.ok) onSuccessRef.current({ intent: response.intent, ticket: response.ticket });
    else focusFirstProblem(response.errors);
    // focusFirstProblem only reads ids that do not change while the dialog is open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [response]);

  return { values, set, errors, submit, submitting };
}
