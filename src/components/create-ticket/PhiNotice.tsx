import { ShieldAlert } from 'lucide-react';

/** Data-minimization notice shown with the intake form. */
export function PhiNotice() {
  return (
    <aside
      aria-labelledby="phi-notice-title"
      className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 sm:p-5"
    >
      <h2 id="phi-notice-title" className="flex items-start gap-2 font-semibold">
        <ShieldAlert className="mt-px size-5 shrink-0 text-amber-700" aria-hidden="true" />
        Do not enter real patient information or protected health information (PHI).
      </h2>
      <div className="mt-2 space-y-2 pl-7 leading-relaxed">
        <p>This demonstration uses synthetic data only.</p>
        <p>
          Application issues can be investigated without patient details. Leave out patient names, dates of birth,
          medical record numbers, diagnoses, addresses and insurance information. Describe what the system did
          instead.
        </p>
      </div>
    </aside>
  );
}
