import { useEffect } from "react";

/**
 * Sets `document.title` for the current page.
 * Appends " – Tablio" unless the title is exactly "Tablio".
 */
export function useDocumentTitle(title: string) {
  useEffect(() => {
    const suffix = " – Tablio";
    document.title = title === "Tablio" ? title : `${title}${suffix}`;
    return () => {
      document.title = "Tablio";
    };
  }, [title]);
}
