import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LegalPage, type LegalContent } from "@/components/LegalPage";
import { isLocale, type Locale } from "@/lib/i18n";
import { getDict } from "@/lib/i18n/dictionaries";
import { CREATOR, RETENTION } from "@/lib/site";

interface Props {
  params: Promise<{ locale: string }>;
}

/** Date this policy text was last edited. Bump it whenever the copy changes. */
const UPDATED = "2026-12-30";

const reportMonths = Math.round(RETENTION.reportDays / 30);
const leadYears = Math.round(RETENTION.leadDays / 365);

/** Registered details, printed only once they are filled in in site.ts. */
const registered = (idLabel: string) =>
  [CREATOR.ico && `${idLabel} ${CREATOR.ico}`, CREATOR.address].filter(Boolean).join(", ");

const content: Record<Locale, LegalContent> = {
  en: {
    intro:
      "This page explains what happens to data when you use Czech Th!s Report – what is stored, why, for how long, and who else sees it. The tool deliberately collects as little as it can.",
    sections: [
      {
        h: "Who is responsible",
        body: [
          `The controller is ${CREATOR.name}, operating as ${CREATOR.studio} (${CREATOR.url}).${registered("Company ID (IČO)") ? ` ${registered("Company ID (IČO)")}.` : ""}`,
          `For anything in this policy – including a request to see or delete your data – write to ${CREATOR.email}. You will get an answer within 30 days.`,
        ],
      },
      {
        h: "The address you submit for an audit",
        body: [
          "When you run an audit we fetch the address you entered and everything publicly available at it: the page HTML, robots.txt, sitemap.xml, llms.txt and the HTTP response headers. Google's speed test also returns a small picture of the page on a phone, which we store with the report. We only read; nothing on the audited site is changed.",
          "The resulting report is stored under a random identifier and is readable by anyone who has the link. It is not listed anywhere on this site and search engines are asked not to index it (robots.txt), but treat the link as semi-public and share it accordingly.",
          `Reports are deleted automatically ${reportMonths} months after they are created. If you want one removed sooner, send us the link. Exception: reports of a site registered in a signed-in account are its history and are kept for as long as the site stays in the account; after it is removed, the normal period applies.`,
        ],
      },
      {
        h: "The WordPress security check",
        body: [
          "When you run the check, we open the address you entered and a few dozen public files on it. We look for user names only to see whether they are public, and show them shortened. The result is sent to your browser and we don't store it or the address. We ask wordpress.org and wpvulnerability.net about versions and known flaws; they receive only the name of a plugin, theme or version of WordPress, not your website or anything about you. We keep their answers for up to a week.",
        ],
      },
      {
        h: "The contact form",
        body: [
          "If you write to us through the form, we process the name, e-mail address and message you type, plus the identifier of the report you had open, so the reply makes sense. The purpose is answering your enquiry and, if it leads to one, agreeing a job.",
          `That message is stored on our server and forwarded to us by e-mail. We keep it for ${leadYears} years so we can look up what was agreed, then delete it.`,
        ],
      },
      {
        h: "Private client reports and the waitlist",
        body: [
          `We may prepare a private report about your website and send you a link. With it we store the name we address you by, the text written for you, how many times the report was opened and when it was last opened. If you answer, we store what you ticked and your message. The report is deleted after 2 years at the latest and your answer after ${leadYears} years, or both whenever you ask.`,
          "If you join the waitlist for website monitoring, we store your e-mail, the plan you are interested in, your note and the date. We use them only to write to you about this service and delete them after 12 months, or as soon as you ask.",
        ],
      },
      {
        h: "Cookies, statistics and technical data",
        body: [
          "We count visits to this site with our own tool: the page viewed, the referring site, campaign tags, screen size and whether a form was sent. It stores nothing in your browser and sets no cookies. To avoid counting you twice, the server turns your IP address and browser type into a hash using a key that is replaced every day and deleted; the IP address itself is not stored. The statistics are deleted after 25 months. We also count how often things in the report are used (for example opening a finding or copying a link) and how long audits take, without any link to a person or an audited address. There are no advertising pixels and no third-party tracking, and fonts are served from our own server.",
          "The site uses only strictly necessary cookies, so there is no cookie banner. A sign-in cookie is set when you sign in to the account area (currently a closed test); it holds a random session key and expires after 30 days or when you sign out. Another one is set for up to 10 minutes while an account owner connects Google, to protect the connection from being hijacked.",
          "Your IP address is held in the server's memory for a few minutes to limit the number of audits, messages and sign-in attempts. We never write it to our database. Our hosting provider also keeps short-term technical logs of requests, including IP addresses, to run and secure the service.",
          "Ticks in a report and your choice of light or dark mode are saved in your own browser (localStorage). They never reach our server, with one exception: in a private client report, what you ticked is sent when you press Send.",
        ],
      },
      {
        h: "The account area (closed test)",
        body: [
          "For the account itself we store your e-mail address, a hash of your password (never the password), your websites and their settings, and a log of AI feature use. We use the e-mail address for signing in and for outage alerts, which you can turn off for each website. We keep the account until you ask us to delete it; the AI log is deleted after 25 months, availability checks after 90 days and the list of outages after 25 months.",
          "Signed-in owners can add their own websites. For those sites we store weekly audit reports and, if the owner installs our measuring code, visitor statistics of that website: pages viewed, the referring site, campaign tags, screen size and conversions. IP addresses are not stored – an anonymous visitor is counted through a hash with a salt that is deleted daily; a random identifier is kept in the visitor's browser only after they consent to cookies on that website. For these statistics the website's owner is the controller and we process them on their behalf. They are deleted after 25 months, or immediately when the site is removed.",
          "If the owner installs the optional crawler log, their server reports visits of search engine and AI robots (robot name, page, response code). The robot's IP address is used only to verify it is genuine and is not stored.",
          "If the owner connects Google Search Console, we keep an encrypted access key to read their search data and to submit their sitemap. Disconnecting deletes the key and the data read with it, and cancels the access at Google.",
        ],
      },
      {
        h: "Who else the data reaches",
        body: [
          "Railway (hosting) runs the server and therefore stores the database on our behalf.",
          "Resend (Plus Five Five, Inc., e-mail delivery) transmits messages from the contact form, answers from client reports, waitlist sign-ups and outage alerts.",
          "Google (Search Console API) – only for owners who connected it, to read their own search data.",
          "OpenAI – in the account area only, it receives the public content of the owner's homepage, their questions, and search terms from their statistics, to check citations in ChatGPT and suggest topics. No visitor identifiers are sent, and we ask OpenAI not to store the requests.",
          "Google PageSpeed Insights receives the address you submitted – that is how the loading-speed measurement is taken. Nothing about you personally is sent with it.",
          "Stripe – only if you decide to donate; the payment takes place on its website under its own terms.",
          "Some of these companies are based in the USA, so data may be transferred outside the EU. The transfers rely on the EU–US Data Privacy Framework or on the standard contractual clauses approved by the European Commission. We will send you details on request.",
          "Nobody else, unless the law requires it. We do not sell data, share it for advertising, or use it to train anything.",
        ],
      },
      {
        h: "Why we may process the data",
        body: [
          "Audits and accounts: to provide the service you asked for (performance of a contract, Article 6(1)(b) GDPR). Waitlist: your consent (Article 6(1)(a)), which you can withdraw at any time by e-mail. Contact form and answers in client reports: to answer you and take steps before a contract (Article 6(1)(b)); keeping the message afterwards rests on our legitimate interest in being able to show what was agreed (Article 6(1)(f)).",
          "Visit statistics of this site, limiting the number of requests and technical logs: our legitimate interest in knowing how the site is used and in protecting it from abuse (Article 6(1)(f)). You can object to it at any time.",
          "You don't have to give us any data, but without an address we can't run an audit and without an e-mail address we can't reply. We make no automated decisions about you.",
        ],
      },
      {
        h: "How we protect the data",
        body: [
          "All traffic is encrypted (HTTPS). Passwords and sign-in keys are stored only as hashes, and Google access keys are encrypted with a secret kept outside the database. Each account can reach only its own websites, and expired data is deleted automatically every day.",
        ],
      },
      {
        h: "Your rights",
        body: [
          "Under the GDPR you can ask us for a copy of your data, for it to be corrected or deleted, for your data in a portable format, for processing to be restricted, and you can object to processing based on legitimate interest. Where processing rests on your consent, you can withdraw it at any time.",
          `Write to ${CREATOR.email} – no particular form is needed. If you believe we have handled your data badly, you can complain to the Czech data protection authority, Úřad pro ochranu osobních údajů (uoou.gov.cz).`,
        ],
      },
    ],
  },
  cs: {
    intro:
      "Tahle stránka popisuje, co se stane s daty, když použijete Czech Th!s Report – co se ukládá, proč, na jak dlouho a kdo další se k tomu dostane. Nástroj záměrně sbírá co nejméně.",
    sections: [
      {
        h: "Kdo za to odpovídá",
        body: [
          `Správcem osobních údajů je ${CREATOR.name}, podnikající pod značkou ${CREATOR.studio} (${CREATOR.url}).${registered("IČO") ? ` ${registered("IČO")}.` : ""}`,
          `S čímkoli z těchto zásad – včetně žádosti o výpis nebo výmaz vašich údajů – se obraťte na ${CREATOR.email}. Odpověď dostanete do 30 dnů.`,
        ],
      },
      {
        h: "Adresa, kterou zadáte k auditu",
        body: [
          "Když spustíte audit, stáhneme zadanou adresu a všechno, co je na ní veřejně dostupné: HTML stránky, robots.txt, sitemap.xml, llms.txt a hlavičky HTTP odpovědi. Test rychlosti od Googlu k tomu vrátí malý obrázek stránky na telefonu, který uložíme s reportem. Pouze čteme; na prověřovaném webu se nic nemění.",
          "Výsledný report se uloží pod náhodným identifikátorem a přečte si ho každý, kdo má odkaz. Nikde na tomhle webu ho nevypisujeme a vyhledávače žádáme, aby ho neindexovaly (robots.txt), ale berte ten odkaz jako polověřejný a podle toho ho sdílejte.",
          `Reporty se automaticky mažou ${reportMonths} měsíců od vytvoření. Pokud chcete některý smazat dřív, pošlete nám na něj odkaz. Výjimka: reporty webu přidaného do přihlášeného účtu tvoří jeho historii a uchováváme je, dokud je web v účtu; po jeho odebrání platí běžná lhůta.`,
        ],
      },
      {
        h: "Bezpečnostní test WordPressu",
        body: [
          "Když test spustíte, otevřeme zadanou adresu a pár desítek veřejných souborů na ní. Uživatelská jména hledáme jen proto, abychom zjistili, jestli jsou veřejná, a ukazujeme je zkrácená. Výsledek pošleme do vašeho prohlížeče a neukládáme ho, stejně jako adresu webu. Na verze a známé chyby se ptáme služeb wordpress.org a wpvulnerability.net; dostanou jen název pluginu, šablony nebo verzi WordPressu, ne váš web ani nic o vás. Jejich odpovědi si necháváme nejvýš týden.",
        ],
      },
      {
        h: "Kontaktní formulář",
        body: [
          "Když nám napíšete přes formulář, zpracujeme jméno, e-mail a text zprávy, které vyplníte, plus identifikátor reportu, který jste měli otevřený – aby odpověď dávala smysl. Účelem je zodpovědět váš dotaz a případně se domluvit na zakázce.",
          `Zprávu ukládáme na našem serveru a zároveň si ji přeposíláme e-mailem. Uchováváme ji ${leadYears} roky, abychom si mohli dohledat, co bylo domluveno, a pak ji smažeme.`,
        ],
      },
      {
        h: "Soukromé klientské reporty a čekací listina",
        body: [
          `Můžeme pro vás připravit soukromý report o vašem webu a poslat vám odkaz. Ukládáme k němu jméno, kterým vás oslovujeme, text napsaný pro vás, kolikrát se report otevřel a kdy naposledy. Když odpovíte, uložíme, co jste zaškrtli, a vaši zprávu. Report smažeme nejpozději po 2 letech a vaši odpověď po ${leadYears} letech, nebo obojí, kdykoli o to požádáte.`,
          "Když se přidáte na čekací listinu hlídání webů, uložíme váš e-mail, tarif, který vás zajímá, vaši poznámku a datum. Použijeme je jen k tomu, abychom vám napsali o téhle službě, a smažeme je po 12 měsících, nebo hned, jak o to požádáte.",
        ],
      },
      {
        h: "Cookies, statistiky a technické údaje",
        body: [
          "Návštěvy tohoto webu počítáme vlastním nástrojem: zobrazenou stránku, web, ze kterého jste přišli, značky kampaní, velikost obrazovky a to, zda byl odeslán formulář. Do prohlížeče se kvůli tomu nic neukládá a nevzniká žádná cookie. Abychom vás nepočítali dvakrát, server z vaší IP adresy a typu prohlížeče vypočítá otisk pomocí klíče, který se každý den mění a maže; samotnou IP adresu neukládáme. Statistiky se mažou po 25 měsících. Kromě toho počítáme, jak často se v reportu co používá (třeba rozbalení nálezu nebo zkopírování odkazu) a jak dlouho audity trvají, bez vazby na člověka i na prověřovanou adresu. Reklamní pixely ani sledování třetích stran tu nejsou a písma načítáme z vlastního serveru.",
          "Web používá jen nezbytné cookies, proto tu není cookie lišta. Přihlašovací cookie vzniká, když se přihlásíte do účtu (zatím v uzavřeném testování); obsahuje náhodný klíč relace a zaniká po 30 dnech nebo odhlášením. Další vzniká nejvýše na 10 minut, když vlastník účtu připojuje Google, a chrání připojení před zneužitím.",
          "Vaši IP adresu držíme několik minut v paměti serveru, abychom omezili počet auditů, zpráv a pokusů o přihlášení. Do naší databáze ji nikdy nezapisujeme. Krátkodobé technické záznamy požadavků včetně IP adres vede také poskytovatel hostingu kvůli provozu a zabezpečení služby.",
          "Zaškrtnutí v reportu a volba světlého nebo tmavého režimu se ukládají ve vašem prohlížeči (localStorage). Na náš server se nedostanou, s jedinou výjimkou: v soukromém klientském reportu se to, co jste zaškrtli, odešle, když kliknete na Odeslat.",
        ],
      },
      {
        h: "Účty (uzavřené testování)",
        body: [
          "K samotnému účtu ukládáme váš e-mail, otisk hesla (nikdy samotné heslo), vaše weby a jejich nastavení a záznam o používání funkcí s AI. E-mail slouží k přihlášení a k upozorněním na výpadky, která jdou u každého webu vypnout. Účet vedeme, dokud nepožádáte o jeho smazání; záznam o AI se maže po 25 měsících, kontroly dostupnosti po 90 dnech a seznam výpadků po 25 měsících.",
          "Přihlášení vlastníci si mohou přidat své weby. U nich ukládáme týdenní reporty z auditů a – pokud vlastník vloží náš měřicí kód – statistiky návštěvnosti daného webu: zobrazené stránky, web, ze kterého návštěvník přišel, značky kampaní, velikost obrazovky a konverze. IP adresy neukládáme – anonymního návštěvníka počítáme přes otisk se solí, která se každý den maže; náhodný identifikátor se v prohlížeči návštěvníka drží až poté, co na daném webu souhlasí s cookies. U těchto statistik je správcem vlastník webu a my je zpracováváme jeho jménem. Mažou se po 25 měsících, nebo hned po odebrání webu.",
          "Pokud vlastník nainstaluje volitelný záznam robotů, jeho server nám hlásí návštěvy robotů vyhledávačů a AI (název robota, stránka, kód odpovědi). IP adresu robota použijeme jen k ověření, že je pravý, a neukládáme ji.",
          "Pokud vlastník připojí Google Search Console, uchováváme šifrovaný přístupový klíč ke čtení jeho dat z vyhledávání a k odeslání sitemapy. Odpojením smažeme klíč i data, která jsme s ním načetli, a přístup u Googlu zrušíme.",
        ],
      },
      {
        h: "Ke komu se údaje dostanou",
        body: [
          "Railway (hosting) provozuje server, a tím pádem pro nás uchovává databázi.",
          "Resend (Plus Five Five, Inc., doručování e-mailů) přenáší zprávy z kontaktního formuláře, odpovědi z klientských reportů, přihlášení na čekací listinu a upozornění na výpadky.",
          "Google (Search Console API) – jen u vlastníků, kteří ho připojili, ke čtení jejich vlastních dat z vyhledávání.",
          "OpenAI – jen v účtech; dostává veřejný obsah úvodní stránky webu vlastníka, jeho otázky a hledané výrazy z jeho statistik, abychom ověřili citace v ChatGPT a navrhli témata. Identifikátory návštěvníků se neposílají a požadavky odesíláme s volbou, aby je OpenAI neukládala.",
          "Google PageSpeed Insights dostane adresu, kterou jste zadali – tak se měří rychlost načítání. Nic o vás osobně se s ní neposílá.",
          "Stripe – jen pokud se rozhodnete přispět; platba probíhá na jeho webu a podle jeho podmínek.",
          "Některé z těchto firem sídlí v USA, údaje se proto mohou předávat mimo EU. Předání stojí na rámci EU–USA pro ochranu údajů (Data Privacy Framework) nebo na standardních smluvních doložkách schválených Evropskou komisí. Podrobnosti vám na požádání pošleme.",
          "Nikdo další, pokud nám to neukládá zákon. Údaje neprodáváme, nesdílíme je pro reklamu ani na nich nic netrénujeme.",
        ],
      },
      {
        h: "Proč údaje smíme zpracovávat",
        body: [
          "Audity a účty: poskytnutí služby, o kterou jste požádali (plnění smlouvy, čl. 6 odst. 1 písm. b) GDPR). Čekací listina: váš souhlas (písm. a)), který můžete kdykoli e-mailem odvolat. Kontaktní formulář a odpovědi v klientských reportech: odpověď na dotaz a kroky před uzavřením smlouvy (písm. b)); pozdější uchování zprávy stojí na našem oprávněném zájmu doložit, co bylo domluveno (písm. f)).",
          "Statistiky návštěv tohoto webu, omezení počtu požadavků a technické záznamy: náš oprávněný zájem vědět, jak se web používá, a chránit ho před zneužitím (písm. f)). Proti tomu můžete kdykoli vznést námitku.",
          "Žádné údaje nám dát nemusíte, ale bez adresy nespustíme audit a bez e-mailu vám neodpovíme. Automatizovaně o vás nerozhodujeme.",
        ],
      },
      {
        h: "Jak údaje chráníme",
        body: [
          "Veškerý přenos je šifrovaný (HTTPS). Hesla a přihlašovací klíče ukládáme jen jako otisky a přístupové klíče ke Googlu šifrujeme tajným klíčem, který leží mimo databázi. Každý účet se dostane jen ke svým webům a prošlá data se každý den automaticky mažou.",
        ],
      },
      {
        h: "Vaše práva",
        body: [
          "Podle GDPR nás můžete požádat o kopii svých údajů, o jejich opravu nebo výmaz, o předání v přenositelném formátu, o omezení zpracování a můžete vznést námitku proti zpracování založenému na oprávněném zájmu. Tam, kde zpracování stojí na vašem souhlasu, ho můžete kdykoli odvolat.",
          `Napište na ${CREATOR.email} – žádný formulář na to není potřeba. Pokud si myslíte, že jsme s vašimi údaji naložili špatně, můžete si stěžovat u Úřadu pro ochranu osobních údajů (uoou.gov.cz).`,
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
    title: dict.privacy.title,
    description: content[locale].intro,
    alternates: {
      canonical: `/${locale}/privacy`,
      languages: { en: "/en/privacy", cs: "/cs/privacy" },
    },
  };
}

export default async function PrivacyPage(props: Props) {
  const { locale } = await props.params;
  if (!isLocale(locale)) notFound();
  const dict = getDict(locale);
  return <LegalPage title={dict.privacy.title} updatedLabel={dict.privacy.updated} updated={UPDATED} content={content[locale]} />;
}
