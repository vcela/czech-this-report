"use client";

import { track } from "../track";
import { useCopy } from "../useCopy";

export function CopyButton({
  text,
  label,
  copied,
  small,
  main,
  event,
}: {
  text: string;
  label: string;
  copied: string;
  small?: boolean;
  main?: boolean;
  event?: Parameters<typeof track>[0];
}) {
  const { copied: done, copy } = useCopy();
  return (
    <button
      type="button"
      onClick={() => {
        void copy(text);
        if (event) track(event);
      }}
      className={`btn ${main ? "btn-main" : ""} ${small ? "min-h-9! px-3! py-1! text-sm" : ""}`}
    >
      <span aria-live="polite">{done ? copied : label}</span>
    </button>
  );
}
