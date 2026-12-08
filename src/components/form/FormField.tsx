import type { ReactNode } from 'react';
import { CircleAlert } from 'lucide-react';

export function RequiredMark() {
  return (
    <span className="ml-0.5 text-rose-700" aria-hidden="true">
      *
    </span>
  );
}

export function OptionalTag() {
  return <span className="ml-1.5 text-xs font-normal text-slate-500">(optional)</span>;
}

/** Error text with an icon and a screen-reader prefix, so it never relies on colour alone. */
export function FieldError({ id, message }: { id: string; message: string }) {
  return (
    <p id={id} className="mt-1.5 flex items-start gap-1.5 text-sm font-medium text-rose-700">
      <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <span>
        <span className="sr-only">Error: </span>
        {message}
      </span>
    </p>
  );
}

export interface ControlProps {
  id: string;
  'aria-describedby'?: string;
  'aria-invalid'?: true;
  required?: boolean;
}

interface FormFieldProps {
  id: string;
  label: string;
  required?: boolean;
  hint?: ReactNode;
  error?: string;
  className?: string;
  /** Renders the control, wired to the label, hint and error. */
  children: (control: ControlProps) => ReactNode;
}

/** A labelled form control with optional hint and inline validation error. */
export function FormField({ id, label, required = false, hint, error, className = '', children }: FormFieldProps) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;

  return (
    <div className={`min-w-0 ${className}`}>
      <label htmlFor={id} className="block text-sm font-medium text-slate-800">
        {label}
        {required ? <RequiredMark /> : <OptionalTag />}
      </label>
      {hint && (
        <p id={hintId} className="mt-0.5 text-xs text-slate-500">
          {hint}
        </p>
      )}
      <div className="mt-1.5">
        {children({
          id,
          'aria-describedby': describedBy,
          'aria-invalid': error ? true : undefined,
          required: required || undefined,
        })}
      </div>
      {error && errorId && <FieldError id={errorId} message={error} />}
    </div>
  );
}
