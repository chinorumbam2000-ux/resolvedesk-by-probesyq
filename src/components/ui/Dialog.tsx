import { useEffect, useId, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

interface DialogProps {
  title: string;
  description?: ReactNode;
  onClose: () => void;
  /** Where focus goes if the control that opened the dialog no longer exists when it closes. */
  fallbackFocus?: () => HTMLElement | null;
  /** `wide` for forms with side-by-side choices. */
  size?: 'default' | 'wide';
  children: ReactNode;
}

/**
 * Modal dialog built on the native <dialog> element, which makes the rest of
 * the page inert while open and closes on Escape. Mount it to open it and
 * unmount it to close it.
 *
 * Focus moves to the first enabled form control (or the first focusable
 * element) and returns to the control that opened the dialog.
 * Clicking the backdrop does not close it, so typed documentation is not lost.
 */
export function Dialog({ title, description, onClose, fallbackFocus, size = 'default', children }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const onCloseRef = useRef(onClose);
  const fallbackRef = useRef(fallbackFocus);

  useEffect(() => {
    onCloseRef.current = onClose;
    fallbackRef.current = fallbackFocus;
  });

  useEffect(() => {
    const dialog = ref.current!;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog.showModal();
    dialog
      .querySelector<HTMLElement>('form :is(input, select, textarea):not(:disabled):not([type="hidden"])')
      ?.focus();

    const onCancel = (event: Event) => {
      event.preventDefault(); // Escape: let the owner unmount the dialog.
      onCloseRef.current();
    };
    dialog.addEventListener('cancel', onCancel);

    return () => {
      dialog.removeEventListener('cancel', onCancel);
      if (dialog.open) dialog.close();
      const target = opener?.isConnected && !opener.matches(':disabled') ? opener : fallbackRef.current?.();
      target?.focus();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      className={`m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] ${size === 'wide' ? 'max-w-2xl' : 'max-w-xl'} overflow-y-auto overscroll-contain rounded-lg border border-slate-200 bg-white p-0 text-slate-800 shadow-xl backdrop:bg-slate-900/50`}
    >
      <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-4 py-3.5 sm:px-6">
        <div className="min-w-0">
          <h2 id={titleId} className="text-base font-semibold text-slate-900">
            {title}
          </h2>
          {description && (
            <div id={descriptionId} className="mt-0.5 text-sm text-slate-600">
              {description}
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="-mr-1.5 shrink-0 rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-blue-600"
        >
          <X className="size-5" aria-hidden="true" />
        </button>
      </div>
      {children}
    </dialog>
  );
}
