import type { Analyst } from '../../types/ticket';

interface AnalystNameProps {
  analyst: Analyst | undefined;
  /** Show the analyst's role beneath the name. */
  showRole?: boolean;
}

/** Ticket owner, with an explicit "Unassigned" state for tickets awaiting triage. */
export function AnalystName({ analyst, showRole = true }: AnalystNameProps) {
  if (!analyst) return <span className="text-slate-500 italic">Unassigned</span>;
  if (!showRole) return <span className="text-slate-700">{analyst.name}</span>;
  return (
    <span className="block">
      <span className="block whitespace-nowrap text-slate-800">{analyst.name}</span>
      <span className="block text-xs text-slate-500">{analyst.role}</span>
    </span>
  );
}
