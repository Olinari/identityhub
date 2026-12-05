import { X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ComponentProps, type MouseEvent, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { PortalContainerProvider } from './portal-container';

export interface DialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  /** "alertdialog" can't be dismissed by clicking outside. */
  role?: 'dialog' | 'alertdialog';
  /** False while it must not close, for example while a request is in flight. */
  dismissible?: boolean;
  closeOnBackdrop?: boolean;
  className?: string;
}

/** React doesn't render the autofocus attribute, so the browser's own dialog autofocus can't be relied on. */
function focusInitialElement(dialog: HTMLDialogElement): void {
  const target =
    dialog.querySelector<HTMLElement>('[data-autofocus]') ??
    dialog.querySelector<HTMLElement>('input:not([type="hidden"]):enabled, textarea:enabled, select:enabled');
  target?.focus();
}

/** Native <dialog>: content stays mounted while closed, so a half-filled form survives reopening. */
function Dialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  role = 'dialog',
  dismissible = true,
  closeOnBackdrop = true,
  className,
}: DialogProps) {
  // Kept in state, not a ref: floating content inside the dialog portals into this element.
  const [element, setElement] = useState<HTMLDialogElement | null>(null);
  const titleId = useId();
  const descriptionId = useId();
  const pressStartedOnBackdrop = useRef(false);

  useEffect(() => {
    if (!element) return;
    if (open && !element.open) {
      element.showModal();
      focusInitialElement(element);
    } else if (!open && element.open) {
      element.close();
    }
  }, [open, element]);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  // A backdrop click targets the <dialog> itself; a drag that starts inside (selecting text) doesn't count.
  function onBackdropClick(event: MouseEvent<HTMLDialogElement>) {
    const onBackdrop = event.target === event.currentTarget;
    if (onBackdrop && pressStartedOnBackdrop.current && dismissible && closeOnBackdrop && role === 'dialog') {
      onOpenChange(false);
    }
  }

  return (
    <dialog
      ref={setElement}
      role={role === 'alertdialog' ? 'alertdialog' : undefined}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      // Escape: controlled, so the browser never closes it on its own.
      onCancel={(event) => {
        event.preventDefault();
        if (dismissible) onOpenChange(false);
      }}
      // Any other native close (for example a form with method="dialog").
      onClose={() => {
        if (open) onOpenChange(false);
      }}
      onMouseDown={(event) => {
        pressStartedOnBackdrop.current = event.target === event.currentTarget;
      }}
      onClick={onBackdropClick}
      className={cn(
        // No transform (it re-anchors fixed menus inside) and no display utility (it un-hides a closed dialog).
        'm-auto w-[calc(100%-2rem)] max-w-lg rounded-lg border bg-card p-0 text-card-foreground shadow-lg backdrop:bg-slate-900/40',
        className,
      )}
    >
      <PortalContainerProvider value={element}>
        <div className="relative flex max-h-[calc(100dvh-4rem)] flex-col gap-4 overflow-y-auto p-6">
          <div className="flex flex-col gap-1.5 pr-6">
            <h2 id={titleId} className="text-lg font-semibold leading-tight">
              {title}
            </h2>
            {description ? (
              <p id={descriptionId} className="text-sm text-muted-foreground">
                {description}
              </p>
            ) : null}
          </div>
          {children}
          {footer ? <DialogFooter>{footer}</DialogFooter> : null}
          {/* Last in the DOM so it is never the first thing focused. */}
          {role === 'dialog' ? (
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              disabled={!dismissible}
              className="absolute right-4 top-4 rounded-sm text-muted-foreground hover:text-foreground disabled:opacity-40"
            >
              <X className="size-4" aria-hidden="true" />
              <span className="sr-only">Close</span>
            </button>
          ) : null}
        </div>
      </PortalContainerProvider>
    </dialog>
  );
}

function DialogFooter({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('flex flex-col-reverse gap-2 sm:flex-row sm:justify-end', className)} {...props} />;
}

export { Dialog, DialogFooter };
