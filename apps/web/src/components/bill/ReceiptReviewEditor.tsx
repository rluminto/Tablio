import { WarningCircleIcon as CircleAlert } from "@phosphor-icons/react/dist/csr/WarningCircle";
import { CheckCircleIcon as CircleCheck } from "@phosphor-icons/react/dist/csr/CheckCircle";
import { PlusIcon as Plus } from "@phosphor-icons/react/dist/csr/Plus";
import { TrashIcon as Trash2 } from "@phosphor-icons/react/dist/csr/Trash";
import { useId, useState, type FormEvent } from "react";
import { maxReceiptCents, maxReceiptLines, reconcileReceipt, type ReceiptDraft } from "@tablio/shared";
import { formatCurrency, parseMoneyCents } from "../../lib/currency";
import Button from "../ui/Button";

const totals = [
  ["discountCents", "Discounts"],
  ["subtotalCents", "Subtotal after discounts"],
  ["taxCents", "Tax"],
  ["tipCents", "Tip"],
  ["totalCents", "Grand total"],
] as const;

function amountText(value: number | null) {
  return value === null ? "" : (value / 100).toFixed(2);
}

function toCents(value: string) {
  const cents = parseMoneyCents(value);
  return Number.isFinite(cents) && cents <= maxReceiptCents ? cents : null;
}

interface Props {
  initial: ReceiptDraft;
  billCurrency: string;
  modelNeedsReview: boolean;
  applying: boolean;
  onApply: (draft: ReceiptDraft) => Promise<void>;
}

