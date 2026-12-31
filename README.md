# Czech Th!s Report

Free website audit tool: **AI search visibility (GEO/AEO) · SEO · Accessibility (WCAG 2.2)**.

Enter any URL and get a prioritized, plain-language report: what's wrong, why it costs you
customers, how to fix it, and which profession to hire for each finding. Reports are saved
under a unique shareable link. English by default, full Czech localization.

Built by [Ondřej Huk](https://czech-this.com) at **Czech Th!s**.

## Stack

- **Next.js 16** (App Router, Turbopack), React 19, Tailwind CSS 4, TypeScript
- **SQLite** (better-sqlite3) — reports & contact leads, zero external services
- **cheerio** — HTML parsing; **axe-core + jsdom** — automated WCAG testing
- **Google PageSpeed Insights** — real Core Web Vitals (optional, honest fallback without it)

## Run locally

```bash
npm install
npm run dev        # http://localhost:3000
```

Production:

```bash
npm run build
npm start
```

## Configuration (`.env`, all optional)

Copy `.env.example` to `.env`:

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_SITE_URL` | Public URL — canonicals, sitemap, OG tags |
| `NEXT_PUBLIC_STRIPE_DONATE_URL` | Stripe Payment Link for donations; buttons hidden when empty |
| `PSI_API_KEY` | PageSpeed Insights key — raises quota for Core Web Vitals measurement |
| `DATA_DIR` | SQLite location (defaults to `./data`) |

**Note:** the server needs a persistent disk for SQLite (`DATA_DIR`). On serverless-only
hosting, swap `src/lib/db.ts` for a hosted database (Turso/Postgres) — it's the only file
that touches storage.

## Architecture

```
src/lib/audit/
  fetcher.ts     fetches page, robots.txt, sitemap, llms.txt
  safeFetch.ts   refuses connections to private addresses (SSRF guard)
  catalog.ts     every check: bilingual copy, impact/effort, role, WCAG mapping
  checks/        seo.ts · ai.ts · a11y.ts (axe-core in jsdom + static checks)
  psi.ts         PageSpeed Insights (speed, contrast, target size, phone preview)
  applyPsi.ts    merges those results into a report that is already open
  compare.ts     what changed since the previous audit of the same address
  sitemap.ts     the only sitemap parser (audit and account crawl)
  content.ts     fingerprint of the main text and the page's own dates
  score.ts       priority = impact×3 + (3−effort); pillar score = 100 − penalties
  run.ts         our own checks; runs in a child process (isolate.ts, worker.ts)
src/lib/wpCheck.ts      WordPress security check (nothing stored); parsing in audit/wordpress.ts
src/lib/startAudit.ts   one audit in two halves: report in seconds, PageSpeed later
src/lib/db.ts    SQLite: schema, reports, leads
src/lib/clientReports.ts  private reports for clients and their answers
src/lib/usage.ts anonymous usage counts of the tool
src/app/api/     audit + contact endpoints (rate-limited, honeypot)
src/app/[locale] en/cs routes: home, report/[id], r/[token] (client report),
                 wordpress (security check), monitoring (product page + waitlist), methodology, guides, about,
                 dashboard (sites, clients, inbox, usage, credits)
src/proxy.ts     locale redirect (Accept-Language aware), Content-Security-Policy
```

Key design rules (from `plan.md`):

- **Prioritization over length** — one cross-pillar findings list in three groups by urgency, no finding shown twice.
- **Measured vs. estimated** — every metric labelled; no fabricated numbers (no fake AI-mention score, no invented performance score when PSI is down).
- **Accessibility honesty** — automated checks cover ~30–50 % of WCAG; the report ships a manual checklist and calls its conformance line an estimate.
- **Every finding names a responsible role** — developer, hosting/DevOps, designer, copywriter, SEO specialist.
