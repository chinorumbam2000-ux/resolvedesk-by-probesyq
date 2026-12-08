import type { MouseEvent, Ref } from 'react';
import { CircleAlert } from 'lucide-react';

export interface SummaryError {
  /** The id of the control (or first radio) to move focus to. */
  targetId: string;
  message: string;
}

/**
 * Lists every problem at the top of the form. It receives focus after a failed
 * submission, and each entry moves focus to the field it describes.
 */
export function ErrorSummary({ errors, ref }: { errors: SummaryError[]; ref?: Ref<HTMLDivElement> }) {
  const focusField = (event: MouseEvent<HTMLAnchorElement>, targetId: string) => {
    const target = document.getElementById(targetId);
    if (!target) return;
    event.preventDefault();
    target.focus();
    target.scrollIntoView({ block: 'center' });
  };

  const count = errors.length;

  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="alert"
      aria-labelledby="error-summary-title"
      className="rounded-lg border-2 border-rose-600 bg-white p-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-600/30 sm:p-5"
    >
      <h2 id="error-summary-title" className="flex items-center gap-2 text-base font-semibold text-rose-800">
        <CircleAlert className="size-5 shrink-0" aria-hidden="true" />
        {count === 1 ? 'There is 1 problem with this ticket' : `There are ${count} problems with this ticket`}
      </h2>
      <ul className="mt-2 list-disc space-y-1 pl-11 text-sm">
        {errors.map((error) => (
          <li key={error.targetId} className="text-rose-700">
            <a
              href={`#${error.targetId}`}
              onClick={(event) => focusField(event, error.targetId)}
              className="font-medium text-rose-700 underline underline-offset-2 hover:text-rose-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600"
            >
              {error.message}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
