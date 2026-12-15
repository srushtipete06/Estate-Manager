import { useEffect, useRef } from "react";

/**
 * A tiny app-wide signal: call notifyDataChanged() after creating or changing
 * something (a project, a user, …) so screens that summarise data, such as the
 * dashboard, reload instead of showing stale numbers.
 */
const EVENT = "estate:data-changed";

export function notifyDataChanged() {
  window.dispatchEvent(new Event(EVENT));
}

/** Runs `onChange` whenever data changes, or the window regains focus. */
export function useDataChanged(onChange: () => void) {
  const latest = useRef(onChange);
  latest.current = onChange;

  useEffect(() => {
    const handler = () => latest.current();
    window.addEventListener(EVENT, handler);
    window.addEventListener("focus", handler);
    return () => {
      window.removeEventListener(EVENT, handler);
      window.removeEventListener("focus", handler);
    };
  }, []);
}
