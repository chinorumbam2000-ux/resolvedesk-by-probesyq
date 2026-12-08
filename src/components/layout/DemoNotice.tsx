import { ShieldCheck } from 'lucide-react';
import { DEMO_NOTICE, RECRUITER_DEMO_NOTICE } from '../../config/app';
import { IS_DEMO } from '../../config/runtime';

/** Persistent, low-emphasis synthetic-data disclaimer shown on every page. */
export function DemoNotice() {
  const notice = IS_DEMO ? RECRUITER_DEMO_NOTICE : DEMO_NOTICE;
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
