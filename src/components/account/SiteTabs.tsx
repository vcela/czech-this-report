"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { useCurrentInView } from "./useCurrentInView";

/**
 * Marks the clicked tab at once while its page loads. Not a loading.tsx: React
 * keeps a skeleton up for at least 300 ms, and most tabs are ready much sooner.
 */
function Label({ children }: { children: string }) {
  const { pending } = useLinkStatus();
  return <span className={pending ? "text-accent animate-pulse" : ""}>{children}</span>;
}

export function SiteTabs({ base, tabs }: { base: string; tabs: { href: string; label: string }[] }) {
  const pathname = usePathname();
  const nav = useCurrentInView(pathname);
  return (
    <nav ref={nav} aria-label="Site sections" className="relative flex border-b border-border mb-8 overflow-x-auto overflow-y-hidden [scrollbar-width:none]">
      {tabs.map((t) => {
        const href = base + t.href;
        const active = pathname === href;
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`flex min-h-12 items-center px-3 border-b-3 whitespace-nowrap transition-colors ${
              active ? "border-accent font-semibold text-foreground" : "border-transparent text-muted hover:text-foreground"
            }`}
          >
            <Label>{t.label}</Label>
          </Link>
        );
      })}
    </nav>
  );
}
