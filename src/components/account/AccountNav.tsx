"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCurrentInView } from "./useCurrentInView";

export function AccountNav({ label, base, items }: { label: string; base: string; items: { href: string; label: string; badge?: number; badgeLabel?: string }[] }) {
  const path = usePathname();
  // Everything that isn't another section is a site's detail.
  const active = items.find((i) => i.href && path.startsWith(base + i.href))?.href ?? "";
  const nav = useCurrentInView(path);
  return (
    <nav ref={nav} aria-label={label} className="relative min-w-0 overflow-x-auto [scrollbar-width:none]">
      <ul className="flex">
        {items.map((i) => (
          <li key={i.href}>
            <Link
              href={base + i.href}
              aria-current={active === i.href ? "page" : undefined}
              className="flex min-h-12 items-center gap-2 whitespace-nowrap border-b-3 border-transparent px-3 text-muted hover:text-foreground aria-[current]:border-brand aria-[current]:font-semibold aria-[current]:text-foreground"
            >
              {i.label}
              {!!i.badge && (
                <span className="min-w-6 rounded-full bg-brand px-1.5 text-center text-sm font-bold text-brand-ink">
                  <span aria-hidden="true">{i.badge}</span>
                  <span className="sr-only">{i.badgeLabel}</span>
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
