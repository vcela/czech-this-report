import Link from "next/link";
import type { Locale } from "@/lib/i18n";
import { otherLocale } from "@/lib/i18n";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import { LocaleSwitch } from "./LocaleSwitch";
import { NavMenu } from "./NavMenu";
import { ThemeToggle } from "./ThemeToggle";

export function Header({ locale, dict }: { locale: Locale; dict: Dictionary }) {
  const n = dict.nav;
  return (
    <header className="no-print sticky top-0 z-40 border-b border-border bg-surface">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-1 px-4 sm:gap-2">
        <Link href={`/${locale}`} className="mr-auto whitespace-nowrap py-2 text-lg font-bold tracking-tight lg:mr-6">
          Czech Th!s <span className="font-medium text-muted">Report</span>
        </Link>
        <NavMenu
          labels={{ nav: n.main, open: n.openMenu, close: n.closeMenu }}
          items={[
            { href: `/${locale}`, label: n.home },
            { href: `/${locale}/wordpress`, label: n.wordpress },
            { href: `/${locale}/monitoring`, label: n.monitoring },
            { href: `/${locale}/guides`, label: n.guides },
            { href: `/${locale}/methodology`, label: n.methodology },
            { href: `/${locale}/about`, label: n.about },
          ]}
        />
        <div className="flex items-center lg:ml-auto">
          <LocaleSwitch current={locale} other={otherLocale(locale)} label={n.switchLocale} />
          <ThemeToggle labels={{ toDark: n.toDark, toLight: n.toLight }} />
        </div>
      </div>
    </header>
  );
}
