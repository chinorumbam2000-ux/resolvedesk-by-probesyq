import { APP_NAME, APP_VENDOR } from '../../config/app';

/** ResolveDesk mark: a ticket outline with a resolution check. */
export function BrandMark({ className = 'size-9' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <rect width="32" height="32" rx="7" className="fill-blue-700" />
      <path
        d="M8 10.5A1.5 1.5 0 0 1 9.5 9h13a1.5 1.5 0 0 1 1.5 1.5v2.25a2.25 2.25 0 0 0 0 4.5v4.25A1.5 1.5 0 0 1 22.5 23h-13A1.5 1.5 0 0 1 8 21.5v-4.25a2.25 2.25 0 0 0 0-4.5Z"
        fill="none"
        stroke="white"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
      <path
        d="m12.75 16 2.25 2.25 4.25-4.5"
        fill="none"
        stroke="white"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function BrandLockup() {
  return (
    <div className="flex items-center gap-3">
      <BrandMark />
      <div className="leading-tight">
        <div className="text-[17px] font-semibold tracking-tight text-slate-900">{APP_NAME}</div>
        <div className="text-xs font-medium text-slate-500">by {APP_VENDOR}</div>
      </div>
    </div>
  );
}
