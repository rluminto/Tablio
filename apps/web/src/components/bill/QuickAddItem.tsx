import { useMutation } from "@apollo/client";
import { DollarSign, Minus, Plus, ShoppingBag, X } from "lucide-react";
import { useEffect, useState } from "react";
import { ADD_ITEM } from "../../graphql/bill";
import { formatCurrency } from "../../lib/currency";
import { Bill } from "../../types/bill";

interface QuickAddItemProps {
  billId: string;
  participants: Bill["participants"];
  currency?: string;
  onDone: () => void;
}

export default function QuickAddItem({ billId, participants, currency, onDone }: QuickAddItemProps) {
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [selectedParticipants, setSelectedParticipants] = useState<Set<string>>(
    new Set(participants.map((p) => p.id))
  );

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

  const [addItem, { loading }] = useMutation(ADD_ITEM);

  const priceCents = Math.round(parseFloat(price || "0") * 100);
  const priceInvalid = price !== "" && (isNaN(priceCents) || priceCents <= 0);
  const isValid = name.trim() && priceCents > 0 && selectedParticipants.size > 0;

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
        },
      },
    });

    if (result.data?.addItem?.id) {
      // Reset form
      setName("");
      setPrice("");
      setQuantity(1);
      onDone();
    }
  };

  const perPersonCents = selectedParticipants.size > 0
    ? Math.round((priceCents * quantity) / selectedParticipants.size)
    : 0;

  return (
    <form onSubmit={handleSubmit} className="quick-add-form">
      <div className="quick-add-main">
        <div className="quick-add-icon">
          <ShoppingBag size={20} />
        </div>
        
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Item name (e.g., Pizza, Drinks)"
          className="quick-add-name"
          autoComplete="off"
          aria-label="Item name"
        />
        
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
          />
        </div>
        {priceInvalid && (
          <span className="hint error" style={{ fontSize: 12 }}>Enter a valid price</span>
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
      </div>

      {/* Live preview */}
      {priceCents > 0 && selectedParticipants.size > 0 && (
        <div className="quick-add-preview">
          <span className="hint">
            {quantity > 1 ? `${quantity} × ` : ""}{formatCurrency(priceCents, currency)}{quantity > 1 ? ` = ${formatCurrency(priceCents * quantity, currency)}` : ""} ÷ {selectedParticipants.size} = 
          </span>
          <strong className="per-person">
            {formatCurrency(perPersonCents, currency)}/person
          </strong>
        </div>
      )}
    </form>
  );
}
