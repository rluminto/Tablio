import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { ReceiptIcon as Receipt } from "@phosphor-icons/react/dist/csr/Receipt";
import EmptyState from "../EmptyState";

describe("EmptyState", () => {
  it("renders title and icon", () => {
    render(<EmptyState icon={Receipt} title="No bills yet" />);
    expect(screen.getByRole("status")).toBeInTheDocument();
    expect(screen.getByText("No bills yet")).toBeInTheDocument();
  });

  it("renders optional description", () => {
    render(
      <EmptyState
        icon={Receipt}
        title="Empty"
        description="Create your first bill to get started."
      />,
    );
    expect(screen.getByText("Create your first bill to get started.")).toBeInTheDocument();
  });

  it("does not render description when not provided", () => {
    const { container } = render(<EmptyState icon={Receipt} title="Empty" />);
    expect(container.querySelector(".empty-state-description")).not.toBeInTheDocument();
  });

  it("renders optional action slot", () => {
    render(
      <EmptyState
        icon={Receipt}
        title="Empty"
        action={<button>Create Bill</button>}
      />,
    );
    expect(screen.getByRole("button", { name: "Create Bill" })).toBeInTheDocument();
  });

  it("hides the icon from assistive technology", () => {
    const { container } = render(<EmptyState icon={Receipt} title="T" />);
    expect(container.querySelector("[aria-hidden='true']")).toBeInTheDocument();
  });
});
