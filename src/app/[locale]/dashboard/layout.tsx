import { notFound } from "next/navigation";
import { AccountNav } from "@/components/account/AccountNav";
import { aiConfigured } from "@/lib/ai";
import { isOwner, requireUser } from "@/lib/auth";
import { isLocale } from "@/lib/i18n";
import { adminDict } from "@/lib/i18n/admin";
import { getDict } from "@/lib/i18n/dictionaries";
import { inboxCount } from "@/lib/inbox";
import { logout } from "../account-actions";

/** Account sections. Each page still does its own auth check (layouts don't re-render on navigation). */
export default async function AccountLayout(props: { params: Promise<{ locale: string }>; children: React.ReactNode }) {
  const { locale } = await props.params;
  if (!isLocale(locale)) notFound();
  const user = await requireUser(locale);
  const n = adminDict(locale).nav;
  const unread = inboxCount(user);
  return (
    <>
      <div className="no-print border-b border-border bg-surface">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-1 sm:px-4">
          <AccountNav
            label={n.label}
            base={`/${locale}/dashboard`}
            items={[
              { href: "", label: n.sites },
              { href: "/clients", label: n.clients },
              { href: "/inbox", label: n.inbox, badge: unread, badgeLabel: n.unread.replace("{n}", String(unread)) },
              ...(isOwner(user) ? [{ href: "/usage", label: n.usage }] : []),
              ...(aiConfigured() ? [{ href: "/credits", label: n.credits }] : []),
            ]}
          />
          <form action={logout} className="hidden shrink-0 md:block">
            <input type="hidden" name="locale" value={locale} />
            <button type="submit" title={user.email} className="min-h-11 cursor-pointer px-2 text-sm text-muted underline-offset-4 hover:text-foreground hover:underline">
              {getDict(locale).account.logout}
            </button>
          </form>
        </div>
      </div>
      {props.children}
    </>
  );
}
