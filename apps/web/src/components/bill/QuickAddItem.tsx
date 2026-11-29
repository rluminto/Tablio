import { useMutation } from "@apollo/client";
import { distributeEven } from "@tablio/shared";
import { CurrencyDollarIcon as DollarSign } from "@phosphor-icons/react/dist/csr/CurrencyDollar";
import { MinusIcon as Minus } from "@phosphor-icons/react/dist/csr/Minus";
import { PlusIcon as Plus } from "@phosphor-icons/react/dist/csr/Plus";
import { ShoppingBagIcon as ShoppingBag } from "@phosphor-icons/react/dist/csr/ShoppingBag";
import { XIcon as X } from "@phosphor-icons/react/dist/csr/X";
import { useEffect, useState } from "react";
import { ADD_ITEM } from "../../graphql/bill";
import { formatCurrency, parseMoneyCents } from "../../lib/currency";
import { Bill } from "../../types/bill";
import { useToast } from "../ui/Toast";

interface QuickAddItemProps {
  billId: string;
  billUpdatedAt: string;
  participants: Bill["participants"];
  currency?: string;
  onDone: () => void;
}

export default function QuickAddItem({ billId, billUpdatedAt, participants, currency, onDone }: QuickAddItemProps) {
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [attemptedSubmit, setAttemptedSubmit] = useState(false);
  const [selectedParticipants, setSelectedParticipants] = useState<Set<string>>(
    new Set(participants.map((p) => p.id))
  );
  const { addToast } = useToast();

  // Auto-include newly added participants
  useEffect(() => {
    setSelectedParticipants((prev) => {
      const next = new Set(prev);
      for (const p of participants) {
        if (!next.has(p.id)) next.add(p.id);
      }
      // Remove participants no longer on the bill
      for (const id of next) {
        if (!participants.some((p) => p.id === id)) next.delete(id);
      }
      return next;
    });
  }, [participants]);

  const [addItem, { loading }] = useMutation(ADD_ITEM, {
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

  const priceCents = parseMoneyCents(price);
  const priceInvalid = price !== "" && (isNaN(priceCents) || priceCents <= 0);
  const nameInvalid = attemptedSubmit && !name.trim();
  const shareInvalid = attemptedSubmit && selectedParticipants.size === 0;
  const lineTotal = priceCents * quantity;
  const isValid = name.trim() && priceCents > 0 && lineTotal <= 2_147_483_647 && selectedParticipants.size > 0;

  const toggleParticipant = (id: string) => {
    const next = new Set(selectedParticipants);
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    setSelectedParticipants(next);
  };

  const selectAll = () => {
    setSelectedParticipants(new Set(participants.map((p) => p.id)));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAttemptedSubmit(true);
    if (!isValid) return;

    const shares = Array.from(selectedParticipants).map((participantId) => ({
      participantId,
      shareWeight: 1,
    }));

    const result = await addItem({
      variables: {
        input: {
          billId,
          name: name.trim(),
          unitPriceCents: priceCents,
          quantity,
          shares,
          expectedBillUpdatedAt: billUpdatedAt,
        },
      },
    });

    if (result.data?.addItem?.id) {
      // Reset form
      setName("");
      setPrice("");
      setQuantity(1);
      setAttemptedSubmit(false);
      onDone();
    }
  };

  const preview = priceCents > 0 && lineTotal <= 2_147_483_647 && selectedParticipants.size > 0
    ? Object.values(distributeEven(lineTotal, [...selectedParticipants]))
    : [];
  const least = Math.min(...preview);
  const most = Math.max(...preview);

  return (
    <form onSubmit={handleSubmit} className="quick-add-form">
      <div className="quick-add-main">
        <div className="quick-add-icon">
          <ShoppingBag size={20} />
        </div>
        
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value.slice(0, 120))}
          placeholder="Item name (e.g., Pizza, Drinks)"
          className="quick-add-name"
          autoComplete="off"
          aria-label="Item name"
          aria-invalid={nameInvalid || undefined}
          aria-describedby={nameInvalid ? "quick-add-name-error" : undefined}
          maxLength={120}
        />
        {nameInvalid && (
          <span id="quick-add-name-error" className="hint error quick-add-error">Name is required</span>
        )}
        
        <div className="quick-add-price">
          <DollarSign size={16} />
          <input
            type="number"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            placeholder="0.00"
            step="0.01"
            min="0"
            aria-label="Price"
            aria-invalid={priceInvalid || undefined}
            aria-describedby={priceInvalid ? "quick-add-price-error" : undefined}
          />
        </div>
        {priceInvalid && (
          <span id="quick-add-price-error" className="hint error quick-add-error">Enter a valid price</span>
        )}

        <div className="quantity-stepper" aria-label="Quantity">
          <button
            type="button"
            className="stepper-btn"
            onClick={() => setQuantity((q) => Math.max(1, q - 1))}
            disabled={quantity <= 1}
            aria-label="Decrease quantity"
          >
            <Minus size={14} />
          </button>
          <span className="stepper-value">{quantity}</span>
          <button
            type="button"
            className="stepper-btn"
            onClick={() => setQuantity((q) => q + 1)}
            aria-label="Increase quantity"
          >
            <Plus size={14} />
          </button>
        </div>

        <button 
          type="submit" 
          className="primary quick-add-btn"
          disabled={!isValid || loading}
          aria-label="Add item"
        >
          <Plus size={18} />
        </button>
      </div>

      {/* Participant selection */}
      <div className="quick-add-participants">
        <div className="quick-add-participants-header">
          <span className="hint">Split between:</span>
          {selectedParticipants.size !== participants.length && (
            <button type="button" className="ghost tiny" onClick={selectAll}>
              Select all
            </button>
          )}
        </div>
        <div className="participant-toggles">
          {participants.map((p) => {
            const selected = selectedParticipants.has(p.id);
            return (
              <button
                key={p.id}
                type="button"
                className={`participant-toggle ${selected ? "selected" : ""}`}
                onClick={() => toggleParticipant(p.id)}
                aria-pressed={selected}
                aria-label={`${p.displayName} – ${selected ? "included" : "excluded"}`}
              >
                <span className="participant-avatar small">
                  {p.displayName.charAt(0).toUpperCase()}
                </span>
                <span className="participant-name">{p.displayName}</span>
                {selected && <X size={14} className="deselect-icon" />}
              </button>
            );
          })}
        </div>
        {shareInvalid && (
          <p className="hint error quick-add-error">Choose at least one person for this item.</p>
        )}
      </div>

      {/* Live preview */}
      {preview.length > 0 && (
        <div className="quick-add-preview">
          <span className="hint">
            {quantity > 1 ? `${quantity} × ` : ""}{formatCurrency(priceCents, currency)}{quantity > 1 ? ` = ${formatCurrency(priceCents * quantity, currency)}` : ""} ÷ {selectedParticipants.size} = 
          </span>
          <strong className="per-person">
            {least === most ? formatCurrency(least, currency) : `${formatCurrency(least, currency)}–${formatCurrency(most, currency)}`}/person
          </strong>
        </div>
      )}
    </form>
  );
}
