import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isLocale, type Locale } from "@/lib/i18n";
import { getDict } from "@/lib/i18n/dictionaries";

interface Props {
  params: Promise<{ locale: string }>;
}

const content: Record<Locale, { sections: { h: string; body: string[] }[] }> = {
  en: {
    sections: [
      {
        h: "What we check",
        body: [
          "We download the page you enter, its robots.txt, sitemap, llms.txt and the server's response headers, and check them on our side. That takes a few seconds and the report opens. Google's speed test runs meanwhile and adds its results within about a minute.",
          "We only read, nothing on the website changes. We check the one page you enter, usually the home page, not the whole website.",
          "If a website draws its content only with JavaScript, we see an almost empty page, just like most AI robots. The report then says so and doesn't judge the texts it couldn't read. If a website refuses our robot, we tell you instead of auditing the refusal page.",
        ],
      },
      {
        h: "Measured, or an estimate",
        body: [
          "Most findings are measured: we saw them directly on the website, such as a missing tag, a blocked robot or a slow response. What we only infer from indirect signs is marked “Estimate”.",
          "We don't show a score of how often AI mentions you. The free report doesn't ask ChatGPT or Perplexity anything, and a guessed number next to real measurements would mislead you.",
        ],
      },
      {
        h: "Checking again after a fix",
        body: [
          "“Check again” runs a new audit and compares it with the previous one of the same address. We call something fixed only when the same check ran again and passed. If it didn't run, for example because Google's test wasn't available, we say “Not verified this time”. A problem we didn't look for last time is “Newly checked”, not broken.",
          "While Google's test is running, we claim nothing about speed, contrast or button size. Speed also varies a little between measurements, so it can cross the limit even when nothing on the website changed. We compare the score of an area only if we checked the same things in it both times.",
        ],
      },
      {
        h: "Dates in the sitemap",
        body: [
          "We read the sitemaps listed in robots.txt or at the usual addresses, up to 500 kB each and at most five more that they link to. We report dates of change (lastmod) that can't be read or are more than a day in the future. A missing date isn't an error, because it is optional.",
          "When at least five pages have a date and it is the same for all of them, we mention it as an “Estimate”: the sitemap probably stamps them with the time it was generated, but the website may also have just been launched.",
          "In a repeat audit we also compare the date of the checked page, in the sitemap and in the structured data (dateModified), with a fingerprint of its main text. If the date moved and the text is the same, you'll see a note marked “Estimate”. We leave numbers and words of dates out of the fingerprint, because counters and today's date change on their own. The note doesn't affect the score.",
        ],
      },
      {
        h: "How we order the findings",
        body: [
          "Each finding has an impact (how much it harms visits, sales or legal compliance, 1 to 3) and an effort (how hard it is to fix, 1 to 3). Priority = impact × 3 + (3 − effort). 10 and more is critical, 8 and more important, 6 and more medium, the rest are small things.",
          "Critical and important findings are listed under “Fix first”. High impact with an easy fix gets the label “Quick fix”.",
        ],
      },
      {
        h: "How we calculate the score",
        body: [
          "Each area starts at 100 points. A critical finding takes 28, an important one 16, a medium one 8 and a small one 3. An area with a critical finding can get 69 points at most, so a serious error never hides behind a green number. The overall score is the average of the three areas.",
          "0 to 39 needs work, 40 to 69 could be better, 70 to 100 is in good shape.",
        ],
      },
      {
        h: "Accessibility",
        body: [
          "We test with axe-core, which also powers Google Lighthouse, and add our own checks of the code against WCAG 2.2. Text contrast and button size can only be measured in a real browser, so they come from Google's test. When it isn't available, the report says these two weren't measured.",
          "Automated tests cover roughly a third to a half of the WCAG criteria. That is why the report includes a list of things to check by hand. A result without errors is a good sign, not a certificate.",
        ],
      },
      {
        h: "AI visibility",
        body: [
          "We distinguish two kinds of robots. Search robots (OAI-SearchBot, Claude-SearchBot, PerplexityBot and Googlebot, which Google's AI answers rely on) decide whether AI can find and cite you, and blocking them is a serious finding. Training robots (such as GPTBot, ClaudeBot, Google-Extended and CCBot) collect texts for training models. Blocking those is your choice, so we only mention it.",
          "We also check whether the content is readable without JavaScript, whether structured data describes the company, whether texts are easy to quote and whether it is clear who stands behind the website. Whether AI recommends you also depends on reviews and mentions elsewhere, which we can't measure from one page.",
          "llms.txt is only a proposal, not an established standard. We mention it, but it doesn't affect the score much.",
        ],
      },
      {
        h: "WordPress",
        body: [
          "We recognise WordPress from the page itself: from its tag in the header and from the addresses of the files it loads. If the page shows a version number, we compare it with the public list on WordPress.org, which says whether that version is current, outdated or insecure. The plugins we list are those whose files the page loads.",
          "The report doesn't try to log in or look for holes, that is what the separate check below is for. WordPress on its own isn't an error, so it doesn't change the score. A site that hides all these traces may go unrecognised.",
        ],
      },
      {
        h: "WordPress security",
        body: [
          "It is a separate check and doesn't affect the score. We read the versions of WordPress, plugins and themes from public files and compare them with the lists of wordpress.org and the WPVulnerability database. We don't sign in or test whether a flaw really works. When we can't read a version, we say so.",
          "The risk is high if there is a critical finding: a WordPress version marked as insecure, a flaw that is already being exploited, has an EPSS of at least 10%, a severity of at least 9, or a severity of at least 7 and works without signing in and without anyone's click, a plugin removed for security reasons, a public error log or a missing HTTPS. It is raised for other known flaws, removed plugins and unsupported PHP. We don't calculate the probability that your website gets hacked, because it can't be done honestly from outside.",
        ],
      },
      {
        h: "Speed",
        body: [
          "The numbers come from Google PageSpeed Insights. The test on a simulated phone (Lighthouse) is the same for everyone and is good for comparing before and after. If the website has enough visitors, Google also adds data from real Chrome users over the last 28 days, and those matter more.",
          "When the test isn't available, you only see what we measured ourselves: the server response and the size of the HTML. We never fill in a made-up number.",
        ],
      },
    ],
  },
  cs: {
    sections: [
      {
        h: "Co kontrolujeme",
        body: [
          "Stáhneme stránku, kterou zadáte, k ní robots.txt, sitemapu, llms.txt a hlavičky odpovědi serveru a u sebe je zkontrolujeme. Trvá to pár vteřin a report se otevře. Mezitím běží test rychlosti od Googlu a výsledky doplní zhruba do minuty.",
          "Jen čteme, na webu se nic nemění. Kontrolujeme jednu zadanou stránku, obvykle úvodní, ne celý web.",
          "Když si web vykresluje obsah až JavaScriptem, vidíme skoro prázdnou stránku, stejně jako většina robotů AI. Report to řekne a texty, které nemohl přečíst, nehodnotí. A když web našeho robota odmítne, napíšeme vám to, místo abychom auditovali stránku s odmítnutím.",
        ],
      },
      {
        h: "Změřeno, nebo odhad",
        body: [
          "Většina nálezů je změřená: viděli jsme je přímo na webu, třeba chybějící značku, zablokovaného robota nebo pomalou odezvu. Co jen odvozujeme z nepřímých známek, má označení „Odhad“.",
          "Skóre toho, jak často vás AI zmiňuje, neukazujeme. Bezplatný report se ChatGPT ani Perplexity na nic neptá a odhadnuté číslo vedle skutečných měření by vás mátlo.",
        ],
      },
      {
        h: "Kontrola po opravě",
        body: [
          "Tlačítko „Prověřit znovu“ spustí nový audit a porovná ho s předchozím auditem stejné adresy. Za opravené považujeme jen to, co stejná kontrola znovu prošla a dopadla dobře. Když neproběhla, třeba proto, že test od Googlu nebyl dostupný, napíšeme „Tentokrát neověřeno“. Problém, který jsme minule nehledali, označíme „Nově kontrolujeme“, ne jako rozbitý.",
          "Dokud běží test od Googlu, o rychlosti, kontrastu a velikosti tlačítek nic netvrdíme. Rychlost navíc mezi měřeními trochu kolísá, takže může přejít přes hranici, i když se na webu nic nezměnilo. Skóre oblasti porovnáváme, jen když jsme v ní obakrát kontrolovali totéž.",
        ],
      },
      {
        h: "Data v sitemapě",
        body: [
          "Čteme sitemapy uvedené v robots.txt nebo na obvyklých adresách, z každé nejvýš 500 kB, a k nim nejvýš pět dalších, na které odkazují. Hlásíme data změn (lastmod), která nejdou přečíst nebo jsou víc než den v budoucnosti. Chybějící datum není chyba, protože je nepovinné.",
          "Když má datum aspoň pět stránek a všechny ho mají stejné, zmíníme to jako „Odhad“: sitemapa jim nejspíš dává čas, kdy se sama vytvořila, web ale mohl být i čerstvě spuštěný.",
          "Při opakovaném auditu porovnáme i datum kontrolované stránky, v sitemapě a ve strukturovaných datech (dateModified), s otiskem jejího hlavního textu. Když se datum posunulo a text je stejný, uvidíte upozornění s označením „Odhad“. Čísla a slova z dat do otisku nepočítáme, protože počítadla a dnešní datum se mění samy. Skóre to neovlivní.",
        ],
      },
      {
        h: "Jak nálezy řadíme",
        body: [
          "Každý nález má dopad (jak moc škodí návštěvnosti, prodeji nebo souladu se zákonem, 1 až 3) a náročnost opravy (1 až 3). Priorita = dopad × 3 + (3 − náročnost). Od 10 je nález kritický, od 8 důležitý, od 6 střední, zbytek jsou drobnosti.",
          "Kritické a důležité nálezy najdete pod nadpisem „Opravte nejdřív“. Velký dopad se snadnou opravou má označení „Rychlá oprava“.",
        ],
      },
      {
        h: "Jak počítáme skóre",
        body: [
          "Každá oblast začíná na 100 bodech. Kritický nález ubere 28, důležitý 16, střední 8 a drobnost 3. Oblast s kritickým nálezem dostane nejvýš 69 bodů, takže se vážná chyba nikdy neschová za zelené číslo. Celkové skóre je průměr tří oblastí.",
          "0 až 39 potřebuje práci, 40 až 69 je co zlepšit, 70 až 100 je v dobré kondici.",
        ],
      },
      {
        h: "Přístupnost",
        body: [
          "Testujeme nástrojem axe-core, na kterém stojí i Google Lighthouse, a přidáváme vlastní kontroly kódu podle WCAG 2.2. Kontrast textů a velikost tlačítek jdou změřit jen ve skutečném prohlížeči, bereme je proto z testu Googlu. Když není dostupný, report napíše, že tyhle dvě věci změřené nejsou.",
          "Automatické testy pokryjí zhruba třetinu až polovinu kritérií WCAG. Proto je v reportu i seznam věcí k ruční kontrole. Výsledek bez chyb je dobré znamení, ne certifikát.",
        ],
      },
      {
        h: "Viditelnost v AI",
        body: [
          "Rozlišujeme dva druhy robotů. Vyhledávací (OAI-SearchBot, Claude-SearchBot, PerplexityBot a Googlebot, o kterého se opírají AI odpovědi Googlu) rozhodují, jestli vás AI najde a ocituje, a jejich zablokování je vážný nález. Tréninkoví (například GPTBot, ClaudeBot, Google-Extended a CCBot) sbírají texty pro trénování modelů. Jejich zablokování je vaše volba, proto ho jen zmíníme.",
          "Dál kontrolujeme, jestli jde obsah přečíst bez JavaScriptu, jestli strukturovaná data popisují firmu, jestli se texty dobře citují a jestli je jasné, kdo za webem stojí. Zda vás AI doporučí, záleží i na recenzích a zmínkách jinde, a to z jedné stránky změřit nejde.",
          "llms.txt je zatím jen návrh, ne zavedený standard. Zmíníme ho, ale skóre skoro neovlivní.",
        ],
      },
      {
        h: "WordPress",
        body: [
          "WordPress poznáme ze samotné stránky: podle značky v hlavičce a podle adres souborů, které načítá. Když stránka ukazuje číslo verze, porovnáme ho s veřejným seznamem WordPress.org, který říká, jestli je verze aktuální, zastaralá, nebo nebezpečná. Vypisujeme pluginy, jejichž soubory stránka načítá.",
          "Report se nezkouší přihlásit ani nehledá díry, k tomu je samostatný test níže. WordPress sám o sobě není chyba, proto skóre nemění. Web, který tyhle stopy skrývá, poznat nemusíme.",
        ],
      },
      {
        h: "Bezpečnost WordPressu",
        body: [
          "Je to samostatný test a skóre neovlivňuje. Verze WordPressu, pluginů a šablon čteme z veřejných souborů a porovnáváme je se seznamy wordpress.org a s databází WPVulnerability. Nepřihlašujeme se ani nezkoušíme, jestli chyba opravdu funguje. Když se verze zjistit nedá, řekneme to.",
          "Riziko je vysoké, když je mezi nálezy kritický: verze WordPressu označená jako nebezpečná, chyba, kterou už útočníci zneužívají, má EPSS aspoň 10 %, závažnost aspoň 9, nebo závažnost aspoň 7 a funguje bez přihlášení i bez cizího kliknutí, plugin stažený z bezpečnostních důvodů, veřejný záznam chyb nebo chybějící HTTPS. Zvýšené je u ostatních známých chyb, stažených pluginů a nepodporovaného PHP. Pravděpodobnost, že vám web někdo napadne, nepočítáme, protože to zvenku poctivě nejde.",
        ],
      },
      {
        h: "Rychlost",
        body: [
          "Čísla pocházejí z Google PageSpeed Insights. Test na simulovaném telefonu (Lighthouse) je pro všechny stejný a hodí se k porovnání před úpravou a po ní. Když má web dost návštěvníků, Google přidá i data od skutečných uživatelů Chromu za posledních 28 dní, a ta mají větší váhu.",
          "Když test není dostupný, uvidíte jen to, co jsme změřili sami: odezvu serveru a velikost HTML. Vymyšlené číslo nikdy nedoplníme.",
        ],
      },
    ],
  },
};

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { locale } = await props.params;
  if (!isLocale(locale)) return {};
  const dict = getDict(locale);
  return {
    title: dict.methodology.title,
    description: dict.methodology.intro,
    alternates: {
      canonical: `/${locale}/methodology`,
      languages: { en: "/en/methodology", cs: "/cs/methodology" },
    },
  };
}

export default async function MethodologyPage(props: Props) {
  const { locale } = await props.params;
  if (!isLocale(locale)) notFound();
  const dict = getDict(locale);
  const c = content[locale];

  return (
    <article className="mx-auto max-w-3xl px-4 py-12">
      <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">{dict.methodology.title}</h1>
      <p className="text-muted mt-3 text-lg leading-relaxed">{dict.methodology.intro}</p>
      <div className="mt-10 space-y-10">
        {c.sections.map((s) => (
          <section key={s.h}>
            <h2 className="text-xl font-bold mb-3">{s.h}</h2>
            {s.body.map((par, i) => (
              <p key={i} className="mb-3 leading-relaxed">
                {par}
              </p>
            ))}
          </section>
        ))}
      </div>
    </article>
  );
}
