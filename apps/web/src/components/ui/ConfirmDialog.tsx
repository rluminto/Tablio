import * as AlertDialog from "@radix-ui/react-alert-dialog";
import { WarningIcon } from "@phosphor-icons/react/dist/csr/Warning";
import { useCallback, useRef, useState } from "react";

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
  const trigger = useRef<HTMLElement | null>(null);

  return (
    <AlertDialog.Root open={open} onOpenChange={(next) => { if (!next) onCancel(); }}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="create-bill-overlay" />
        <AlertDialog.Content
          className="confirm-dialog"
          {...(!description ? { "aria-describedby": undefined } : {})}
          onOpenAutoFocus={() => {
            trigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            trigger.current?.focus();
          }}
        >
          <div className="confirm-dialog-header">
            {variant === "danger" && <WarningIcon size={22} aria-hidden="true" className="error" />}
            <AlertDialog.Title className="confirm-dialog-title">{title}</AlertDialog.Title>
          </div>
          {description && <AlertDialog.Description className="confirm-dialog-description">{description}</AlertDialog.Description>}
          <div className="confirm-dialog-actions">
            <AlertDialog.Cancel className="ghost">{cancelLabel}</AlertDialog.Cancel>
            <button type="button" className={variant === "danger" ? "primary danger" : "primary"} onClick={onConfirm}>
              {confirmLabel}
            </button>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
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
