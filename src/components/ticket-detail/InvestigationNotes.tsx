import { Microscope } from 'lucide-react';
import type { Analyst, TroubleshootingNote } from '../../types/ticket';
import { formatDateTime, formatDateTimeLong } from '../../utils/format';
import { describePerson } from '../../utils/ticketDetail';
import { DetailSection } from './DetailSection';
import { PendingState } from './PendingState';

interface InvestigationNotesProps {
  notes: TroubleshootingNote[];
  analysts: Analyst[];
}

/** Chronological investigation and troubleshooting entries (added through the Add note action). */
export function InvestigationNotes({ notes, analysts }: InvestigationNotesProps) {
  const ordered = [...notes].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));

  return (
    <DetailSection
      title="Investigation & Troubleshooting"
      icon={Microscope}
      aside={ordered.length > 0 && `${ordered.length} ${ordered.length === 1 ? 'entry' : 'entries'}`}
    >
      {ordered.length === 0 ? (
        <PendingState>No investigation notes have been recorded yet.</PendingState>
      ) : (
        <ol className="space-y-5">
          {ordered.map((note) => (
            <li key={note.id} className="border-l-2 border-slate-200 pl-4">
              <p className="text-xs text-slate-500">
                <time dateTime={note.createdAt} title={formatDateTimeLong(note.createdAt)} className="tabular-nums">
                  {formatDateTime(note.createdAt)} ET
                </time>
                <span aria-hidden="true"> — </span>
                <span className="sr-only">, by </span>
                <span className="font-medium text-slate-700">{describePerson(note.author, analysts)}</span>
              </p>
              <h3 className="mt-1 text-sm font-semibold text-slate-900">{note.title}</h3>
              <p className="mt-0.5 text-sm leading-relaxed text-slate-700">{note.detail}</p>
            </li>
          ))}
        </ol>
      )}
    </DetailSection>
  );
}
