import { CornerUpRight } from 'lucide-react';
import type { Analyst, Ticket } from '../../types/ticket';
import { asSentence, describeEscalations, describePerson } from '../../utils/ticketDetail';
import { DetailSection } from './DetailSection';
import { Fact, FactList, FactTime } from './FactList';
import { PendingState } from './PendingState';

/**
 * Every escalation on the ticket, oldest first. Records are append-only: an
 * earlier escalation stays exactly as written, and whether the ticket has
 * since returned to investigation is read from the audit history.
 */
export function EscalationHistory({ ticket, analysts }: { ticket: Ticket; analysts: Analyst[] }) {
  const entries = describeEscalations(ticket);

  return (
    <DetailSection
      title="Escalation"
      icon={CornerUpRight}
      aside={entries.length > 1 ? `${entries.length} escalations` : undefined}
    >
      {entries.length === 0 ? (
        <PendingState>No escalation recorded.</PendingState>
      ) : (
        <ol className="space-y-4 divide-y divide-slate-100">
          {entries.map(({ escalation, active, returned }) => (
            <li key={escalation.id} className="pt-4 first:pt-0" aria-current={active ? 'step' : undefined}>
              <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">
                {active ? 'Current escalation' : 'Previous escalation'}
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-semibold text-slate-900">{escalation.destination}</h3>
                {active ? (
                  <span className="rounded bg-violet-50 px-1.5 py-0.5 text-xs font-medium text-violet-800 ring-1 ring-violet-600/20 ring-inset">
                    Awaiting response
                  </span>
                ) : returned ? (
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-700 ring-1 ring-slate-500/20 ring-inset">
                    Returned to investigation
                  </span>
                ) : null}
              </div>
              <p className="mt-1.5 text-sm break-words text-slate-800">
                <span className="font-medium">Reason: </span>
                {asSentence(escalation.reason)}
              </p>
              <p className="mt-1 text-sm leading-relaxed break-words whitespace-pre-line text-slate-700">
                {escalation.notes}
              </p>
              <div className="mt-3">
                <FactList>
                  <Fact label="Escalated by">{describePerson(escalation.escalatedBy, analysts)}</Fact>
                  <Fact label="Escalated at">
                    <FactTime iso={escalation.escalatedAt} />
                  </Fact>
                  {escalation.externalReference && (
                    <Fact label="Reference">
                      <span className="font-mono">{escalation.externalReference}</span>
                    </Fact>
                  )}
                  {returned && (
                    <>
                      <Fact label="Returned by">{describePerson(returned.by, analysts)}</Fact>
                      <Fact label="Returned at">
                        <FactTime iso={returned.at} />
                      </Fact>
                    </>
                  )}
                </FactList>
              </div>
            </li>
          ))}
        </ol>
      )}
    </DetailSection>
  );
}
