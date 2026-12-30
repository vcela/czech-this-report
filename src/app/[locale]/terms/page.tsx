import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LegalPage, type LegalContent } from "@/components/LegalPage";
import { isLocale, type Locale } from "@/lib/i18n";
import { getDict } from "@/lib/i18n/dictionaries";
import { CREATOR } from "@/lib/site";

interface Props {
  params: Promise<{ locale: string }>;
}

/** Date these terms were last edited. Bump it whenever the copy changes. */
const UPDATED = "2026-12-30";

const content: Record<Locale, LegalContent> = {
  en: {
    intro: "The rules for using Czech Th!s Report. By running an audit or signing in to an account you agree to them.",
    sections: [
      {
        h: "Who runs the service",
        body: [
          `${CREATOR.name}, operating as ${CREATOR.studio}, company ID (IČO) ${CREATOR.ico}, ${CREATOR.address}, Czech Republic. Contact: ${CREATOR.email}.`,
        ],
      },
      {
        h: "What you get",
        body: [
          "A free automated audit of a public web page: AI visibility, SEO, accessibility and speed. No sign-up is needed. The service is provided as it is – it may be unavailable, change or end.",
          "The report is information, not a promise. Automated checks find only part of the problems, some results are estimates (the report marks them), and nobody can guarantee a position in a search engine or a mention by an AI assistant. The findings on accessibility and cookies are not legal advice.",
        ],
      },
      {
        h: "What you may audit",
        body: [
          "Only addresses that are publicly available. Don't use the tool to overload someone's website, to look for ways to attack it, or to get around the limit on the number of audits. We may block anyone who does.",
          "Run the WordPress security check only on websites that are yours or whose owner agrees with it. It reads public files and compares versions with a database of known flaws. It finds only part of the problems, and a result without findings doesn't mean the website is secure.",
          "The audit only reads what any visitor can see. If you run a website and don't want us to audit it, block the user agent CzechThisReportBot on your server or write to us.",
          "Anyone who has the link to a report can open it. Share it with that in mind.",
        ],
      },
      {
        h: "Accounts",
        body: [
          "Accounts are in closed testing and free of charge. Keep your password to yourself and tell us if someone else may have it.",
          "Add only websites that you own or manage with the owner's consent. For those sites we run regular audits and availability checks and e-mail you about outages. An outage alert may arrive late or not at all, so don't rely on it as your only monitoring.",
          "AI credits only limit how much the AI features are used. They have no monetary value and unused ones don't carry over. Texts and suggestions written by AI can be wrong; check them before you use them.",
          "You can remove a website at any time in its settings. To close the whole account, write to us and we will delete it with all its data. We may close an account that breaks these terms.",
        ],
      },
      {
        h: "Visitor statistics: data processing agreement",
        body: [
          "If you put our measuring code or crawler log on your website, you are the controller of your visitors' personal data and we are your processor. This section is the agreement required by Article 28 of the GDPR. It lasts for as long as the website stays in your account.",
          "What we process: pages viewed, the referring address, campaign tags, on-site searches, form submissions (that one was sent, not what was in it), conversions and their value, screen size, and a visitor identifier – a daily changing anonymous hash or, with consent, a random identifier. The IP address and browser type are used to calculate the hash and are not stored. The data concerns visitors to your website and its purpose is to give you statistics.",
          "We process the data only on your instructions, which are these terms and your settings, and tell you if we think an instruction breaks the law. Everyone with access to the data is bound by confidentiality. We protect the data with encrypted transfer, restricted access and separation of accounts.",
          "You agree to our use of Railway Corporation (hosting) as a sub-processor. We will e-mail you before adding or replacing one, and you can object by removing the code. Sub-processors are bound by the same data protection duties, and transfers outside the EU rely on the safeguards described in the privacy policy.",
          "We help you answer your visitors' requests and meet your duties on security, breach reporting and impact assessments. We report a personal data breach to you without undue delay after we learn of it. On request we give you the information needed to show that these duties are met and allow an audit.",
          "The statistics are deleted after 25 months, or as soon as you remove the website from your account. Download anything you want to keep first.",
          "You are responsible for telling your visitors about the measuring and for calling the consent command only after they have really agreed.",
        ],
      },
      {
        h: "Waitlist for monitoring",
        body: ["Joining the waitlist is free and is not an order. The prices shown there are preliminary. If the service opens, we will write to you with the final terms and you decide then."],
      },
      {
        h: "Donations",
        body: ["If a donation button is shown, donating is voluntary. It is not payment for a service and gives you no extra features. Stripe processes the payment and we never see your card number."],
      },
      {
        h: "Liability",
        body: [
          "We are not liable for damage caused by relying on a report, by an outage of the service or by changes you make to your website because of it, to the extent the law allows. This does not limit liability for harm caused intentionally or by gross negligence, for harm to a person's natural rights, or the rights you have as a consumer.",
        ],
      },
      {
        h: "Changes, law and disputes",
        body: [
          "We may change these terms; the date at the top shows the current version. We e-mail account holders about significant changes in advance, and anyone who disagrees can close their account.",
          "Czech law applies. If you are a consumer, you keep the protection of the mandatory rules of the country you live in. Consumers can take a dispute out of court to the Czech Trade Inspection Authority (Česká obchodní inspekce, coi.cz).",
        ],
      },
    ],
  },
  cs: {
    intro: "Pravidla pro používání Czech Th!s Report. Spuštěním auditu nebo přihlášením do účtu s nimi souhlasíte.",
    sections: [
      {
        h: "Kdo službu provozuje",
        body: [`${CREATOR.name}, podnikající pod značkou ${CREATOR.studio}, IČO ${CREATOR.ico}, ${CREATOR.address}. Kontakt: ${CREATOR.email}.`],
      },
      {
        h: "Co dostanete",
        body: [
          "Bezplatný automatický audit veřejné webové stránky: viditelnost v AI, SEO, přístupnost a rychlost. Registrace není potřeba. Službu poskytujeme tak, jak je – může mít výpadek, změnit se nebo skončit.",
          "Report je informace, ne slib. Automatické kontroly najdou jen část problémů, některé výsledky jsou odhady (report je označuje) a pozici ve vyhledávači ani zmínku od AI asistenta nemůže zaručit nikdo. Zjištění o přístupnosti a cookies nejsou právní poradenství.",
        ],
      },
      {
        h: "Co smíte auditovat",
        body: [
          "Jen veřejně dostupné adresy. Nepoužívejte nástroj k přetěžování cizích webů, k hledání cest, jak na ně zaútočit, ani k obcházení limitu na počet auditů. Kdo to dělá, toho můžeme zablokovat.",
          "Bezpečnostní test WordPressu spouštějte jen na webech, které jsou vaše nebo jejichž majitel souhlasí. Čte veřejné soubory a porovnává verze s databází známých chyb. Najde jen část problémů a výsledek bez nálezů neznamená, že je web bezpečný.",
          "Audit pouze čte to, co vidí každý návštěvník. Pokud provozujete web a nechcete, abychom ho auditovali, zablokujte na svém serveru user agent CzechThisReportBot nebo nám napište.",
          "Report si otevře každý, kdo má odkaz. Počítejte s tím, když ho sdílíte.",
        ],
      },
      {
        h: "Účty",
        body: [
          "Účty jsou v uzavřeném testování a zdarma. Heslo si nechte pro sebe, a kdyby ho mohl znát někdo jiný, dejte nám vědět.",
          "Přidávejte jen weby, které vlastníte nebo spravujete se souhlasem vlastníka. U nich pravidelně spouštíme audity, kontrolujeme dostupnost a o výpadcích vám pošleme e-mail. Upozornění může dorazit pozdě nebo vůbec, proto na něj nespoléhejte jako na jediné hlídání.",
          "Kredity pouze omezují, kolik se používají funkce s AI. Nemají peněžní hodnotu a nevyužité se nepřevádějí. Texty a návrhy od AI mohou být chybné, před použitím je zkontrolujte.",
          "Web můžete kdykoli odebrat v jeho nastavení. Když chcete zrušit celý účet, napište nám a smažeme ho i se všemi daty. Účet, který tyto podmínky porušuje, můžeme zrušit.",
        ],
      },
      {
        h: "Statistiky návštěvnosti: smlouva o zpracování údajů",
        body: [
          "Pokud na svůj web vložíte náš měřicí kód nebo záznam robotů, jste správcem osobních údajů svých návštěvníků a my jsme váš zpracovatel. Tato část je smlouvou podle článku 28 GDPR. Platí po dobu, kdy je web ve vašem účtu.",
          "Co zpracováváme: zobrazené stránky, odkazující adresu, značky kampaní, hledání na webu, odeslání formuláře (že k němu došlo, ne co v něm bylo), konverze a jejich hodnotu, velikost obrazovky a identifikátor návštěvníka – anonymní otisk, který se každý den mění, nebo se souhlasem náhodný identifikátor. IP adresa a typ prohlížeče slouží k výpočtu otisku a neukládají se. Údaje se týkají návštěvníků vašeho webu a účelem je poskytnout vám statistiky.",
          "Údaje zpracováváme jen podle vašich pokynů, kterými jsou tyto podmínky a vaše nastavení, a upozorníme vás, pokud by podle nás pokyn porušoval zákon. Každý, kdo má k údajům přístup, je vázán mlčenlivostí. Údaje chráníme šifrovaným přenosem, omezeným přístupem a oddělením účtů.",
          "Souhlasíte s tím, že jako dalšího zpracovatele používáme Railway Corporation (hosting). Než přidáme nebo vyměníme dalšího, napíšeme vám e-mail a vy můžete vznést námitku tím, že kód odeberete. Další zpracovatelé mají stejné povinnosti při ochraně údajů a předání mimo EU stojí na zárukách popsaných v zásadách ochrany osobních údajů.",
          "Pomůžeme vám vyřídit žádosti návštěvníků a splnit povinnosti v oblasti zabezpečení, ohlašování incidentů a posouzení vlivu. Porušení zabezpečení osobních údajů vám ohlásíme bez zbytečného odkladu poté, co se o něm dozvíme. Na žádost vám dáme informace potřebné k doložení těchto povinností a umožníme audit.",
          "Statistiky se mažou po 25 měsících, nebo hned poté, co web z účtu odeberete. Co si chcete nechat, si předtím uložte.",
          "Vy odpovídáte za to, že návštěvníky o měření informujete a že příkaz se souhlasem voláte, až když opravdu souhlasili.",
        ],
      },
      {
        h: "Čekací listina hlídání webů",
        body: ["Přidání na čekací listinu je zdarma a není to objednávka. Ceny, které tam uvádíme, jsou předběžné. Až se služba otevře, napíšeme vám konečné podmínky a rozhodnete se až potom."],
      },
      {
        h: "Příspěvky",
        body: ["Pokud se na webu zobrazuje tlačítko pro příspěvek, je příspěvek dobrovolný. Není to platba za službu a nezískáte za něj žádné funkce navíc. Platbu zpracovává Stripe a číslo vaší karty nikdy nevidíme."],
      },
      {
        h: "Odpovědnost",
        body: [
          "V rozsahu, který zákon dovoluje, neodpovídáme za škodu způsobenou spoléháním na report, výpadkem služby ani změnami, které kvůli němu na svém webu uděláte. Tím neomezujeme odpovědnost za újmu způsobenou úmyslně nebo z hrubé nedbalosti, za újmu na přirozených právech člověka ani práva, která máte jako spotřebitel.",
        ],
      },
      {
        h: "Změny, právo a spory",
        body: [
          "Podmínky můžeme měnit, aktuální verzi poznáte podle data nahoře. O podstatných změnách napíšeme majitelům účtů předem e-mailem, a kdo nesouhlasí, může účet zrušit.",
          "Platí české právo. Pokud jste spotřebitel, zůstává vám ochrana podle kogentních předpisů země, kde žijete. Spotřebitel se může s mimosoudním řešením sporu obrátit na Českou obchodní inspekci (coi.cz).",
        ],
      },
    ],
  },
};

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { locale } = await props.params;
  if (!isLocale(locale)) return {};
  return {
    title: getDict(locale).terms.title,
    description: content[locale].intro,
    alternates: { canonical: `/${locale}/terms`, languages: { en: "/en/terms", cs: "/cs/terms" } },
  };
}

export default async function TermsPage(props: Props) {
  const { locale } = await props.params;
  if (!isLocale(locale)) notFound();
  const dict = getDict(locale);
  return <LegalPage title={dict.terms.title} updatedLabel={dict.privacy.updated} updated={UPDATED} content={content[locale]} />;
}
