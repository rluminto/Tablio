import { useMutation } from "@apollo/client";
import { Percent, HandCoins, BadgeMinus, X } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { SET_ADJUSTMENTS } from "../../graphql/bill";
import { formatCurrency, parseMoneyCents } from "../../lib/currency";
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
  const [fieldError, setFieldError] = useState<string | null>(null);
  const formId = useId();
  const { addToast } = useToast();
  const isFinalized = bill.status === "FINALIZED";

  // Sync when bill data changes externally
  useEffect(() => {
    setTaxVal(parseAdj(bill, "TAX"));
    setTipVal(parseAdj(bill, "TIP"));
    setDiscountVal(parseAdj(bill, "DISCOUNT"));
    setFieldError(null);
  }, [bill.adjustments]);

  const [setAdjustments, { loading }] = useMutation(SET_ADJUSTMENTS, {
    onCompleted: () => {
      addToast("success", "Adjustments updated!");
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

  const save = (overrideTax?: string, overrideTip?: string, overrideDiscount?: string) => {
    const tax = overrideTax ?? taxVal;
    const tip = overrideTip ?? tipVal;
    const discount = overrideDiscount ?? discountVal;

    const adjustments: { type: AdjType; amountCents: number; allocation: "SUBTOTAL" }[] = [];
    const [taxCents, tipCents, discountCents] = [tax, tip, discount].map((value) =>
      value.trim().length ? parseMoneyCents(value) : 0,
    );
    if ([taxCents, tipCents, discountCents].some(Number.isNaN)) {
      setFieldError("Use nonnegative amounts with up to two decimal places.");
      return;
    }

    setFieldError(null);

    if (taxCents > 0) adjustments.push({ type: "TAX", amountCents: taxCents, allocation: "SUBTOTAL" });
    if (tipCents > 0) adjustments.push({ type: "TIP", amountCents: tipCents, allocation: "SUBTOTAL" });
    if (discountCents > 0) adjustments.push({ type: "DISCOUNT", amountCents: discountCents, allocation: "SUBTOTAL" });

    setAdjustments({ variables: { input: { billId: bill.id, adjustments, expectedBillUpdatedAt: bill.updatedAt } } });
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
          <label htmlFor={`${formId}-tax`} className="adj-card-label">Tax</label>
          <div className="adj-input-row">
            <span className="adj-dollar">$</span>
            <input
              id={`${formId}-tax`}
              type="number"
              step="0.01"
              min="0"
              value={taxVal}
              onChange={(e) => { setTaxVal(e.target.value); if (fieldError) setFieldError(null); }}
              onBlur={() => save()}
              onKeyDown={(e) => e.key === "Enter" && save()}
              placeholder="0.00"
              disabled={loading}
              aria-label="Tax amount"
              aria-invalid={!!fieldError || undefined}
              aria-describedby={fieldError ? `${formId}-adjustment-error` : undefined}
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
          <label htmlFor={`${formId}-tip`} className="adj-card-label">Tip</label>
          <div className="adj-input-row">
            <span className="adj-dollar">$</span>
            <input
              id={`${formId}-tip`}
              type="number"
              step="0.01"
              min="0"
              value={tipVal}
              onChange={(e) => { setTipVal(e.target.value); if (fieldError) setFieldError(null); }}
              onBlur={() => save()}
              onKeyDown={(e) => e.key === "Enter" && save()}
              placeholder="0.00"
              disabled={loading}
              aria-label="Tip amount"
              aria-invalid={!!fieldError || undefined}
              aria-describedby={fieldError ? `${formId}-adjustment-error` : undefined}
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
          <label htmlFor={`${formId}-discount`} className="adj-card-label">Discount</label>
          <div className="adj-input-row">
            <span className="adj-dollar">$</span>
            <input
              id={`${formId}-discount`}
              type="number"
              step="0.01"
              min="0"
              value={discountVal}
              onChange={(e) => { setDiscountVal(e.target.value); if (fieldError) setFieldError(null); }}
              onBlur={() => save()}
              onKeyDown={(e) => e.key === "Enter" && save()}
              placeholder="0.00"
              disabled={loading}
              aria-label="Discount amount"
              aria-invalid={!!fieldError || undefined}
              aria-describedby={fieldError ? `${formId}-adjustment-error` : undefined}
            />
            {discountVal && (
              <button type="button" className="adj-clear" onClick={() => clearField("DISCOUNT")} aria-label="Remove discount">
                <X size={14} />
              </button>
            )}
          </div>
        </div>
      </div>
      {fieldError && (
        <p id={`${formId}-adjustment-error`} className="hint error adjustment-error">
          {fieldError}
        </p>
      )}
    </div>
  );
}
