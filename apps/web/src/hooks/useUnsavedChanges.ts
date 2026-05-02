import { useEffect } from "react";
import { useBlocker } from "react-router-dom";

/**
 * Prevents route transitions and browser reloads when there are unsaved changes.
 * 
 * @param isDirty boolean indicating if there's unsaved state
 * @param message optional message (many browsers ignore this but good for fallback)
 */
export function useUnsavedChanges(
  isDirty: boolean,
  message = "You have unsaved changes. Are you sure you want to leave?",
) {
  // Block React Router navigation
  useBlocker(
    ({ currentLocation, nextLocation }) =>
      isDirty && currentLocation.pathname !== nextLocation.pathname
  );

  // Block native browser reload / tab close
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isDirty) {
        e.preventDefault();
        e.returnValue = message; // Chrome deprecated showing custom messages, but it still triggers the prompt
        return message; 
      }
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [isDirty, message]);
}