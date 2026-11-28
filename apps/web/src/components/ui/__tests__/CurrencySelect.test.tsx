import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import CurrencySelect from "../CurrencySelect";

describe("CurrencySelect", () => {
  it("renders supported currencies with an accessible label", () => {
    render(<CurrencySelect value="USD" onChange={() => undefined} />);

    const select = screen.getByLabelText("Currency");
    expect(select).toHaveValue("USD");
    expect(screen.getByRole("option", { name: "EUR - Euro" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "JPY - Japanese Yen" })).toBeInTheDocument();
  });

  it("reports selected currency changes", () => {
    const onChange = vi.fn();
    render(<CurrencySelect value="USD" onChange={onChange} ariaLabel="Bill currency" label="" />);

    fireEvent.change(screen.getByLabelText("Bill currency"), { target: { value: "GBP" } });

    expect(onChange).toHaveBeenCalledWith("GBP");
  });
});
