"use client";

import { useState } from "react";
import type { Locale } from "@/lib/i18n";
import { Tuk } from "./Tuk";

/** Tuk's lines; each hover or focus shows the next one. */
const LINES: Record<Locale, string[]> = {
  cs: [
    "Kód psal Andy, chyby hledal Tuk.",
    "Ahoj, já jsem Tuk. Tenhle web jsem kontroloval zobákem.",
    "Všechny pixely jsou na svém místě. Přepočítal jsem je.",
    "Andy je jen jeden formulář daleko. Já jsem tady.",
    "Z papíru jsem já, z kódu je tenhle web.",
  ],
  en: [
    "Andy wrote the code, Tuk hunted the bugs.",
    "Hi, I am Tuk. I checked this site with my beak.",
    "Every pixel is in place. I counted.",
    "Andy is just one form away. I am right here.",
    "Made of paper: me. Made of code: this site.",
  ],
};

/** Shared Czech Th!s footer credit; styles are the ct- classes in globals.css. */
export function FooterCredit({ locale }: { locale: Locale }) {
  const lines = LINES[locale];
  const [i, setI] = useState<number | null>(null);
  const next = () => setI((n) => (n === null ? Math.floor(Math.random() * lines.length) : (n + 1) % lines.length));
  return (
    <a
      className="ct-credit ct-left"
      href={locale === "cs" ? "https://czech-this.com/" : "https://czech-this.com/en/"}
      target="_blank"
      rel="noopener"
      onMouseEnter={next}
      onFocus={next}
    >
      <span>{locale === "cs" ? "Vytvořeno v" : "Made by"}</span> <b>Czech Th!s</b>
      <Tuk />
      <span className="ct-bub" aria-hidden="true">{lines[i ?? 0]}</span>
    </a>
  );
}
