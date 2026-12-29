import type { Locale } from ".";

/** The product page for site monitoring. Every feature listed here already runs in the account. */
export const PLANS = [
  { id: "one", price: 190, sites: 1, questions: 50 },
  { id: "more", price: 590, sites: 10, questions: 200 },
  { id: "studio", price: 1490, sites: 30, questions: 500 },
] as const;

const en = {
  metaTitle: "Website monitoring: audits, traffic, Google and AI",
  metaDescription: "Weekly audits, cookie-free traffic, Google positions, mentions in ChatGPT and outage alerts for all your websites. Join the waitlist.",
  title: "Know what your websites are doing without checking them",
  lead: "Weekly audits, traffic, Google positions, mentions in ChatGPT and outage alerts. All your websites in one place, with a clear answer to what to work on next.",
  cta: "Join the waitlist",
  ctaNote: "The service isn't open yet. I'm finding out who would use it.",
  demo: "Sample data. The websites and numbers are made up.",
  overview: {
    title: "My sites",
    next: "What to work on now",
    items: [
      { host: "bakery-example.com", text: "The website lost a third of its visitors. The drop comes from Google, on the page “Birthday cakes”.", tone: "fix" },
      { host: "eshop-example.com", text: "People find you in position 8 for “linen bedding”. A small edit could get you to the top.", tone: "idea" },
    ],
    site: "Website", visitors: "Visitors", health: "Health", up: "Uptime",
    rows: [
      { host: "eshop-example.com", visitors: 4820, change: 12, score: 88, up: "100%", trend: [8, 9, 8, 11, 10, 12, 13, 12, 15, 16] },
      { host: "bakery-example.com", visitors: 1264, change: -31, score: 64, up: "99.9%", trend: [14, 15, 14, 13, 13, 11, 10, 9, 9, 8] },
      { host: "dentist-example.com", visitors: 731, change: 4, score: 91, up: "100%", trend: [6, 7, 6, 7, 8, 7, 7, 8, 8, 8] },
    ],
  },
  features: {
    traffic: { title: "Traffic without a cookie banner", text: "A short script counts visits without cookies and without profiles of people. You see where visitors came from, including ChatGPT and other AI assistants, and what brings enquiries." },
    google: { title: "Where people see you on Google", text: "Data straight from Google Search Console: what people search for, your position, and which words are one small edit away from more clicks." },
    ai: { title: "Whether ChatGPT mentions you", text: "Choose the questions your customers ask. Every week we put them to ChatGPT with web search and record whether it cites you, or who it cites instead." },
    uptime: { title: "You hear about an outage before your customers do", text: "We check the website every five minutes. If it fails twice in a row, you get an e-mail, and another one when it's back." },
    audit: { title: "An audit every week, not once a year", text: "The same audit you can run here for free, only automatic. You see what has been fixed, what has broken, and how the score develops." },
  },
  samples: {
    sources: "Where visitors came from",
    sourceRows: [["Google", 58], ["Direct", 21], ["ChatGPT", 9], ["Facebook", 7]] as [string, number][],
    query: "Search term", position: "Position", clicks: "Clicks",
    queries: [["linen bedding", "8.2", 41], ["linen sheets", "3.1", 126], ["natural bedding", "11.4", 9]] as [string, string, number][],
    answers: [
      { q: "Where can I buy linen bedding made in Czechia?", ok: true, text: "ChatGPT cites eshop-example.com" },
      { q: "Best quality linen sheets?", ok: false, text: "It cites two competitors, not you" },
      { q: "How do I wash linen bedding?", ok: true, text: "ChatGPT cites your guide" },
    ],
    uptimeDays: "Last 30 days", uptimeNote: "One outage, 15 minutes",
    auditNote: "Score after each weekly audit", fixed: "Fixed", appeared: "New",
    fixedText: "Images are missing text alternatives (alt).", appearedText: "The page has no meta description.",
  },
  priceTitle: "What it will cost",
  priceLead: "It won't be free. Every question to an AI, every audit and the operation of the server cost money. The prices are preliminary and may still change before launch.",
  plans: { one: "One website", more: "Several websites", studio: "Studios and agencies" } as Record<string, string>,
  perMonth: "a month",
  includes: { one: ["1 website", "{q} questions to AI a month"], many: ["up to {n} websites", "{q} questions to AI a month"] },
  all: "Every plan includes everything described above. The prices are final, I am not a VAT payer.",
  pick: "I'm interested",
  faqTitle: "Questions and answers",
  faq: [
    { q: "When will it launch?", a: "I don't have a date yet. It depends on how many people are interested. The tool itself already works, I use it for my own websites." },
    { q: "Does the waitlist commit me to anything?", a: "No. You leave an e-mail, I write to you when it launches, and you decide then. You don't enter a card or pay anything." },
    { q: "Why isn't it free?", a: "Checking mentions in AI is paid per question and the audits need server capacity. The one-off audit on the home page stays free." },
    { q: "Do I have to change anything on the website?", a: "For audits and outage alerts, only confirm that the website is yours. For traffic you add one line of code, and for Google data you connect Search Console." },
    { q: "Do I need a cookie banner because of it?", a: "The measurement stores no cookies and doesn't identify people. If your website uses other tools with cookies, you still need a banner because of them." },
  ],
  form: {
    title: "Tell me when it opens",
    text: "Leave your e-mail and what would suit you. If something you'd need is missing here, write it down, that's what decides what I build.",
    email: "E-mail",
    plan: "What would suit you",
    unsure: "I don't know yet",
    note: "What would you use it for? (optional)",
    submit: "Join the waitlist",
    sending: "Signing up…",
    done: "You're on the list. I'll write to you when it opens.",
    errors: { email: "This e-mail address isn't complete.", "rate-limit": "Too many attempts. Try again in ten minutes." } as Record<string, string>,
    privacy: "I will use your e-mail only to write to you about this service. Details are in the",
  },
};

