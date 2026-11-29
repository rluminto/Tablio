import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import LoadingSkeleton from "../LoadingSkeleton";

describe("LoadingSkeleton", () => {
  it("renders with default message", () => {
    render(<LoadingSkeleton />);
    expect(screen.getByRole("status")).toBeInTheDocument();
    expect(screen.getByText("Loading...")).toBeInTheDocument();
  });

  it("renders custom message", () => {
    render(<LoadingSkeleton message="Fetching data..." />);
    expect(screen.getByText("Fetching data...")).toBeInTheDocument();
  });

  it("wraps in fullpage container when fullPage is true", () => {
    const { container } = render(<LoadingSkeleton fullPage />);
    expect(container.querySelector(".loading-fullpage")).toBeInTheDocument();
  });

  it("does not wrap in fullpage container by default", () => {
    const { container } = render(<LoadingSkeleton />);
    expect(container.querySelector(".loading-fullpage")).not.toBeInTheDocument();
  });

  it("has accessible role=status and aria-live=polite", () => {
    render(<LoadingSkeleton />);
    const el = screen.getByRole("status");
    expect(el).toHaveAttribute("aria-live", "polite");
  });
});
