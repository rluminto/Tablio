import { SUPPORTED_CURRENCIES } from "../../lib/currency";

type CurrencySelectProps = {
  value: string;
  onChange: (currency: string) => void;
  label?: string;
  ariaLabel?: string;
  disabled?: boolean;
  compact?: boolean;
};

export default function CurrencySelect({
  value,
  onChange,
  label = "Currency",
  ariaLabel,
  disabled = false,
  compact = false,
}: CurrencySelectProps) {
  const select = (
    <select
      value={value}
      onChange={(event) => onChange(event.target.value)}
      aria-label={ariaLabel ?? (label ? undefined : "Currency")}
      disabled={disabled}
    >
      {SUPPORTED_CURRENCIES.map((currency) => (
        <option key={currency.code} value={currency.code}>
          {currency.code} - {currency.label}
        </option>
      ))}
    </select>
  );

  if (!label) {
    return (
      <div className={`currency-select-field${compact ? " compact" : ""}`}>
        {select}
      </div>
    );
  }

  return (
    <label className={`currency-select-field${compact ? " compact" : ""}`}>
      <span>{label}</span>
      {select}
    </label>
  );
}
