"use client";

import { useState } from "react";
import { useCopy } from "../useCopy";

interface Prompt {
  label: string;
  text: string;
}

interface Labels {
  show: string;
  hide: string;
  intro: string;
  chatsLabel: string;
  note: string;
  copy: string;
  copied: string;
  promptsLabel: string;
  prompts: Prompt[];
}

const CHATS = [
  { name: "ChatGPT", url: "https://chatgpt.com/" },
  { name: "Claude", url: "https://claude.ai/new" },
  { name: "Perplexity", url: "https://www.perplexity.ai/" },
  { name: "Gemini", url: "https://gemini.google.com/app" },
];

function PromptCard({
  prompt,
  copyLabel,
  copiedLabel,
}: {
  prompt: Prompt;
  copyLabel: string;
  copiedLabel: string;
}) {
  const { copied, copy } = useCopy();

  return (
    <div className="sheet p-5">
      <div className="flex items-start justify-between gap-3 mb-2">
        <p className="text-sm font-semibold text-foreground">{prompt.label}</p>
        <button
          type="button"
          onClick={() => copy(prompt.text)}
          className="btn min-h-9! shrink-0 px-3! py-1! text-sm"
        >
          {copied ? copiedLabel : copyLabel}
        </button>
      </div>
      <p className="text-sm text-muted leading-relaxed whitespace-pre-wrap">{prompt.text}</p>
    </div>
  );
}

export function AiSelfTest({ labels, host }: { labels: Labels; host: string }) {
  const [open, setOpen] = useState(false);

  const prompts = labels.prompts.map((p) => ({
    ...p,
    text: p.text.replaceAll("{host}", host),
  }));

  return (
    <div className="no-print mt-4">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="btn"
      >
        {open ? labels.hide : labels.show}
      </button>

      {open && (
        <div className="mt-4 space-y-4">
          <p className="max-w-3xl leading-relaxed text-muted">{labels.intro}</p>

          <div>
            <p className="text-sm font-semibold mb-2">{labels.chatsLabel}</p>
            <div className="flex flex-wrap gap-2">
              {CHATS.map((c) => (
                <a
                  key={c.name}
                  href={c.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn text-sm"
                >
                  {c.name}
                </a>
              ))}
            </div>
          </div>

          <div>
            <p className="text-sm font-semibold mb-2">{labels.promptsLabel}</p>
            <div className="space-y-3">
              {prompts.map((p) => (
                <PromptCard
                  key={p.label}
                  prompt={p}
                  copyLabel={labels.copy}
                  copiedLabel={labels.copied}
                />
              ))}
            </div>
          </div>

          <p className="max-w-3xl text-sm leading-relaxed text-muted">{labels.note}</p>
        </div>
      )}
    </div>
  );
}
