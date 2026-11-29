import { useMutation } from "@apollo/client";
import { distributeProportional } from "@tablio/shared";
import { CaretDownIcon as ChevronDown } from "@phosphor-icons/react/dist/csr/CaretDown";
import { CaretUpIcon as ChevronUp } from "@phosphor-icons/react/dist/csr/CaretUp";
import { PencilSimpleIcon as Edit2 } from "@phosphor-icons/react/dist/csr/PencilSimple";
import { SpinnerGapIcon as Loader2 } from "@phosphor-icons/react/dist/csr/SpinnerGap";
import { PackageIcon as Package } from "@phosphor-icons/react/dist/csr/Package";
import { TrashIcon as Trash2 } from "@phosphor-icons/react/dist/csr/Trash";
import { UsersIcon as Users } from "@phosphor-icons/react/dist/csr/Users";
import { useEffect, useMemo, useState } from "react";
import { DELETE_ITEM, SET_ITEM_PARTICIPANTS, UPDATE_ITEM } from "../../graphql/bill";
import { formatCurrency, parseMoneyCents } from "../../lib/currency";
import { Bill } from "../../types/bill";
import { useUnsavedChanges } from "../../hooks/useUnsavedChanges";
import ConfirmDialog, { useConfirm } from "../ui/ConfirmDialog";
import EmptyState from "../ui/EmptyState";
import { useToast } from "../ui/Toast";

export default function ItemsList({ bill, onChange }: { bill: Bill; onChange: () => void }) {
  const format = (cents: number) => formatCurrency(cents, bill.currency);
  const isFinalized = bill.status === "FINALIZED";
  const { ask, dialogProps } = useConfirm();
  const { addToast } = useToast();

  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [deleteItem] = useMutation(DELETE_ITEM, {
    onCompleted: () => {
      setDeletingId(null);
      onChange();
    },
    onError: (err) => {
      setDeletingId(null);
      const isConflict = err.graphQLErrors.some((graphQLError) => graphQLError.extensions?.code === "CONFLICT");
      if (isConflict) {
        addToast("info", "This bill changed in another session. Refreshing latest version.");
        onChange();
        return;
      }
      addToast("error", err.message);
    },
  });

  const handleDelete = (itemId: string, itemName: string) => {
    ask({
      title: `Delete "${itemName}"?`,
      description: "This cannot be undone.",
      confirmLabel: "Delete",
      variant: "danger",
      onConfirm: () => {
        setDeletingId(itemId);
        deleteItem({ variables: { itemId, expectedBillUpdatedAt: bill.updatedAt } });
      },
    });
  };

  if (bill.items.length === 0) {
    return (
      <EmptyState
        icon={Package}
        title="No items yet"
        description="Add items to this bill to start splitting costs."
      />
    );
  }

  return (
    <div className="items-list">
      {bill.items.map((item) => (
        <ItemCard
          key={item.id}
          item={item}
          participants={bill.participants}
          billUpdatedAt={bill.updatedAt}
          onDone={onChange}
          formatter={format}
          onDelete={() => handleDelete(item.id, item.name)}
          disabled={isFinalized}
          isDeleting={deletingId === item.id}
        />
      ))}
      <ConfirmDialog {...dialogProps} />
    </div>
  );
}

