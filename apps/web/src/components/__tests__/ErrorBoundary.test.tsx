import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ErrorBoundary from "../ErrorBoundary";
import { reportClientError } from "../../lib/error-reporting";

vi.mock("../../lib/error-reporting", () => ({
  reportClientError: vi.fn(),
}));

function ThrowingView({ shouldThrow = true }: { shouldThrow?: boolean }) {
  if (shouldThrow) {
    throw new Error("Render exploded");
  }

  return <div>Recovered content</div>;
}

function RecoverableBoundary() {
  const [shouldThrow, setShouldThrow] = useState(true);

  return (
    <>
      <button type="button" onClick={() => setShouldThrow(false)}>
        Stop throwing
      </button>
      <ErrorBoundary>
        <ThrowingView shouldThrow={shouldThrow} />
      </ErrorBoundary>
    </>
  );
}

describe("ErrorBoundary", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });

  it("renders a branded recovery screen and reports the crash", () => {
    render(
      <ErrorBoundary>
        <ThrowingView />
      </ErrorBoundary>,
    );

    expect(screen.getByRole("alert")).toHaveAccessibleName(
      "Something went wrong",
    );
    expect(screen.getByText(/unexpected error occurred/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /try again/i })).toBeEnabled();
    expect(screen.getByRole("link", { name: /go home/i })).toHaveAttribute(
      "href",
      "/",
    );
    expect(reportClientError).toHaveBeenCalledWith(
      expect.any(Error),
      expect.objectContaining({ source: "react-error-boundary" }),
    );
  });

  it("supports caller-provided fallback UI", () => {
    render(
      <ErrorBoundary fallback={<div role="alert">Custom fallback</div>}>
        <ThrowingView />
      </ErrorBoundary>,
    );

    expect(screen.getByRole("alert")).toHaveTextContent("Custom fallback");
    expect(screen.queryByText("Something went wrong")).not.toBeInTheDocument();
    expect(reportClientError).toHaveBeenCalledTimes(1);
  });

  it("can recover when the underlying render path is fixed", () => {
    render(<RecoverableBoundary />);

    fireEvent.click(screen.getByRole("button", { name: /stop throwing/i }));
    fireEvent.click(screen.getByRole("button", { name: /try again/i }));

    expect(screen.getByText("Recovered content")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
