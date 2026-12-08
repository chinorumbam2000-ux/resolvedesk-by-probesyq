import type { FormEvent, ReactNode } from 'react';
import { CircleAlert, LoaderCircle } from 'lucide-react';
import type { ActionErrors } from '../../utils/ticketWorkflow';

interface ActionDialogFormProps {
  /** Prefix for element ids within the form. */
  intent: string;
  errors: ActionErrors;
  submitting: boolean;
  submitLabel: string;
  submittingLabel: string;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onCancel: () => void;
  children: ReactNode;
}

/** Body and footer shared by the analyst-action dialogs. */
export function ActionDialogForm({
  intent,
  errors,
  submitting,
  submitLabel,
  submittingLabel,
  onSubmit,
  onCancel,
  children,
}: ActionDialogFormProps) {
  const fieldErrorCount = Object.keys(errors).filter((key) => key !== 'form').length;

  return (
    <form noValidate onSubmit={onSubmit}>
      <div className="space-y-5 px-4 py-5 sm:px-6">
        {/* Always present so screen readers announce problems when they appear. */}
        <div role="alert" className="empty:hidden">
          {errors.form ? (
            <p
              id={`${intent}-form-error`}
              tabIndex={-1}
              className="flex items-start gap-2 rounded-md border border-rose-300 bg-rose-50 px-3 py-2.5 text-sm text-rose-800 focus:outline-none"
            >
              <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {errors.form}
            </p>
          ) : fieldErrorCount > 0 ? (
            <p className="flex items-center gap-2 text-sm font-medium text-rose-700">
              <CircleAlert className="size-4 shrink-0" aria-hidden="true" />
              {fieldErrorCount === 1 ? 'Correct the highlighted field.' : `Correct the ${fieldErrorCount} highlighted fields.`}
            </p>
          ) : null}
        </div>
        {children}
      </div>
      <div className="flex flex-col-reverse gap-2 border-t border-slate-200 bg-slate-50 px-4 py-3 sm:flex-row sm:justify-end sm:px-6">
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex h-10 items-center justify-center rounded-md border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex h-10 items-center justify-center gap-2 rounded-md bg-blue-700 px-4 text-sm font-semibold text-white shadow-xs hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-wait disabled:opacity-80"
        >
          {submitting && <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />}
          {submitting ? submittingLabel : submitLabel}
        </button>
      </div>
    </form>
  );
}
