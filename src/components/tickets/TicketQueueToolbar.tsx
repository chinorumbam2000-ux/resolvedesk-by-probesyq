import { useId, useState } from 'react';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import {
  APPLICATIONS,
  DEPARTMENTS,
  TICKET_CATEGORIES,
  TICKET_PRIORITIES,
  TICKET_STATUSES,
  type Analyst,
} from '../../types/ticket';
import {
  FILTER_KEYS,
  MAX_SEARCH_LENGTH,
  SORT_OPTIONS,
  type SortDirection,
  type SortKey,
  type StatusFilter,
  type TicketQuery,
} from '../../utils/ticketQuery';
import { SelectField, type SelectOption } from '../ui/SelectField';

interface TicketQueueToolbarProps {
  query: TicketQuery;
  analysts: Analyst[];
  onChange: (patch: Partial<TicketQuery>) => void;
}

const toOptions = <T extends string>(values: readonly T[]): SelectOption<T>[] =>
  values.map((value) => ({ value, label: value }));

const statusOptions: SelectOption<StatusFilter>[] = [
  { value: 'active', label: 'All unresolved' },
  ...toOptions(TICKET_STATUSES),
];
const priorityOptions = toOptions(TICKET_PRIORITIES);
const categoryOptions = toOptions(TICKET_CATEGORIES);
const applicationOptions = toOptions(APPLICATIONS);
const departmentOptions = toOptions(DEPARTMENTS);

type SortValue = `${SortKey}:${SortDirection}`;
const sortSelectOptions: SelectOption<SortValue>[] = SORT_OPTIONS.flatMap((option) => {
  const dirs: SortDirection[] = option.defaultDir === 'desc' ? ['desc', 'asc'] : ['asc', 'desc'];
  return dirs.map((dir) => ({
    value: `${option.key}:${dir}` as SortValue,
    label: `${option.label}: ${dir === 'asc' ? option.ascLabel : option.descLabel}`,
  }));
});

/** Search box. The value is the hook's query state, so it updates on every keystroke. */
function QueueSearch({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const id = useId();

  return (
    <div className="min-w-0 flex-1">
      <label htmlFor={id} className="mb-1 block text-xs font-medium text-slate-600">
        Search tickets
      </label>
      <div className="relative">
        <Search
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400"
          aria-hidden="true"
        />
        <input
          id={id}
          type="search"
          value={value}
          maxLength={MAX_SEARCH_LENGTH}
          onChange={(event) => onChange(event.target.value)}
          placeholder="ID, title, application, analyst…"
          autoComplete="off"
          spellCheck={false}
          className="block h-9 w-full rounded-md border border-slate-300 bg-white pr-9 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none [&::-webkit-search-cancel-button]:hidden"
        />
        {value && (
          <button
            type="button"
            onClick={() => onChange('')}
            aria-label="Clear search"
            className="absolute top-1/2 right-1.5 -translate-y-1/2 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-blue-600"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}

export function TicketQueueToolbar({ query, analysts, onChange }: TicketQueueToolbarProps) {
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filtersId = useId();
  const activeFilters = FILTER_KEYS.filter((key) => query[key] !== null).length;

  const analystOptions: SelectOption<string>[] = [
    { value: 'unassigned', label: 'Unassigned' },
    ...analysts.map((a) => ({ value: a.id, label: `${a.name} (${a.role})` })),
  ];

  return (
    <div className="rounded-lg border border-slate-200 bg-white shadow-xs">
      <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-end">
        <QueueSearch value={query.search} onChange={(search) => onChange({ search })} />

        <div className="flex items-end gap-3">
          <SelectField
            label="Sort by"
            value={`${query.sort}:${query.dir}` as SortValue}
            options={sortSelectOptions}
            onChange={(value) => {
              const [sort, dir] = value.split(':') as [SortKey, SortDirection];
              onChange({ sort, dir });
            }}
            className="flex-1 sm:w-64 sm:flex-none"
          />
          <button
            type="button"
            onClick={() => setFiltersOpen((open) => !open)}
            aria-expanded={filtersOpen}
            aria-controls={filtersId}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 lg:hidden"
          >
            <SlidersHorizontal className="size-4" aria-hidden="true" />
            Filters
            {activeFilters > 0 && (
              <span className="rounded-full bg-blue-700 px-1.5 text-xs leading-5 font-semibold text-white">
                {activeFilters}
                <span className="sr-only"> active</span>
              </span>
            )}
          </button>
        </div>
      </div>

      <fieldset
        id={filtersId}
        className={`${filtersOpen ? 'grid' : 'hidden'} grid-cols-2 gap-3 border-t border-slate-100 px-4 pt-3 pb-4 md:grid-cols-3 lg:grid xl:grid-cols-6`}
      >
        <legend className="sr-only">Filter tickets</legend>
        <SelectField
          label="Status"
          placeholder="All statuses"
          value={query.status ?? ''}
          options={statusOptions}
          onChange={(value) => onChange({ status: value || null })}
        />
        <SelectField
          label="Priority"
          placeholder="All priorities"
          value={query.priority ?? ''}
          options={priorityOptions}
          onChange={(value) => onChange({ priority: value || null })}
        />
        <SelectField
          label="Category"
          placeholder="All categories"
          value={query.category ?? ''}
          options={categoryOptions}
          onChange={(value) => onChange({ category: value || null })}
        />
        <SelectField
          label="Application"
          placeholder="All applications"
          value={query.application ?? ''}
          options={applicationOptions}
          onChange={(value) => onChange({ application: value || null })}
        />
        <SelectField
          label="Department"
          placeholder="All departments"
          value={query.department ?? ''}
          options={departmentOptions}
          onChange={(value) => onChange({ department: value || null })}
        />
        <SelectField
          label="Assigned analyst"
          placeholder="All analysts"
          value={query.analyst ?? ''}
          options={analystOptions}
          onChange={(value) => onChange({ analyst: value || null })}
        />
      </fieldset>
    </div>
  );
}
