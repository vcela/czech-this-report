"use client";

import { useState } from "react";
import type { Locale } from "@/lib/i18n";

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
      <svg className="ct-tuk" viewBox="4 12 116 60" aria-hidden="true" focusable="false"><g transform="translate(56 34) rotate(-4)"><polygon className="ts3" points="0,0 -14,-4 -30,5"/><polygon className="ts2" points="0,0 -30,5 -18,11"/><polygon className="ts1" points="0,0 -18,11 8,3"/></g><polygon className="ts2" points="36,46 40,55 6,62"/><polygon className="ts3" points="36,46 6,62 9,53"/><polygon className="tx1" points="40,55 47,60 52,55"/><path className="tleg" d="M60 58 L59 70 M55 70 L63 70 M66 58 L67 70 M63 70 L70 70"/><polygon className="ts3" points="70,27 76,30 74,44"/><polygon className="ts5" points="36,46 52,31 52,58"/><polygon className="ts6" points="52,31 64,30 52,58"/><polygon className="ts4" points="64,30 72,30 74,44"/><polygon className="ts3" points="64,30 74,44 52,58"/><polygon className="ts2" points="74,44 69,62 52,58"/><polygon className="ts1" points="36,46 52,58 40,55"/><polygon className="tp2" points="74,30 83,33 82,43"/><polygon className="tp1" points="74,30 82,43 74,45"/><polygon className="ts1" points="74,45 82,43 69,62"/><g transform="translate(60 37) rotate(-6)"><polygon className="ts6" points="0,0 -14,-4 -32,6"/><polygon className="ts4" points="0,0 -32,6 -20,12"/><polygon className="ts3" points="0,0 -20,12 -6,10"/><polygon className="ts2" points="0,0 -6,10 10,3"/></g><polygon className="ts5" points="68,24 78,15 77,30"/><polygon className="ts6" points="78,15 87,19 77,30"/><polygon className="ts4" points="87,19 87,30 77,30"/><polygon className="ts3" points="68,24 77,30 71,33"/><polygon className="tp3" points="77,30 87,30 84,36"/><polygon className="tp2" points="77,30 84,36 75,35"/><polygon className="ta4" points="86,19 100,19 97,28"/><polygon className="ta5" points="100,19 109,26 97,28"/><polygon className="ta3" points="86,19 97,28 87,32"/><polygon className="ta2" points="87,32 97,28 99,36"/><polygon className="ta3" points="97,28 109,26 108,36"/><polygon className="ta1" points="97,28 108,36 99,36"/><polygon className="tx2" points="109,26 118,38 108,36"/><path className="tcrease" d="M88 29 Q103 31 117 37.5"/><polygon className="teye" points="79,21 83,20 85,23 83,26 79,25"/><polygon className="tpupil" points="81,21.6 83.2,21.8 83.4,23.8 81.4,24.2"/></svg>
      <span className="ct-bub" aria-hidden="true">{lines[i ?? 0]}</span>
    </a>
  );
}
