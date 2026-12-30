export const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

export const STRIPE_DONATE_URL = process.env.NEXT_PUBLIC_STRIPE_DONATE_URL || "";

export const CREATOR = {
  name: "Ondřej Huk",
  studio: "Czech Th!s",
  url: "https://czech-this.com",
  email: "ondrej.huk@gmail.com",
  /**
   * Registered business details for the privacy policy (GDPR art. 13 asks for
   * the controller's identity). Left blank until the real values are supplied —
   * the policy simply omits the line rather than printing a placeholder.
   */
  ico: "88259081",
  address: "Bendova 28, 301 00 Plzeň",
};

/**
 * Pages of czech-this.com that a report sends people to. English lives at the root
 * there and Czech under /cs. The tags show up in that site's own statistics.
 */
const CREATOR_PAGES = {
  home: { en: "/", cs: "/cs" },
  wordpress: { en: "/wordpress-migration", cs: "/cs/prechod-z-wordpressu" },
  repairs: { en: "/ai-for-websites", cs: "/cs/ai-pro-web" },
} as const;

export const creatorPage = (page: keyof typeof CREATOR_PAGES, locale: "en" | "cs") =>
  `${CREATOR.url}${CREATOR_PAGES[page][locale]}?utm_source=report.czech-this.com&utm_medium=tool&utm_campaign=${page}`;

/** Retention published in the privacy policy — enforced in db.ts. */
export const RETENTION = {
  reportDays: 365,
  leadDays: 365 * 3,
  /** Visitor statistics of registered sites — 25 months, so a year can be compared with the last. */
  analyticsDays: 760,
  waitlistDays: 365,
  clientReportDays: 365 * 2,
};
