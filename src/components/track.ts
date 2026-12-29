import type { CLIENT_EVENTS } from "@/lib/usage";

export function track(kind: (typeof CLIENT_EVENTS)[number] | `client:${string}`): void {
  try {
    navigator.sendBeacon("/api/track", kind);
  } catch {
    /* statistics must never break the page */
  }
}
