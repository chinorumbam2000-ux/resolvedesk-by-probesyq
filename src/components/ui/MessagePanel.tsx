import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { ArrowLeft, type LucideIcon } from 'lucide-react';

interface MessagePanelProps {
  icon: LucideIcon;
  title: string;
  children: ReactNode;
}

/** A centred message with a way back, for pages that have nothing to show (not found). */
export function MessagePanel({ icon: Icon, title, children }: MessagePanelProps) {
  return (
    <section className="rounded-lg border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
      <div className="mx-auto flex size-11 items-center justify-center rounded-full bg-blue-50">
        <Icon className="size-5 text-blue-700" aria-hidden="true" />
      </div>
      <h2 className="mt-4 text-base font-semibold text-slate-900">{title}</h2>
      <div className="mx-auto mt-2 max-w-md text-sm text-slate-600">{children}</div>
      <Link
        to="/"
        className="mt-6 inline-flex items-center gap-1.5 rounded-md text-sm font-medium text-blue-700 hover:text-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Back to dashboard
      </Link>
    </section>
  );
}
