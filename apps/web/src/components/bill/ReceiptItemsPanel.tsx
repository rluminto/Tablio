import { useMutation, useQuery } from "@apollo/client";
import { Check, Loader2, Scan, X } from "lucide-react";
import { useEffect, useState } from "react";
import { APPLY_RECEIPT_ITEM, DISMISS_RECEIPT_ITEM, RECEIPT_ITEMS_QUERY } from "../../graphql/dashboard";
import { formatCurrency } from "../../lib/currency";
import { Bill } from "../../types/bill";
import { useToast } from "../ui/Toast";

interface ReceiptItem {
  id: string;
  billId: string;
  name: string;
  unitPriceCents: number;
  quantity: number;
  source: string;
  applied: boolean;
  createdAt: string;
}

interface Props {
  bill: Bill;
  onDone: () => void;
  /** Signal that a receipt was just uploaded â€” triggers polling for OCR results */
  justUploaded?: boolean;
}

export default function ReceiptItemsPanel({ bill, onDone, justUploaded }: Props) {
  const [shareMap, setShareMap] = useState<Record<string, Record<string, number>>>({});
  const [qtyOverrides, setQtyOverrides] = useState<Record<string, number>>({});
  const [isPolling, setIsPolling] = useState(false);
  const { addToast } = useToast();

  const { data, loading, error, refetch, startPolling, stopPolling } = useQuery(RECEIPT_ITEMS_QUERY, {
    variables: { billId: bill.id },
    fetchPolicy: "network-only",
  });

  const allItems = (data?.receiptItems ?? []) as ReceiptItem[];
  const hasReceipt = !!bill.receiptUrl;

  useEffect(() => {
    if (hasReceipt && allItems.length === 0) {
      startPolling(3000);
      setIsPolling(true);
    } else {
      stopPolling();
      setIsPolling(false);
    }

    return () => {
      stopPolling();
    };
  }, [hasReceipt, allItems.length, startPolling, stopPolling]);

  const [applyItem, { loading: applying }] = useMutation(APPLY_RECEIPT_ITEM, {
    onCompleted: () => {
      addToast("success", "Item added to bill!");
      refetch();
      onDone();
    },
    onError: (err) => addToast("error", err.message),
  });

  const [dismissItem] = useMutation(DISMISS_RECEIPT_ITEM, {
    onCompleted: () => {
      addToast("info", "Item dismissed");
      refetch();
    },
    onError: (err) => addToast("error", err.message),
  });

  const receiptItems = allItems.filter((i) => !i.applied);

  // â”€â”€ Qty helpers â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const getEffectiveQty = (item: ReceiptItem) => qtyOverrides[item.id] ?? item.quantity;

  /** Keep the original line total fixed; derive new unit price from corrected qty. */
  const getEffectiveUnitPrice = (item: ReceiptItem) => {
    const origTotal = item.unitPriceCents * item.quantity;
    const qty = getEffectiveQty(item);
    return Math.max(1, Math.round(origTotal / qty));
  };

  const setQty = (itemId: string, val: number) => {
    setQtyOverrides((prev) => ({ ...prev, [itemId]: Math.max(1, val) }));
  };

  // â”€â”€ Share helpers â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const getSharesForItem = (itemId: string): Record<string, number> => {
    if (shareMap[itemId]) return shareMap[itemId];
    return Object.fromEntries(bill.participants.map((p) => [p.id, 1]));
  };

  const updateShare = (itemId: string, participantId: string, weight: number) => {
    setShareMap({ ...shareMap, [itemId]: { ...getSharesForItem(itemId), [participantId]: weight } });
  };

  // â”€â”€ Apply â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const handleApply = async (item: ReceiptItem) => {
    const shares = getSharesForItem(item.id);
    const sharesList = Object.entries(shares)
      .filter(([, w]) => w > 0)
      .map(([participantId, shareWeight]) => ({ participantId, shareWeight }));

    if (sharesList.length === 0) {
      addToast("error", "At least one participant must have a share weight > 0");
      return;
    }

    const effectiveQty = getEffectiveQty(item);
    const effectiveUnit = getEffectiveUnitPrice(item);
    const qtyChanged = effectiveQty !== item.quantity;

    await applyItem({
      variables: {
        input: {
          receiptItemId: item.id,
          shares: sharesList,
          ...(qtyChanged ? { quantityOverride: effectiveQty, unitPriceCentsOverride: effectiveUnit } : {}),
        },
      },
    });
  };

  const handleDismiss = async (itemId: string) => {
    await dismissItem({ variables: { receiptItemId: itemId } });
  };

  // â”€â”€ Render â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  if (loading) {
    return (
      <div className="stack">
        <p className="hint"><Loader2 className="spin" size={16} /> Loading extracted items...</p>
      </div>
    );
  }

  if (error) {
    return <div className="stack"><p className="hint error">{error.message}</p></div>;
  }

  if (receiptItems.length === 0) {
    if (isPolling || (hasReceipt && justUploaded)) {
      return (
        <div className="stack">
          <div className="empty-state">
            <Loader2 size={32} strokeWidth={1} className="spin" />
            <p className="hint">Processing your receipt... This may take a moment.</p>
          </div>
        </div>
      );
    }
    return (
      <div className="stack">
        <div className="empty-state">
          <Scan size={32} strokeWidth={1} />
          <p className="hint">No pending receipt items. Upload a receipt to get OCR suggestions, or add items manually above.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="stack">
      <div className="ocr-suggestions-header">
        <Scan size={14} />
        <span><strong>OCR suggestions</strong> - {receiptItems.length} item{receiptItems.length !== 1 ? "s" : ""} detected. Review, correct quantities if needed, then add to bill.</span>
      </div>

      {receiptItems.map((item) => {
        const effQty = getEffectiveQty(item);
        const effUnit = getEffectiveUnitPrice(item);
        const lineTotal = effUnit * effQty;
        const qtyChanged = effQty !== item.quantity;

        return (
          <div key={item.id} className="receipt-item-card">
            <div className="receipt-item-header">
              <span className="item-name">{item.name}</span>
              <span className="item-price">{formatCurrency(lineTotal, bill.currency)}</span>
            </div>

            <div className="item-details">
              <label className="detail-label">Qty</label>
              <input
                type="number"
                min={1}
                max={99}
                value={effQty}
                onChange={(e) => setQty(item.id, parseInt(e.target.value) || 1)}
                className="qty-inline-input"
                aria-label={`Quantity for ${item.name}`}
              />
              <span className="detail-separator">@</span>
              <span className={qtyChanged ? "unit-price corrected" : "unit-price"}>
                {formatCurrency(effUnit, bill.currency)} each
              </span>
              {qtyChanged && (
                <span className="ocr-original">OCR had {item.quantity}x</span>
              )}
            </div>

            <div className="chips">
              {bill.participants.map((p) => {
                const shares = getSharesForItem(item.id);
                return (
                  <span className="chip" key={p.id}>
                    {p.displayName}
                    <input
                      type="number"
                      min={0}
                      value={shares[p.id] ?? 1}
                      onChange={(e) => updateShare(item.id, p.id, Math.max(0, Number(e.target.value)))}
                      aria-label={`Share weight for ${p.displayName}`}
                    />
                  </span>
                );
              })}
            </div>

            <div className="actions">
              <button type="button" className="ghost small" onClick={() => handleApply(item)} disabled={applying}>
                <Check size={14} /> Add to Bill
              </button>
              <button type="button" className="ghost small danger" onClick={() => handleDismiss(item.id)}>
                <X size={14} /> Dismiss
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
