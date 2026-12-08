import type { ReactNode } from 'react';
import { FieldError, RequiredMark } from './FormField';

export interface Choice {
  value: string;
  label: ReactNode;
  description?: string;
  /** Shown but not selectable (e.g. the current value). */
  disabled?: boolean;
}

/** A safe id fragment for an option value ("In Progress" → "in-progress"). */
function choiceIdFragment(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

interface ChoiceGroupProps {
  /** Group id; each option's input is `${id}-${choiceIdFragment(value)}`. */
  id: string;
  name: string;
  legend: string;
  hint?: ReactNode;
  choices: Choice[];
  value: string;
  onChange: (value: string) => void;
  error?: string;
  /** Tailwind grid classes for the option layout. */
  columns?: string;
}

/** Required radio group: fieldset + legend, native radios, inline error. */
export function ChoiceGroup({ id, name, legend, hint, choices, value, onChange, error, columns = '' }: ChoiceGroupProps) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;

  return (
    <fieldset id={id} aria-describedby={[hintId, errorId].filter(Boolean).join(' ') || undefined} className="min-w-0">
      <legend className="text-sm font-medium text-slate-800">
        {legend}
        <RequiredMark />
      </legend>
      {hint && (
        <p id={hintId} className="mt-0.5 text-xs text-slate-500">
          {hint}
        </p>
      )}
      <div className={`mt-2 grid gap-2 ${columns}`}>
        {choices.map((choice) => {
          const inputId = `${id}-${choiceIdFragment(choice.value)}`;
          const descriptionId = choice.description ? `${inputId}-description` : undefined;
          return (
            <label
              key={choice.value}
              htmlFor={inputId}
              className={[
                'flex items-start gap-3 rounded-md border bg-white px-3 py-2.5 transition-colors',
                choice.disabled
                  ? 'cursor-not-allowed bg-slate-50 opacity-70'
                  : 'cursor-pointer hover:border-slate-400 has-checked:border-blue-600 has-checked:bg-blue-50/60',
                'has-focus-visible:ring-2 has-focus-visible:ring-blue-600/30',
                error ? 'border-rose-600' : 'border-slate-300',
              ].join(' ')}
            >
              <input
                type="radio"
                id={inputId}
                name={name}
                value={choice.value}
                checked={value === choice.value}
                onChange={() => onChange(choice.value)}
                disabled={choice.disabled}
                required
                aria-describedby={descriptionId}
                className="mt-0.5 size-4 shrink-0 accent-blue-700 focus:outline-none"
              />
              <span className="min-w-0">
                <span className="block text-sm font-medium text-slate-900">{choice.label}</span>
                {choice.description && (
                  <span id={descriptionId} className="mt-0.5 block text-xs leading-relaxed text-slate-600">
                    {choice.description}
                  </span>
                )}
              </span>
            </label>
          );
        })}
      </div>
      {error && errorId && <FieldError id={errorId} message={error} />}
    </fieldset>
  );
}