function ItemCard({
  item,
  participants,
  billUpdatedAt,
  onDone,
  formatter,
  onDelete,
  disabled,
  isDeleting,
}: {
  item: Bill["items"][number];
  participants: Bill["participants"];
  billUpdatedAt: string;
  onDone: () => void;
  formatter: (cents: number) => string;
  onDelete: () => void;
  disabled: boolean;
  isDeleting?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState(item.name);
  const [editPrice, setEditPrice] = useState((item.unitPriceCents / 100).toFixed(2));
  const [editQty, setEditQty] = useState(item.quantity);
  const [editError, setEditError] = useState<string | null>(null);
  const [shareError, setShareError] = useState<string | null>(null);
  const { addToast } = useToast();

  const [updateItem, { loading: updating }] = useMutation(UPDATE_ITEM, {
    onCompleted: () => {
      setEditing(false);
      onDone();
    },
    onError: (err) => {
      const isConflict = err.graphQLErrors.some((graphQLError) => graphQLError.extensions?.code === "CONFLICT");
      if (isConflict) {
        addToast("info", "This bill changed in another session. Refreshing latest version.");
        onDone();
        return;
      }
      addToast("error", err.message);
    },
  });

  const initialWeights = useMemo(
    () => {
      const byPid = Object.fromEntries(item.shares.map((s) => [s.participantId, s.shareWeight]));
      // Default unshared participants to 0, not 1 — avoids accidental assignment
      participants.forEach((p) => {
        if (byPid[p.id] === undefined) byPid[p.id] = 0;
      });
      return byPid as Record<string, number>;
    },
    [item.shares, participants],
  );

  const [weights, setWeights] = useState<Record<string, number>>(initialWeights);

  useEffect(() => {
    setEditName(item.name);
    setEditPrice((item.unitPriceCents / 100).toFixed(2));
    setEditQty(item.quantity);
    setEditError(null);
  }, [item.name, item.quantity, item.unitPriceCents]);

  useEffect(() => {
    setWeights(initialWeights);
    setShareError(null);
  }, [initialWeights]);

  const isWeightsDirty = useMemo(() => {
    return JSON.stringify(weights) !== JSON.stringify(initialWeights);
  }, [weights, initialWeights]);

  useUnsavedChanges(editing || isWeightsDirty);

  const [setParticipants, { loading: saving, error }] = useMutation(SET_ITEM_PARTICIPANTS, {
    onCompleted: onDone,
    onError: (err) => {
      const isConflict = err.graphQLErrors.some((graphQLError) => graphQLError.extensions?.code === "CONFLICT");
      if (isConflict) {
        addToast("info", "This bill changed in another session. Refreshing latest version.");
        onDone();
        return;
      }
      addToast("error", err.message);
    },
  });

  const handleSaveShares = () => {
    const shares = Object.entries(weights)
      .filter(([, w]) => w > 0)
      .map(([participantId, shareWeight]) => ({ participantId, shareWeight }));
    if (shares.length === 0) {
      setShareError("Choose at least one person for this item.");
      return;
    }
    setShareError(null);
    setParticipants({ variables: { input: { itemId: item.id, shares, expectedBillUpdatedAt: billUpdatedAt } } });
  };

  const handleSaveEdit = () => {
    const unitPriceCents = parseMoneyCents(editPrice);
    const trimmedName = editName.trim();
    if (!trimmedName) {
      setEditError("Item name is required.");
      return;
    }
    if (isNaN(unitPriceCents) || unitPriceCents <= 0) {
      setEditError("Enter a valid price.");
      return;
    }
    const qty = Math.max(1, Math.round(editQty));
    setEditError(null);
    updateItem({
      variables: {
        input: {
          itemId: item.id,
          name: trimmedName,
          unitPriceCents,
          quantity: qty,
          expectedBillUpdatedAt: billUpdatedAt,
        },
      },
    });
  };

  const handleReset = () => {
    const even = Object.fromEntries(participants.map((p) => [p.id, 1]));
    setWeights(even);
  };

  const totalCents = item.unitPriceCents * item.quantity;
  const total = formatter(totalCents);
  const previewWeights = Object.entries(weights).flatMap(([participantId, weight]) =>
    Number.isFinite(weight) && weight > 0 ? [{ participantId, weight }] : [],
  );
  const previewShares = previewWeights.length ? distributeProportional(totalCents, previewWeights) : {};

  const estimatedShare = (pid: string) => {
    return formatter(previewShares[pid] ?? 0);
  };

  const currentShares = item.shares
    .filter((s) => s.shareWeight > 0)
    .map((s) => s.participant?.displayName ?? "Unknown")
    .join(", ");

  return (
    <div className="item-card">
      <div className="item-card-header">
        <div className="item-card-title">
          {editing ? (
            <input
              value={editName}
              onChange={(e) => setEditName(e.target.value.slice(0, 120))}
              aria-label="Item name"
              aria-invalid={editError?.includes("name") || undefined}
              aria-describedby={editError ? `${item.id}-edit-error` : undefined}
              maxLength={120}
              style={{ fontWeight: 600, width: 120 }}
            />
          ) : (
            <h4>{item.name}</h4>
          )}
          {item.quantity > 1 && <span className="hint">×{item.quantity}</span>}
        </div>
        <div className="item-card-controls">
          <span className="item-card-price">{total}</span>
          {!disabled && (
            <div className="item-card-actions">
              <button
                type="button"
                className="ghost small icon-btn"
                onClick={() => setEditing(!editing)}
                title="Edit item"
                aria-label={`Edit ${item.name}`}
              >
                <Edit2 size={14} />
              </button>
              <button
                type="button"
                className="ghost small icon-btn danger"
                onClick={onDelete}
                title="Delete item"
                aria-label={`Delete ${item.name}`}
                disabled={isDeleting}
              >
                {isDeleting ? <Loader2 size={14} className="spin" /> : <Trash2 size={14} />}
              </button>
            </div>
          )}
          <button
            type="button"
            className="ghost small icon-btn"
            onClick={() => setExpanded(!expanded)}
            title={expanded ? "Collapse" : "Expand shares"}
            aria-label={expanded ? `Collapse ${item.name}` : `Expand shares for ${item.name}`}
          >
            {expanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </button>
        </div>
      </div>

      {!expanded && currentShares && (
        <div style={{ padding: "0 14px 12px" }}>
          <p className="hint">
            <Users size={14} style={{ verticalAlign: "middle", marginRight: 4 }} />
            {currentShares}
          </p>
        </div>
      )}

      {editing && (
        <div className="item-card-body">
          <div className="form-grid">
            <label className="inline-label">
              Price
              <input
                type="number"
                step="0.01"
                min="0"
                value={editPrice}
                onChange={(e) => setEditPrice(e.target.value)}
                aria-invalid={editError?.includes("price") || undefined}
                aria-describedby={editError ? `${item.id}-edit-error` : undefined}
              />
            </label>
            <label className="inline-label">
              Quantity
              <input
                type="number"
                value={editQty}
                onChange={(e) => setEditQty(Number(e.target.value))}
                min={1}
              />
            </label>
          </div>
          {editError && <p id={`${item.id}-edit-error`} className="hint error">{editError}</p>}
          <div className="actions" style={{ marginTop: 12 }}>
            <button type="button" className="ghost small" onClick={() => setEditing(false)}>
              Cancel
            </button>
            <button
              type="button"
              className="primary small"
              onClick={handleSaveEdit}
              disabled={updating}
              style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}
            >
              {updating && <Loader2 size={14} className="spin" />}
              Save changes
            </button>
          </div>
        </div>
      )}

      {expanded && !disabled && (
        <div className="item-card-body">
          <p className="card-subtitle">Share weights</p>
          <div className="share-grid">
            {participants.map((p) => (
              <label className="share-row" key={p.id}>
                <span className="label">
                  <Users size={14} /> {p.displayName}
                </span>
                <div className="share-inputs">
                  <input
                    type="number"
                    min={0}
                    value={weights[p.id] ?? 0}
                    onChange={(e) => {
                      setWeights({ ...weights, [p.id]: Math.max(0, Number(e.target.value)) });
                      if (shareError) setShareError(null);
                    }}
                    style={{ width: 60 }}
                    aria-invalid={!!shareError || undefined}
                    aria-describedby={shareError ? `${item.id}-share-error` : undefined}
                  />
                  <span className="hint">≈ {estimatedShare(p.id)}</span>
                </div>
              </label>
            ))}
          </div>
          <div className="actions" style={{ marginTop: 12 }}>
            <button type="button" className="ghost small" onClick={handleReset}>
              Even split
            </button>
            <button 
              type="button" 
              className="primary small" 
              onClick={handleSaveShares} 
              disabled={saving}
              style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}
            >
              {saving && <Loader2 size={14} className="spin" />}
              Save shares
            </button>
          </div>
          {shareError && <p id={`${item.id}-share-error`} className="hint error">{shareError}</p>}
          {error && <p className="hint error">{error.message}</p>}
        </div>
      )}

      {expanded && disabled && (
        <div className="item-card-body">
          <p className="hint">Bill is finalized. Shares cannot be changed.</p>
          <div className="share-grid">
            {item.shares
              .filter((s) => s.shareWeight > 0)
              .map((s) => (
                <div className="share-row" key={s.id}>
                  <span className="label">{s.participant?.displayName ?? s.participantId}</span>
                  <span className="hint">Weight: {s.shareWeight}</span>
                </div>
              ))}
          </div>
        </div>
      )}
    </div>
  );
}
