import { SearchX } from 'lucide-react';

interface EmptyQueueStateProps {
  onClearFilters: () => void;
}

export function EmptyQueueState({ onClearFilters }: EmptyQueueStateProps) {
  return (
    <div className="px-6 py-14 text-center">
      <div className="mx-auto flex size-11 items-center justify-center rounded-full bg-slate-100">
        <SearchX className="size-5 text-slate-500" aria-hidden="true" />
      </div>
      <h3 className="mt-4 text-base font-semibold text-slate-900">No tickets match the current filters</h3>
      <p className="mx-auto mt-1 max-w-sm text-sm text-slate-600">
        Try a broader search term or remove one or more filters to widen the queue.
      </p>
      <button
        type="button"
        onClick={onClearFilters}
        className="mt-5 inline-flex h-9 items-center rounded-md bg-blue-700 px-4 text-sm font-medium text-white hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
      >
        Clear all filters
      </button>
    </div>
  );
}