export default function ReceiptReviewEditor({ initial, billCurrency, modelNeedsReview, applying, onApply }: Props) {
  const issuesId = useId();
  const [currency, setCurrency] = useState(initial.currency ?? "");
  const [fields, setFields] = useState(() => Object.fromEntries(totals.map(([key]) => [key, amountText(initial[key])])));
  const [rows, setRows] = useState(() => initial.items.map((item, id) => ({
    id, name: item.name, quantity: String(item.quantity ?? ""), amount: amountText(item.lineTotalCents),
  })));
  const [nextId, setNextId] = useState(initial.items.length);
  const receipt: ReceiptDraft = {
    currency: /^[A-Z]{3}$/.test(currency) ? currency : null,
    items: rows.map(({ name, quantity, amount }) => {
      const qty = Number(quantity);
      return { name: name.trim(), quantity: qty > 0 && qty <= 10_000 ? qty : null, lineTotalCents: toCents(amount) };
    }),
    discountCents: toCents(fields.discountCents),
    subtotalCents: toCents(fields.subtotalCents),
    taxCents: toCents(fields.taxCents),
    tipCents: toCents(fields.tipCents),
    totalCents: toCents(fields.totalCents),
  };
  const check = reconcileReceipt(receipt, billCurrency);
  const hasPaidItems = receipt.items.some(({ lineTotalCents }) => (lineTotalCents ?? 0) > 0);
  const money = (cents: number) => formatCurrency(cents, billCurrency);
  const totalDelta = check.totalDeltaCents ?? 0;
  const totalMismatch = totalDelta !== 0;
  const calculatedTotal = check.totalDeltaCents !== null && receipt.totalCents !== null ? receipt.totalCents + totalDelta : null;
  const issues = [
    !check.currencyMatches && `Enter the receipt currency. It must match the bill’s ${billCurrency}.`,
    check.hasMissingItems && "Fill in each item’s name, quantity, and line amount.",
    (check.subtotalDeltaCents === null || check.totalDeltaCents === null) && "Fill in all amounts. Enter 0 for charges absent from the receipt.",
    check.subtotalDeltaCents !== null && check.subtotalDeltaCents !== 0 &&
      `Items minus discounts differ from the subtotal by ${money(Math.abs(check.subtotalDeltaCents))}.`,
    totalMismatch &&
      `Subtotal plus tax and tip differs from the grand total by ${money(Math.abs(totalDelta))}.`,
    !hasPaidItems && !check.hasMissingItems && "Enter at least one paid item.",
  ].filter((issue): issue is string => typeof issue === "string");

  function changeRow(id: number, field: "name" | "quantity" | "amount", value: string) {
    setRows((current) => current.map((row) => row.id === id ? { ...row, [field]: value } : row));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (check.exact && hasPaidItems) await onApply(receipt);
  }

  return (
    <form className="receipt-editor stack" onSubmit={submit} noValidate>
      {modelNeedsReview && <p className="hint">The scan flagged unclear text. Check the items and amounts against the receipt.</p>}
      <fieldset className="receipt-fields" disabled={applying}>
        <legend className="sr-only">Receipt details</legend>
        <div className={`receipt-check${issues.length ? " has-issues" : ""}`}>
          <div className="receipt-check-result" id={issuesId} aria-live="polite" aria-atomic="true">
            {issues.length > 0 ? <>
              <p><CircleAlert size={17} aria-hidden="true" /> Check the receipt</p>
              {issues.length === 1 ? <span>{issues[0]}</span> :
                <ul className="receipt-issues">{issues.map((issue) => <li key={issue}>{issue}</li>)}</ul>}
            </> : <p><CircleCheck size={17} aria-hidden="true" /> Receipt totals balance.</p>}
          </div>
          {receipt.totalCents !== null && calculatedTotal !== null && (
            <dl className="receipt-comparison" aria-live="polite">
              <div><dt>Printed total</dt><dd>{money(receipt.totalCents)}</dd></div>
              <div><dt>Calculated total</dt><dd>{money(calculatedTotal)}</dd></div>
              <div><dt>Difference</dt><dd>{money(Math.abs(totalDelta))}</dd></div>
            </dl>
          )}
        </div>
        <label className="field receipt-grand-total">
            Grand total
            <input inputMode="decimal" value={fields.totalCents} aria-describedby={issuesId}
              onChange={(event) => setFields({ ...fields, totalCents: event.target.value })}
              aria-invalid={receipt.totalCents === null || totalMismatch}
            />
        </label>
        <div className="receipt-rows">
          {rows.map(({ id, name, quantity, amount }, index) => (
            <div className="receipt-line" key={id}>
              <label className="field">
                Item {index + 1}
                <input value={name} maxLength={100} onChange={(event) => changeRow(id, "name", event.target.value)} />
              </label>
              <label className="field">
                Qty
                <input aria-label={`Item ${index + 1} quantity`} inputMode="decimal" value={quantity}
                  onChange={(event) => changeRow(id, "quantity", event.target.value)} />
              </label>
              <label className="field">
                Line amount
                <input aria-label={`Item ${index + 1} line amount`} inputMode="decimal" value={amount}
                  onChange={(event) => changeRow(id, "amount", event.target.value)} />
              </label>
              <Button size="icon" variant="quiet" aria-label={`Remove receipt item ${index + 1}`}
                onClick={() => setRows((current) => current.filter((row) => row.id !== id))}>
                <Trash2 size={16} aria-hidden="true" />
              </Button>
            </div>
          ))}
        </div>
        <Button size="sm" variant="quiet" disabled={rows.length >= maxReceiptLines}
          onClick={() => {
            setRows((current) => [...current, { id: nextId, name: "", quantity: "1", amount: "" }]);
            setNextId((id) => id + 1);
          }}>
          <Plus size={15} aria-hidden="true" /> Add receipt line
        </Button>
        <div className="receipt-totals">
          <label className="field">
            Currency
            <input value={currency} maxLength={3} placeholder={billCurrency} aria-invalid={!check.currencyMatches}
              onChange={(event) => setCurrency(event.target.value.toUpperCase())}
            />
          </label>
          {totals.filter(([key]) => key !== "totalCents").map(([key, label]) => (
            <label className="field" key={key}>
              {label}
              <input inputMode="decimal" value={fields[key]} onChange={(event) => setFields({ ...fields, [key]: event.target.value })}
                aria-invalid={receipt[key] === null || (key === "subtotalCents" && Boolean(check.subtotalDeltaCents))}
              />
            </label>
          ))}
        </div>
      </fieldset>
      <div className="receipt-actions">
        <Button variant="primary" type="submit" disabled={!check.exact || !hasPaidItems || applying}>
          {applying ? "Adding items…" : "Add receipt to bill"}
        </Button>
        <p className="hint" aria-live="polite">{issues.length
          ? "Correct the highlighted amounts and receipt details before adding items."
          : "Imported items start with an even split."}</p>
      </div>
    </form>
  );
}
