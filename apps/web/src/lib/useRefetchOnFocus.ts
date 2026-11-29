import { useEffect } from "react";

export function useRefetchOnFocus(refetch: () => Promise<unknown>, enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    const refresh = () => {
      if (document.visibilityState === "visible") void refetch().catch(() => undefined);
    };
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, [enabled, refetch]);
}
