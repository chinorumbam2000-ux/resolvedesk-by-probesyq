import { useId } from 'react';
import { ChevronDown } from 'lucide-react';

export interface SelectOption<T extends string> {
  value: T;
  label: string;
}

interface SelectFieldProps<T extends string> {
  label: string;
  value: T | '';
  options: SelectOption<T>[];
  onChange: (value: T | '') => void;
  /** Label for the empty ("no filter") option; omit when a value is always required. */
  placeholder?: string;
  className?: string;
}

/** Native select with a visible label: accessible and keyboard-friendly by default. */
export function SelectField<T extends string>({
  label,
  value,
  options,
  onChange,
  placeholder,
  className = '',
}: SelectFieldProps<T>) {
  const id = useId();
  const isSet = placeholder !== undefined && value !== '';

  return (
    <div className={`min-w-0 ${className}`}>
      <label htmlFor={id} className="mb-1 block text-xs font-medium text-slate-600">
        {label}
      </label>
      <div className="relative">
        <select
          id={id}
          value={value}
          onChange={(event) => onChange(event.target.value as T | '')}
          className={[
            'block h-9 w-full appearance-none truncate rounded-md border bg-white py-0 pr-8 pl-3 text-sm',
            'focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none',
            isSet ? 'border-blue-300 font-medium text-blue-900' : 'border-slate-300 text-slate-800',
          ].join(' ')}
        >
          {placeholder !== undefined && <option value="">{placeholder}</option>}
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <ChevronDown
          className="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 text-slate-400"
          aria-hidden="true"
        />
      </div>
    </div>
  );
}
