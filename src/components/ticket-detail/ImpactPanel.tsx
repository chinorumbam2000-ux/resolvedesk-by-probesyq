import type { ReactNode } from 'react';
import { HeartPulse, Stethoscope, Users } from 'lucide-react';
import type { TicketImpact } from '../../types/ticket';
import { DetailSection } from './DetailSection';

/**
 * Clinical and operational impact exactly as recorded on the ticket. `live`
 * shows the department's current state above it when something tracks it
 * (the recruiter demo's guided incidents).
 */
export function ImpactPanel({ impact, live }: { impact: TicketImpact; live?: ReactNode }) {
  const patientCare = impact.patientCareImpact;

  return (
    <DetailSection title="Clinical & Operational Impact" icon={Stethoscope}>
      {live}
      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div
          className={`flex items-start gap-2.5 rounded-md border px-3 py-2.5 ${patientCare ? 'border-rose-200 bg-rose-50' : 'border-slate-200 bg-slate-50'}`}
        >
          <HeartPulse
            className={`mt-0.5 size-4 shrink-0 ${patientCare ? 'text-rose-700' : 'text-slate-400'}`}
            aria-hidden="true"
          />
          <div>
            <dt className="text-xs font-medium text-slate-600">Patient care impact</dt>
            <dd className={`text-sm font-semibold ${patientCare ? 'text-rose-800' : 'text-slate-800'}`}>
              {patientCare ? 'Yes' : 'No'}
            </dd>
          </div>
        </div>
        <div className="flex items-start gap-2.5 rounded-md border border-slate-200 bg-slate-50 px-3 py-2.5">
          <Users className="mt-0.5 size-4 shrink-0 text-slate-400" aria-hidden="true" />
          <div>
            <dt className="text-xs font-medium text-slate-600">Scope of impact</dt>
            <dd className="text-sm font-semibold text-slate-800">{impact.scope}</dd>
          </div>
        </div>
      </dl>

      <p className="mt-4 text-sm leading-relaxed whitespace-pre-line text-slate-800">{impact.description}</p>

      <div className="mt-4 border-t border-slate-100 pt-3">
        <h3 className="text-xs font-semibold text-slate-600">Workaround / downtime procedure</h3>
        <p className="mt-1 text-sm leading-relaxed whitespace-pre-line text-slate-700">
          {impact.workaround ?? <span className="text-slate-500 italic">No workaround documented.</span>}
        </p>
      </div>
    </DetailSection>
  );
}
