import { useMutation } from "@apollo/client";
import { Percent, HandCoins, BadgeMinus, X } from "lucide-react";
import { useEffect, useState } from "react";
import { SET_ADJUSTMENTS } from "../../graphql/bill";
import { formatCurrency } from "../../lib/currency";
import { Bill } from "../../types/bill";
import { useToast } from "../ui/Toast";

type AdjType = "TAX" | "TIP" | "DISCOUNT";

function parseAdj(bill: Bill, type: AdjType) {
  const existing = bill.adjustments.find((a) => a.type === type);
  return existing ? (existing.amountCents / 100).toFixed(2) : "";
}

export default function AdjustmentsForm({ bill, onDone }: { bill: Bill; onDone: () => void }) {
  const [taxVal, setTaxVal] = useState(() => parseAdj(bill, "TAX"));
  const [tipVal, setTipVal] = useState(() => parseAdj(bill, "TIP"));
  const [discountVal, setDiscountVal] = useState(() => parseAdj(bill, "DISCOUNT"));
  const { addToast } = useToast();
  const isFinalized = bill.status === "FINALIZED";

  // Sync when bill data changes externally
  useEffect(() => {
    setTaxVal(parseAdj(bill, "TAX"));
    setTipVal(parseAdj(bill, "TIP"));
    setDiscountVal(parseAdj(bill, "DISCOUNT"));
  }, [bill.adjustments]);

  const [setAdjustments, { loading }] = useMutation(SET_ADJUSTMENTS, {
    onCompleted: () => {
      addToast("success", "Adjustments updated!");
      onDone();
    },
    onError: (err) => addToast("error", err.message),
  });

  const save = (overrideTax?: string, overrideTip?: string, overrideDiscount?: string) => {
    const tax = overrideTax ?? taxVal;
    const tip = overrideTip ?? tipVal;
    const discount = overrideDiscount ?? discountVal;

    const adjustments: { type: AdjType; amountCents: number; allocation: "SUBTOTAL" }[] = [];
    const taxCents = Math.round(parseFloat(tax || "0") * 100);
    const tipCents = Math.round(parseFloat(tip || "0") * 100);
    const discountCents = Math.round(parseFloat(discount || "0") * 100);

    if (taxCents > 0) adjustments.push({ type: "TAX", amountCents: taxCents, allocation: "SUBTOTAL" });
    if (tipCents > 0) adjustments.push({ type: "TIP", amountCents: tipCents, allocation: "SUBTOTAL" });
    if (discountCents > 0) adjustments.push({ type: "DISCOUNT", amountCents: discountCents, allocation: "SUBTOTAL" });

    setAdjustments({ variables: { input: { billId: bill.id, adjustments } } });
  };

  const clearField = (type: AdjType) => {
    if (type === "TAX") { setTaxVal(""); save("", undefined, undefined); }
    else if (type === "TIP") { setTipVal(""); save(undefined, "", undefined); }
    else { setDiscountVal(""); save(undefined, undefined, ""); }
  };

  if (isFinalized) {
    // Read-only view
    return (
      <div className="adj-cards">
        {bill.adjustments.map((a) => (
          <div key={a.id} className="adj-card readonly">
            <div className="adj-card-icon">
              {a.type === "TAX" ? <Percent size={16} /> : a.type === "TIP" ? <HandCoins size={16} /> : <BadgeMinus size={16} />}
            </div>
            <div className="adj-card-body">
              <span className="adj-card-label">{a.type === "TAX" ? "Tax" : a.type === "TIP" ? "Tip" : "Discount"}</span>
              <span className="adj-card-value">{formatCurrency(a.amountCents, bill.currency)}</span>
            </div>
          </div>
        ))}
        {bill.adjustments.length === 0 && <p className="hint">No adjustments</p>}
      </div>
    );
  }

  return (
    <div className="adj-cards">
      {/* TAX */}
      <div className={`adj-card ${taxVal ? "has-value" : ""}`}>
        <div className="adj-card-icon tax"><Percent size={16} /></div>
        <div className="adj-card-body">
          <label className="adj-card-label">Tax</label>
          <div className="adj-input-row">
            <span className="adj-dollar">$</span>
            <input
              type="number"
              step="0.01"
              min="0"
              value={taxVal}
              onChange={(e) => setTaxVal(e.target.value)}
              onBlur={() => save()}
              onKeyDown={(e) => e.key === "Enter" && save()}
              placeholder="0.00"
              disabled={loading}
              aria-label="Tax amount"
            />
            {taxVal && (
              <button type="button" className="adj-clear" onClick={() => clearField("TAX")} aria-label="Remove tax">
                <X size={14} />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* TIP */}
      <div className={`adj-card ${tipVal ? "has-value" : ""}`}>
        <div className="adj-card-icon tip"><HandCoins size={16} /></div>
        <div className="adj-card-body">
          <label className="adj-card-label">Tip</label>
          <div className="adj-input-row">
            <span className="adj-dollar">$</span>
            <input
              type="number"
              step="0.01"
              min="0"
              value={tipVal}
              onChange={(e) => setTipVal(e.target.value)}
              onBlur={() => save()}
              onKeyDown={(e) => e.key === "Enter" && save()}
              placeholder="0.00"
              disabled={loading}
              aria-label="Tip amount"
            />
            {tipVal && (
              <button type="button" className="adj-clear" onClick={() => clearField("TIP")} aria-label="Remove tip">
                <X size={14} />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* DISCOUNT */}
      <div className={`adj-card ${discountVal ? "has-value" : ""}`}>
        <div className="adj-card-icon discount"><BadgeMinus size={16} /></div>
        <div className="adj-card-body">
          <label className="adj-card-label">Discount</label>
          <div className="adj-input-row">
            <span className="adj-dollar">$</span>
            <input
              type="number"
              step="0.01"
              min="0"
              value={discountVal}
              onChange={(e) => setDiscountVal(e.target.value)}
              onBlur={() => save()}
              onKeyDown={(e) => e.key === "Enter" && save()}
              placeholder="0.00"
              disabled={loading}
              aria-label="Discount amount"
            />
            {discountVal && (
              <button type="button" className="adj-clear" onClick={() => clearField("DISCOUNT")} aria-label="Remove discount">
                <X size={14} />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