const cs: typeof en = {
  metaTitle: "Hlídání webů: audity, návštěvnost, Google i AI",
  metaDescription: "Týdenní audity, návštěvnost bez cookies, pozice v Googlu, zmínky v ChatGPT a hlášení výpadků pro všechny vaše weby. Přidejte se na čekací listinu.",
  title: "Mějte přehled o svých webech, aniž byste je museli kontrolovat",
  lead: "Týdenní audity, návštěvnost, pozice v Googlu, zmínky v ChatGPT a upozornění na výpadky. Všechny weby na jednom místě a k tomu jasná odpověď, na čem pracovat dál.",
  cta: "Přidat se na čekací listinu",
  ctaNote: "Služba zatím není otevřená. Zjišťuji, kdo by ji využil.",
  demo: "Ukázková data. Weby i čísla jsou vymyšlené.",
  overview: {
    title: "Moje weby",
    next: "Čemu se teď věnovat",
    items: [
      { host: "pekarna-ukazka.cz", text: "Web přišel o třetinu návštěvníků. Propad je z Googlu, na stránce „Narozeninové dorty“.", tone: "fix" },
      { host: "eshop-ukazka.cz", text: "Na dotaz „lněné povlečení“ jste osmí. Menší úprava vás může posunout nahoru.", tone: "idea" },
    ],
    site: "Web", visitors: "Návštěvníci", health: "Zdraví", up: "Dostupnost",
    rows: [
      { host: "eshop-ukazka.cz", visitors: 4820, change: 12, score: 88, up: "100 %", trend: [8, 9, 8, 11, 10, 12, 13, 12, 15, 16] },
      { host: "pekarna-ukazka.cz", visitors: 1264, change: -31, score: 64, up: "99,9 %", trend: [14, 15, 14, 13, 13, 11, 10, 9, 9, 8] },
      { host: "zubar-ukazka.cz", visitors: 731, change: 4, score: 91, up: "100 %", trend: [6, 7, 6, 7, 8, 7, 7, 8, 8, 8] },
    ],
  },
  features: {
    traffic: { title: "Návštěvnost bez cookie lišty", text: "Krátký skript počítá návštěvy bez cookies a bez profilů lidí. Vidíte, odkud návštěvníci přišli, včetně ChatGPT a dalších AI asistentů, a co přináší poptávky." },
    google: { title: "Kde vás lidé vidí v Googlu", text: "Data přímo z Google Search Console: co lidé hledají, na jaké jste pozici a kterým slovům stačí malá úprava, aby přinesla víc kliknutí." },
    ai: { title: "Jestli vás zmiňuje ChatGPT", text: "Vyberete otázky, které vaši zákazníci pokládají. Každý týden je dáme ChatGPT s hledáním na webu a zapíšeme, jestli cituje vás, nebo koho místo vás." },
    uptime: { title: "O výpadku víte dřív než zákazníci", text: "Web kontrolujeme každých pět minut. Když dvakrát po sobě neodpoví, dostanete e-mail, a další, až zase naběhne." },
    audit: { title: "Audit každý týden, ne jednou za rok", text: "Stejný audit, jaký si tu můžete spustit zdarma, jen automaticky. Vidíte, co se opravilo, co se rozbilo a jak se skóre vyvíjí." },
  },
  samples: {
    sources: "Odkud návštěvníci přišli",
    sourceRows: [["Google", 58], ["Přímo", 21], ["ChatGPT", 9], ["Facebook", 7]],
    query: "Hledaný dotaz", position: "Pozice", clicks: "Kliknutí",
    queries: [["lněné povlečení", "8,2", 41], ["lněná prostěradla", "3,1", 126], ["přírodní povlečení", "11,4", 9]],
    answers: [
      { q: "Kde koupit české lněné povlečení?", ok: true, text: "ChatGPT cituje eshop-ukazka.cz" },
      { q: "Které lněné prostěradlo je nejkvalitnější?", ok: false, text: "Cituje dva konkurenty, vás ne" },
      { q: "Jak prát lněné povlečení?", ok: true, text: "ChatGPT cituje váš návod" },
    ],
    uptimeDays: "Posledních 30 dní", uptimeNote: "Jeden výpadek, 15 minut",
    auditNote: "Skóre po každém týdenním auditu", fixed: "Opraveno", appeared: "Nově",
    fixedText: "Obrázkům chybí textové popisy (alt).", appearedText: "Stránka nemá popisek pro vyhledávače.",
  },
  priceTitle: "Kolik to bude stát",
  priceLead: "Zdarma to nebude. Každá otázka pro AI, každý audit i provoz serveru něco stojí. Ceny jsou předběžné a do spuštění se ještě můžou změnit.",
  plans: { one: "Jeden web", more: "Víc webů", studio: "Studia a agentury" },
  perMonth: "měsíčně",
  includes: { one: ["1 web", "{q} otázek pro AI měsíčně"], many: ["až {n} webů", "{q} otázek pro AI měsíčně"] },
  all: "Každý tarif obsahuje všechno, co je popsané výše. Ceny jsou konečné, nejsem plátce DPH.",
  pick: "Mám zájem",
  faqTitle: "Otázky a odpovědi",
  faq: [
    { q: "Kdy se to spustí?", a: "Termín zatím nemám. Záleží, kolik lidí bude mít zájem. Nástroj samotný už funguje, používám ho na vlastní weby." },
    { q: "Zavazuje mě čekací listina k něčemu?", a: "Ne. Necháte mi e-mail, ozvu se vám při spuštění a rozhodnete se až potom. Kartu nezadáváte a nic neplatíte." },
    { q: "Proč to není zdarma?", a: "Kontrola zmínek v AI se platí za každou otázku a audity potřebují výkon serveru. Jednorázový audit na úvodní stránce zdarma zůstává." },
    { q: "Musím kvůli tomu něco měnit na webu?", a: "Pro audity a hlášení výpadků jen potvrdíte, že je web váš. Pro návštěvnost přidáte jeden řádek kódu a pro data z Googlu připojíte Search Console." },
    { q: "Budu kvůli tomu potřebovat cookie lištu?", a: "Měření neukládá žádné cookies a lidi nerozpoznává. Pokud ale na webu máte jiné nástroje s cookies, lištu kvůli nim potřebujete dál." },
  ],
  form: {
    title: "Dejte mi vědět, až to otevřete",
    text: "Nechte mi e-mail a napište, co by vám vyhovovalo. Když vám tu něco chybí, připište to, podle toho rozhoduji, co dodělat.",
    email: "E-mail",
    plan: "Co by vám vyhovovalo",
    unsure: "Zatím nevím",
    note: "K čemu byste to využili? (nepovinné)",
    submit: "Přidat se na čekací listinu",
    sending: "Přidávám…",
    done: "Jste na seznamu. Ozvu se vám, až se služba otevře.",
    errors: { email: "Tahle e-mailová adresa není úplná.", "rate-limit": "Příliš mnoho pokusů. Zkuste to za deset minut." } as Record<string, string>,
    privacy: "E-mail použiju jen k tomu, abych vám napsal o téhle službě. Podrobnosti jsou v dokumentu",
  },
};

export type MonitoringDict = typeof en;
export const monitoringDict = (locale: Locale): MonitoringDict => ({ en, cs })[locale];
export const planName = (locale: Locale, id: string): string => monitoringDict(locale).plans[id] ?? monitoringDict(locale).form.unsure;
