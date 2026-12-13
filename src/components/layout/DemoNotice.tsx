import { ShieldCheck } from 'lucide-react';
import { DEMO_NOTICE } from '../../config/app';

/**
 * Persistent, low-emphasis synthetic-data disclaimer shown on every page of
 * the full application. The recruiter demo shows its banner instead.
 */
export function DemoNotice() {
  const notice = DEMO_NOTICE;
  return (
    <aside
      aria-label={notice.title}
      className="flex items-start gap-2.5 rounded-md border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600"
    >
      <ShieldCheck className="mt-px size-4 shrink-0 text-slate-400" aria-hidden="true" />
      <p>
        <span className="font-semibold text-slate-700">{notice.title}.</span> {notice.body}
      </p>
    </aside>
  );
}
