import { useLoaderData, useLocation } from 'react-router';
import { FileText, SearchX } from 'lucide-react';
import { RequesterTicketView } from '../components/requester/RequesterTicketView';
import { AnalystActions } from '../components/ticket-actions/AnalystActions';
import { ActivityTimeline } from '../components/ticket-detail/ActivityTimeline';
import { DetailSection } from '../components/ticket-detail/DetailSection';
import { EscalationHistory } from '../components/ticket-detail/EscalationHistory';
import { ImpactPanel } from '../components/ticket-detail/ImpactPanel';
import { InvestigationNotes } from '../components/ticket-detail/InvestigationNotes';
import { ResolutionPanel } from '../components/ticket-detail/ResolutionPanel';
import { RootCausePanel } from '../components/ticket-detail/RootCausePanel';
import { TicketCreatedNotice } from '../components/ticket-detail/TicketCreatedNotice';
import { TicketDetailHeader } from '../components/ticket-detail/TicketDetailHeader';
import { ValidationPanel } from '../components/ticket-detail/ValidationPanel';
import { MessagePanel } from '../components/ui/MessagePanel';
import { APP_NAME } from '../config/app';
import { IS_DEMO } from '../config/runtime';
import { GuidedImpactStatus, GuidedSimulationPanel } from '../demo/simulations/GuidedSimulationPanel';
import type { TicketDetailData } from '../routes/loaders';
import { getQueueReturnPath, isJustCreated } from '../utils/ticketDetail';

// The recruiter demo's guided incidents (demo build only; see src/config/runtime.ts).
const SimulationPanel = IS_DEMO ? GuidedSimulationPanel : null;
const SimulationImpact = IS_DEMO ? GuidedImpactStatus : null;

function TicketNotFound({ ticketId }: { ticketId: string }) {
  return (
    <>
      <title>{`Ticket not found · ${APP_NAME}`}</title>
      <MessagePanel icon={SearchX} title="Ticket not found">
        No ticket matches <span className="font-mono font-medium text-slate-800">{ticketId}</span>.
      </MessagePanel>
    </>
  );
}

/**
 * One ticket: the support workspace for analysts and administrators, or the
 * requester's view of their own ticket (the loader fetches only what the
 * user's role may see).
 */
export function TicketDetailPage() {
  const data = useLoaderData() as TicketDetailData;
  const location = useLocation();
  if (!data.ticket) return <TicketNotFound ticketId={data.ticketId} />;
  if (data.view === 'requester') {
    return <RequesterTicketView ticket={data.ticket} justCreated={isJustCreated(location.state, data.ticket.id)} />;
  }
  return <SupportTicketWorkspace data={data} />;
}

/**
 * Ticket workspace. The story reads Issue → Impact → Investigation → Outcome,
 * with the full audit history beneath. Analysts assign, change status and
 * priority, add investigation notes, escalate to (and resume from) other
 * teams, resolve with documented root cause, corrective action and
 * validation, and close after review, all from the action area.
 */
function SupportTicketWorkspace({ data }: { data: Extract<TicketDetailData, { view: 'support' }> }) {
  const { analysts, user, actor, workload } = data;
  const ticket = data.ticket!;
  const location = useLocation();
  const queue = getQueueReturnPath(location.state, analysts);

  const assignedAnalyst = analysts.find((a) => a.id === ticket.assignedAnalystId);

  return (
    <>
      <title>{`${ticket.id} · ${ticket.title} · ${APP_NAME}`}</title>

      {isJustCreated(location.state, ticket.id) && <TicketCreatedNotice ticketId={ticket.id} />}

      <TicketDetailHeader
        ticket={ticket}
        assignedAnalyst={assignedAnalyst}
        queuePath={queue.path}
        hasSavedView={queue.hasSavedView}
      />

      <AnalystActions ticket={ticket} analysts={analysts} user={user} actor={actor} workload={workload} />

      {SimulationPanel && <SimulationPanel ticket={ticket} user={user} />}

      <div className="mt-6 grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem] xl:grid-rows-[auto_auto_auto_1fr]">
        <DetailSection title="Issue Description" icon={FileText} className="xl:col-start-1 xl:row-start-1">
          <p className="text-sm leading-relaxed whitespace-pre-line text-slate-800">{ticket.description}</p>
        </DetailSection>

        <div className="xl:col-start-1 xl:row-start-2">
          <ImpactPanel impact={ticket.impact} live={SimulationImpact && <SimulationImpact ticketId={ticket.id} />} />
        </div>

        <div className="xl:col-start-1 xl:row-start-3">
          <InvestigationNotes notes={ticket.troubleshootingNotes} analysts={analysts} />
        </div>

        <div className="space-y-4 xl:col-start-2 xl:row-span-4 xl:row-start-1">
          <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Outcome</p>
          <RootCausePanel ticket={ticket} />
          <EscalationHistory ticket={ticket} analysts={analysts} />
          <ResolutionPanel ticket={ticket} analysts={analysts} />
          <ValidationPanel ticket={ticket} analysts={analysts} />
        </div>

        <div className="xl:col-start-1 xl:row-start-4">
          <ActivityTimeline events={ticket.activityTimeline} analysts={analysts} />
        </div>
      </div>
    </>
  );
}
