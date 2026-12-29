"use client";

import { usePathname } from "next/navigation";
import Link from "next/link";
import type { Locale } from "@/lib/i18n";

export function LocaleSwitch({ current, other, label }: { current: Locale; other: Locale; label: string }) {
  const pathname = usePathname() ?? `/${current}`;
  return (
    <Link
      href={pathname.replace(new RegExp(`^/${current}(?=/|$)`), `/${other}`)}
      aria-label={`${other === "cs" ? "CZ" : "EN"}, ${label}`}
      lang={other}
      className="inline-flex h-11 min-w-11 items-center justify-center rounded-lg px-2 text-sm font-semibold text-muted transition-colors hover:bg-surface-2 hover:text-foreground"
    >
      {other === "cs" ? "CZ" : "EN"}
    </Link>
  );
}
