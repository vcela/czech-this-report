import Link from "next/link";
import type { Locale } from "@/lib/i18n";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import { STRIPE_DONATE_URL } from "@/lib/site";
import { FooterCredit } from "./FooterCredit";

export function Footer({ locale, dict }: { locale: Locale; dict: Dictionary }) {
  const links = [
    ["methodology", dict.nav.methodology],
    ["wordpress", dict.nav.wordpress],
    ["monitoring", dict.nav.monitoring],
    ["about", dict.nav.about],
    ["privacy", dict.nav.privacy],
    ["terms", dict.nav.terms],
    ["dashboard", dict.account.footerLink],
  ];
  return (
    <footer className="no-print mt-20 border-t border-border">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 text-sm text-muted">
        <ul className="-mx-2 flex flex-wrap">
          {links.map(([path, label]) => (
            <li key={path}>
              <Link href={`/${locale}/${path}`} className="inline-flex min-h-11 items-center px-2 hover:text-foreground hover:underline">
                {label}
              </Link>
            </li>
          ))}
          {STRIPE_DONATE_URL && (
            <li>
              <a href={STRIPE_DONATE_URL} rel="noopener" className="inline-flex min-h-11 items-center px-2 font-semibold text-accent hover:underline">
                {dict.donate.button}
              </a>
            </li>
          )}
        </ul>
        <p>
          <FooterCredit locale={locale} />
        </p>
      </div>
    </footer>
  );
}
