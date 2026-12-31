# Provoz

Běží na Railway. Každý push do `main` se sám sestaví a nasadí (`railway.json`).

## Příkazy (jen na lokálním počítači)

```bash
npm install
npm run dev      # vývoj, http://localhost:3000
npm run build    # worker pro audity + web
npm start        # produkční běh
npm run lint
npm run test:cookies && npm run test:traffic && npm run test:address
npm run test:mails && npm run test:uptime && npm run test:recommend && npm run test:ssrf
npm run test:engine  # pravidla auditu
npm run test:compare  # porovnání dvou auditů a data v sitemapě
npm run test:wordpress
```

## Data

- Vše je v jednom souboru SQLite: `DATA_DIR/reports.db` (na Railway připojený volume).
- Tabulky a indexy si aplikace při startu vytvoří a doplní sama, migrace se nespouští.
- Staré údaje se mažou při startu a pak jednou denně. Lhůty jsou v `RETENTION` v `src/lib/site.ts`
  a musí odpovídat zásadám ochrany osobních údajů.
- **Zálohy:** aplikace je nedělá. Zapni je v Railway: služba → volume → Backups (denně).

## Úlohy na pozadí

Běží uvnitř aplikace (`src/lib/scheduler.ts`), žádný cron není potřeba: audity a kontrola indexace,
citace v ChatGPT, dostupnost webů, mazání starých dat. Aplikace proto musí běžet v jediné instanci.

## Proměnné prostředí

Popis je v `.env.example`: `NEXT_PUBLIC_SITE_URL`, `DATA_DIR`, `RESEND_API_KEY`, `RESEND_FROM_EMAIL`,
`CONTACT_TO_EMAIL`, `PSI_API_KEY`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `OPENAI_API_KEY`,
`OPENAI_MODEL`, `AI_MONTHLY_CREDITS`, `CTR_BOTS_KEY`, `NEXT_PUBLIC_STRIPE_DONATE_URL`.

- `ADMIN_EMAIL` a `ADMIN_PASSWORD` po prvním přihlášení odstraň.
- Po změně `GOOGLE_CLIENT_SECRET` se musí Google v účtu znovu připojit (šifruje se jím přístupový klíč).
- `PSI_API_KEY` je v praxi nutný: bez něj bývá společná kvóta Googlu vyčerpaná a v reportu chybí
  rychlost, kontrast i náhled z telefonu. Když klíč vyprší, v logu je `PageSpeed failed` s důvodem.
- `OPENAI_MODEL` nech prázdný, výchozí model je v `src/lib/ai.ts`. Starý model tu způsobí chyby všech funkcí s AI.
- `AUDIT_ALLOW_PRIVATE` a `PSI_ENDPOINT` jsou jen pro lokální test, v produkci je nikdy nenastavuj.

## Test bezpečnosti WordPressu

- Bez klíčů a nastavení. Server se ptá `api.wordpress.org` a `www.wpvulnerability.net` (zdarma, licence CC0), odpovědi drží v tabulce `api_cache`.
- Když databáze neodpovídá, test to ve výsledku přizná a v logu je `WordPress lookup failed`.
- Jednou za rok doplň novou verzi PHP do `PHP_END` v `src/lib/audit/wordpress.ts` a čísla se zdroji v `src/lib/i18n/wordpress.ts`.

## Když se mění podmínky nebo zpracování údajů

Uprav `src/app/[locale]/privacy/page.tsx` nebo `terms/page.tsx` (česky i anglicky) a datum `UPDATED`.
