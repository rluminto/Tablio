import { describe, it, expect, afterEach } from "vitest";
import { renderHook } from "@testing-library/react";
import { useDocumentTitle } from "../useDocumentTitle";

describe("useDocumentTitle", () => {
  afterEach(() => {
    document.title = "Tablio";
  });

  it("sets document title with suffix", () => {
    renderHook(() => useDocumentTitle("Dashboard"));
    expect(document.title).toBe("Dashboard – Tablio");
  });

  it("does not add suffix for 'Tablio'", () => {
    renderHook(() => useDocumentTitle("Tablio"));
    expect(document.title).toBe("Tablio");
  });

  it("restores title on unmount", () => {
    const { unmount } = renderHook(() => useDocumentTitle("Settings"));
    expect(document.title).toBe("Settings – Tablio");
    unmount();
    expect(document.title).toBe("Tablio");
  });

  it("updates title when input changes", () => {
    const { rerender } = renderHook(({ title }) => useDocumentTitle(title), {
      initialProps: { title: "Page A" },
    });
    expect(document.title).toBe("Page A – Tablio");

    rerender({ title: "Page B" });
    expect(document.title).toBe("Page B – Tablio");
  });
});
