import { useEffect, useId, useRef, type ReactNode } from "react";
import { cx } from "../cx";

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
}

/**
 * Native <dialog>: the browser traps focus, closes on Escape and restores focus to the
 * opener, so keyboard and screen-reader behaviour is correct without extra code.
 */
export function Modal({ open, onClose, title, children, footer, className }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal?.();
    if (!open && dialog.open) dialog.close?.();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      className={cx(
        "m-auto w-[min(92vw,32rem)] rounded-lg border border-glass-border bg-surface p-0 text-text shadow-card",
        "backdrop:bg-black/60 backdrop:backdrop-blur-sm",
        className,
      )}
    >
      <div className="p-6">
        <h2 id={titleId} className="text-xl font-bold">
          {title}
        </h2>
        <div className="mt-3 text-muted">{children}</div>
      </div>
      {footer && <div className="flex justify-end gap-3 border-t border-glass-border px-6 py-4">{footer}</div>}
    </dialog>
  );
}
