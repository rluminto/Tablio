import { AlertTriangle } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "danger" | "default";
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * Accessible confirmation dialog using the native <dialog> element.
 * Focus-traps automatically and restores focus on close.
 */
export default function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  variant = "default",
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelBtnRef = useRef<HTMLButtonElement>(null);
  const instanceId = useId();
  const titleId = `confirm-dialog-title-${instanceId}`;
  const descId = `confirm-dialog-desc-${instanceId}`;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
      // Focus cancel button by default (safe action)
      cancelBtnRef.current?.focus();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Close on Escape — native <dialog> handles this, but we need to sync state
  const handleCancel = useCallback(
    (e: React.SyntheticEvent) => {
      e.preventDefault();
      onCancel();
    },
    [onCancel],
  );

  // Close on backdrop click
  const handleBackdropClick = useCallback(
    (e: React.MouseEvent<HTMLDialogElement>) => {
      if (e.target === dialogRef.current) {
        onCancel();
      }
    },
    [onCancel],
  );

  if (!open) return null;

  return (
    <dialog
      ref={dialogRef}
      className="confirm-dialog"
      onCancel={handleCancel}
      onClick={handleBackdropClick}
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
    >
      <div className="confirm-dialog-content" onClick={(e) => e.stopPropagation()}>
        <div className="confirm-dialog-header">
          {variant === "danger" && (
            <div className="confirm-dialog-icon danger">
              <AlertTriangle size={24} />
            </div>
          )}
          <h2 id={titleId} className="confirm-dialog-title">
            {title}
          </h2>
        </div>
        {description && (
          <p id={descId} className="confirm-dialog-description">
            {description}
          </p>
        )}
        <div className="confirm-dialog-actions">
          <button
            ref={cancelBtnRef}
            type="button"
            className="ghost"
            onClick={onCancel}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            className={variant === "danger" ? "primary danger" : "primary"}
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  );
}

/**
 * Hook that manages confirm dialog state.
 * Returns { ask, dialogProps } — spread dialogProps onto <ConfirmDialog>.
 *
 * Usage:
 *   const { ask, dialogProps } = useConfirm();
 *   const handleDelete = () => ask({
 *     title: "Delete item?",
 *     description: "This cannot be undone.",
 *     variant: "danger",
 *     confirmLabel: "Delete",
 *     onConfirm: () => deleteItem(id),
 *   });
 *   // In JSX: <ConfirmDialog {...dialogProps} />
 */
export function useConfirm() {
  const callbackRef = useRef<(() => void) | null>(null);
  const [state, setState] = useConfirmState();

  function ask(opts: {
    title: string;
    description?: string;
    confirmLabel?: string;
    cancelLabel?: string;
    variant?: "danger" | "default";
    onConfirm: () => void;
  }) {
    callbackRef.current = opts.onConfirm;
    setState({
      open: true,
      title: opts.title,
      description: opts.description,
      confirmLabel: opts.confirmLabel ?? "Confirm",
      cancelLabel: opts.cancelLabel ?? "Cancel",
      variant: opts.variant ?? "default",
    });
  }

  const close = useCallback(() => {
    setState((prev) => ({ ...prev, open: false }));
    callbackRef.current = null;
  }, [setState]);

  const confirm = useCallback(() => {
    callbackRef.current?.();
    close();
  }, [close]);

  return {
    ask,
    dialogProps: {
      ...state,
      onConfirm: confirm,
      onCancel: close,
    },
  };
}

// Internal helper
function useConfirmState() {
  const [state, setState] = useState({
    open: false,
    title: "",
    description: undefined as string | undefined,
    confirmLabel: "Confirm",
    cancelLabel: "Cancel",
    variant: "default" as "danger" | "default",
  });
  return [state, setState] as const;
}
