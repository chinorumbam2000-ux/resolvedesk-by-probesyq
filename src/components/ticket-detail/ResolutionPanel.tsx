import { CircleCheckBig } from 'lucide-react';
import type { Analyst, Ticket } from '../../types/ticket';
import { formatDuration } from '../../utils/format';
import { asSentence, describePerson, getResolutionDurationMs } from '../../utils/ticketDetail';
import { DetailSection } from './DetailSection';
import { Fact, FactList, FactTime } from './FactList';
import { PendingState } from './PendingState';

/** Corrective action and, separately, the closure review once the ticket is Closed. */
export function ResolutionPanel({ ticket, analysts }: { ticket: Ticket; analysts: Analyst[] }) {
  const { resolutionSummary, resolvedAt, resolvedBy, closedAt, closedBy, closureNote } = ticket;
  const durationMs = getResolutionDurationMs(ticket);
  const owner = analysts.find((a) => a.id === ticket.assignedAnalystId);

  return (
    <DetailSection title="Resolution" icon={CircleCheckBig}>
      {resolutionSummary && resolvedAt && resolvedBy ? (
        <>
          <p className="text-sm leading-relaxed break-words whitespace-pre-line text-slate-800">{resolutionSummary}</p>
          <div className="mt-4">
            <FactList>
              <Fact label="Resolved by">{describePerson(resolvedBy, analysts)}</Fact>
              {owner && owner.name !== resolvedBy && (
                <Fact label="Assigned analyst">{describePerson(owner.name, analysts)}</Fact>
              )}
              <Fact label="Resolved at">
                <FactTime iso={resolvedAt} />
              </Fact>
              <Fact label="Time to resolution">{durationMs === null ? '—' : formatDuration(durationMs)}</Fact>
            </FactList>
          </div>

          <div className="mt-4 border-t border-slate-100 pt-3">
            <h3 className="text-xs font-semibold text-slate-600">Closure</h3>
            {closedAt && closedBy ? (
              <div className="mt-2">
                {closureNote && (
                  <p className="mb-2 text-sm break-words whitespace-pre-line text-slate-800">{asSentence(closureNote)}</p>
                )}
                <FactList>
                  <Fact label="Closed by">{describePerson(closedBy, analysts)}</Fact>
                  <Fact label="Closed at">
                    <FactTime iso={closedAt} />
                  </Fact>
                </FactList>
              </div>
            ) : (
              <p className="mt-1 text-sm text-slate-600">Resolved — awaiting closure review.</p>
            )}
          </div>
        </>
      ) : (
        <PendingState>Resolution pending.</PendingState>
      )}
    </DetailSection>
  );
}
