/** Base classes for text inputs, textareas and selects on intake forms. */
export function controlClass(invalid: boolean, extra = ''): string {
  return [
    'block w-full rounded-md border bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400',
    'focus:ring-2 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500',
    invalid
      ? 'border-rose-600 focus:border-rose-600 focus:ring-rose-600/20'
      : 'border-slate-300 focus:border-blue-600 focus:ring-blue-600/20',
    extra,
  ].join(' ');
}
