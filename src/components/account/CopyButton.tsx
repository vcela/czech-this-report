"use client";

import { useState } from "react";

export function CopyButton({ text, label, copied, small }: { text: string; label: string; copied: string; small?: boolean }) {
  const [done, setDone] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Clipboard API blocked (e.g. insecure context): fall back to a selection copy.
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    setDone(true);
    setTimeout(() => setDone(false), 2500);
  }
  return (
    <button
      type="button"
      onClick={copy}
      className={
        small
          ? "rounded-md border border-accent/60 px-2.5 py-1 text-sm text-accent hover:bg-accent hover:text-accent-contrast transition-colors"
          : "rounded-lg bg-accent text-accent-contrast font-semibold px-5 py-2.5 hover:bg-accent-strong transition-colors"
      }
    >
      <span aria-live="polite">{done ? `✓ ${copied}` : label}</span>
    </button>
  );
}
