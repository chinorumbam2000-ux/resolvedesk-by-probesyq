import { BadgeCheck, ClipboardCheck } from 'lucide-react';
import type { Analyst, Ticket } from '../../types/ticket';
import { describePerson, getValidationEvent } from '../../utils/ticketDetail';
import { DetailSection } from './DetailSection';
import { Fact, FactList, FactTime } from './FactList';
import { PendingState } from './PendingState';

/**
 * How the fix was verified before resolution. A ticket cannot be resolved
 * without it, so a documented validation is shown prominently.
 */
export function ValidationPanel({ ticket, analysts }: { ticket: Ticket; analysts: Analyst[] }) {
  const validationEvent = getValidationEvent(ticket);

  return (
    <DetailSection title="Validation" icon={ClipboardCheck}>
      {ticket.validationPerformed ? (
        <>
          <div className="rounded-md border border-emerald-200 bg-emerald-50/60 px-3 py-2.5">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
              <BadgeCheck className="size-4 shrink-0" aria-hidden="true" />
              Verified before resolution
            </p>
            <p className="mt-1.5 text-sm leading-relaxed break-words whitespace-pre-line text-slate-800">
              {ticket.validationPerformed}
            </p>
          </div>
          {validationEvent && (
            <div className="mt-4">
              <FactList>
                <Fact label="Validated by">{describePerson(validationEvent.actor, analysts)}</Fact>
                <Fact label="Validated at">
                  <FactTime iso={validationEvent.timestamp} />
                </Fact>
              </FactList>
            </div>
          )}
        </>
      ) : (
        <PendingState>Validation will be documented after corrective action is completed.</PendingState>
      )}
    </DetailSection>
  );
}
