"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

/** Main navigation: a row on wide screens, a panel under the header on narrow ones. */
export function NavMenu({
  items,
  labels,
}: {
  items: { href: string; label: string }[];
  labels: { nav: string; open: string; close: string };
}) {
  const pathname = usePathname();
  // Remembering the page the menu was opened on closes it after a navigation.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpenOn(null);
      button.current?.focus();
    };
    const wide = window.matchMedia("(min-width: 64rem)");
    const onWide = () => wide.matches && setOpenOn(null);
    document.addEventListener("keydown", onKey);
    wide.addEventListener("change", onWide);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      wide.removeEventListener("change", onWide);
      document.body.style.overflow = "";
    };
  }, [open]);

  // The home page is only current on itself, not on every page below it.
  const current = (href: string) => (href.split("/").length <= 2 ? pathname === href : pathname.startsWith(href));

  return (
    <>
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls="site-nav"
        aria-label={open ? labels.close : labels.open}
        onClick={() => setOpenOn(open ? null : pathname)}
        className="order-last inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-lg text-foreground hover:bg-surface-2 lg:hidden"
      >
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <path d={open ? "M6 6l12 12M18 6L6 18" : "M4 7h16M4 12h16M4 17h16"} />
        </svg>
      </button>
      <nav
        id="site-nav"
        aria-label={labels.nav}
        className={`${open ? "block" : "hidden"} absolute inset-x-0 top-full max-h-[calc(100dvh-4rem)] overflow-y-auto border-b border-border bg-surface px-4 pb-4 shadow-lg lg:static lg:block lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none`}
      >
        <ul className="lg:flex lg:gap-1">
          {items.map((i) => (
            <li key={i.href}>
              <Link
                href={i.href}
                aria-current={current(i.href) ? "page" : undefined}
                onClick={() => setOpenOn(null)}
                className="flex min-h-11 items-center rounded-lg px-3 text-muted transition-colors hover:bg-surface-2 hover:text-foreground aria-[current=page]:font-semibold aria-[current=page]:text-foreground lg:whitespace-nowrap lg:px-2 lg:text-sm xl:px-3"
              >
                {i.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}
