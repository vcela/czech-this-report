import { useEffect, useRef } from "react";

/** On a phone the row of tabs scrolls sideways: keep the current one visible without moving the page. */
export function useCurrentInView(path: string) {
  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = nav.current;
    const tab = el?.querySelector<HTMLElement>("[aria-current]");
    if (el && tab) el.scrollLeft += tab.getBoundingClientRect().left - el.getBoundingClientRect().left - 24;
  }, [path]);
  return nav;
}
