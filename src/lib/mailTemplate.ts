import { CREATOR } from "./site";

/**
 * The look of every e-mail this app sends. Same design as the enquiry e-mail of czech-this.com
 * (app/views/emails/inquiry.php in vcela/czech-this-2026): change both together.
 *
 * Enquiries and waitlist sign-ups are answered by replying, so the customer sees them quoted:
 * write those in the customer's language and never put anything internal in (dashboard links, notes).
 *
 * Mail clients: table layout and inline styles (Outlook ignores most CSS, quoting drops <head>).
 * The <style> block only adds mobile and dark mode.
 */
export interface MailList {
  title: string;
  items: { text: string; note?: string | null }[];
  tone?: "bad" | "good" | "plain";
}

export interface Mail {
  locale: "cs" | "en";
  subject: string;
  eyebrow: string;
  heading: string;
  /** Text typed by a person, shown as a quote. */
  message?: string;
  rows?: { label: string; value: string; href?: string }[];
  lists?: MailList[];
  note?: string;
  button?: { label: string; href: string };
  /** The words before the link in the footer. */
  via: string;
  siteUrl: string;
  at: Date;
}

export interface BuiltMail {
  subject: string;
  text: string;
  html: string;
}

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
const safeHref = (href?: string) => (href && /^(https?:\/\/|mailto:)/i.test(href) ? href : undefined);
const bare = (url: string) => url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
const SIGNATURE = "Ondřej „Andy“ Huk";

const formatDate = (at: Date, locale: Mail["locale"]) =>
  new Intl.DateTimeFormat(locale === "cs" ? "cs-CZ" : "en-GB", {
    timeZone: "Europe/Prague", day: "numeric", month: locale === "cs" ? "numeric" : "long", year: "numeric", hour: "2-digit", minute: "2-digit",
  }).format(at);

export function mailText(m: Mail): string {
  const out = [m.eyebrow.toUpperCase(), formatDate(m.at, m.locale), "", m.heading];
  for (const r of m.rows ?? []) out.push(`${r.label}: ${r.value}`);
  if (m.message) out.push("", m.message);
  for (const l of m.lists ?? []) out.push("", `${l.title}:`, ...l.items.map((i) => `- ${i.text}${i.note ? ` (${i.note})` : ""}`));
  if (m.note) out.push("", m.note);
  if (m.button) out.push("", `${m.button.label}: ${m.button.href}`);
  out.push("", "--", `${SIGNATURE}, ${CREATOR.studio}`, m.siteUrl);
  return out.join("\n") + "\n";
}

const FONT = "font-family:'Montserrat Alternates','Segoe UI',Helvetica,Arial,sans-serif;";
const LABEL = `${FONT}font-size:12px;line-height:18px;font-weight:bold;color:#646973;`;
const VALUE = `${FONT}font-size:16px;line-height:24px;color:#23262C;word-break:break-word;`;
const LINK = "color:#E98B27;font-weight:bold;text-decoration:underline;";
const TABLE = 'role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"';
const TONES = { bad: "#D64545", good: "#2E9E5B", plain: "#FFB800" };

const section = (inner: string, padding = "26px 40px 0") => `
  <tr><td class="cz-m-pad" style="padding:${padding};">${inner}</td></tr>`;

/** A coloured bar on the left of some content; a cell, because Outlook drops borders on blocks. */
const barred = (color: string, inner: string, style = "") => `
    <table ${TABLE}><tr>
      <td width="4" bgcolor="${color}" style="width:4px;background-color:${color};font-size:0;line-height:0;">&nbsp;</td>
      <td class="cz-m-ink" style="padding:2px 0 2px 20px;${VALUE}${style}">${inner}</td>
    </tr></table>`;

export function mailHtml(m: Mail): string {
  const rows = (m.rows ?? [])
    .map((r) => {
      const href = safeHref(r.href);
      const value = href ? `<a class="cz-m-link" href="${esc(href)}" style="${LINK}word-break:break-word;">${esc(r.value)}</a>` : esc(r.value);
      return `
      <tr><td class="cz-m-line" style="padding:12px 0;border-top:1px solid #DADEE5;">
        <div class="cz-m-muted" style="${LABEL}">${esc(r.label)}</div>
        <div class="cz-m-ink" style="${VALUE}">${value}</div>
      </td></tr>`;
    })
    .join("");

  const lists = (m.lists ?? [])
    .map((l) =>
      section(
        barred(
          TONES[l.tone ?? "plain"],
          `<strong style="font-size:18px;line-height:26px;">${esc(l.title)}</strong>` +
            l.items
              .map((i) => `<div style="padding-top:6px;">${esc(i.text)}${i.note ? `<br><span class="cz-m-muted" style="font-size:14px;line-height:20px;color:#595E67;">${esc(i.note)}</span>` : ""}</div>`)
              .join("")
        )
      )
    )
    .join("");

  const href = safeHref(m.button?.href);
  const button =
    m.button && href
      ? section(
          `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="#FFB800" style="background-color:#FFB800;border-radius:12px;"><a href="${esc(href)}" style="display:inline-block;padding:13px 24px;${FONT}font-size:15px;line-height:22px;font-weight:bold;color:#23262C;text-decoration:none;">${esc(m.button.label)}</a></td></tr></table>`
        )
      : "";

  return `<!DOCTYPE html>
<html lang="${m.locale}" xmlns="http://www.w3.org/1999/xhtml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="format-detection" content="telephone=no, date=no, address=no, email=no">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${esc(m.subject)}</title>
<!--[if mso]><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml><![endif]-->
<style>
:root { color-scheme: light dark; supported-color-schemes: light dark; }
@media (max-width: 480px) {
  .cz-m-pad { padding-left: 22px !important; padding-right: 22px !important; }
  .cz-m-outer { padding: 0 !important; }
  .cz-m-card { border-radius: 0 !important; }
  .cz-m-title { font-size: 26px !important; line-height: 32px !important; }
  .cz-m-date { display: none !important; }
}
@media (prefers-color-scheme: dark) {
  .cz-m-bg { background-color: #1B1E23 !important; }
  .cz-m-card { background-color: #262A31 !important; }
  .cz-m-ink { color: #EFF2F6 !important; }
  .cz-m-muted { color: #A4AAB4 !important; }
  .cz-m-line { border-color: #3A3F48 !important; }
}
[data-ogsc] .cz-m-ink { color: #EFF2F6 !important; }
[data-ogsc] .cz-m-muted { color: #A4AAB4 !important; }
[data-ogsb] .cz-m-bg { background-color: #1B1E23 !important; }
[data-ogsb] .cz-m-card { background-color: #262A31 !important; }
</style>
</head>
<body class="cz-m-bg" bgcolor="#E7EAEF" style="margin:0;padding:0;background-color:#E7EAEF;-webkit-text-size-adjust:100%;">
<table class="cz-m-bg" ${TABLE} bgcolor="#E7EAEF" style="background-color:#E7EAEF;">
<tr><td class="cz-m-outer" align="center" style="padding:32px 12px;">
<!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table class="cz-m-card" ${TABLE} bgcolor="#FFFFFF" style="max-width:600px;background-color:#FFFFFF;border-radius:20px;overflow:hidden;">
  <tr><td height="6" bgcolor="#FFB800" style="height:6px;background-color:#FFB800;font-size:0;line-height:0;mso-line-height-rule:exactly;">&nbsp;</td></tr>
${section(`
    <table ${TABLE}><tr>
      <td width="52" style="width:52px;"><a href="${CREATOR.url}" style="text-decoration:none;"><img src="${CREATOR.url}/assets/img/icon-192.png" width="52" height="52" alt="" style="display:block;border:0;border-radius:14px;"></a></td>
      <td style="padding-left:14px;"><a class="cz-m-ink" href="${CREATOR.url}" style="${FONT}font-size:18px;line-height:24px;font-weight:bold;color:#23262C;text-decoration:none;">CZECH&nbsp;TH<span style="color:#E98B27;">!</span>S</a></td>
      <td class="cz-m-muted cz-m-date" align="right" style="${FONT}font-size:13px;line-height:18px;color:#646973;white-space:nowrap;">${esc(formatDate(m.at, m.locale))}</td>
    </tr></table>`)}
${section(
    `
    <p class="cz-m-muted" style="margin:0 0 6px;${FONT}font-size:15px;line-height:22px;color:#595E67;">${esc(m.eyebrow)}</p>
    <h1 class="cz-m-ink cz-m-title" style="margin:0;${FONT}font-size:32px;line-height:38px;font-weight:bold;color:#23262C;word-break:break-word;">${esc(m.heading)}</h1>`,
    "34px 40px 0"
  )}${m.message ? section(barred(TONES.plain, esc(m.message).replace(/\r?\n/g, "<br>"), "font-size:17px;line-height:27px;")) : ""}${rows ? section(`<table ${TABLE}>${rows}
    </table>`, "28px 40px 0") : ""}${lists}${m.note ? section(`<p class="cz-m-muted" style="margin:0;${FONT}font-size:15px;line-height:23px;color:#595E67;">${esc(m.note)}</p>`) : ""}${button}
${section(
    `<table ${TABLE}><tr><td class="cz-m-line cz-m-muted" style="padding-top:20px;border-top:1px solid #DADEE5;${FONT}font-size:13px;line-height:20px;color:#595E67;">
      <strong class="cz-m-ink" style="color:#23262C;">${SIGNATURE}</strong><br>
      ${esc(m.via)} <a class="cz-m-link" href="${esc(m.siteUrl)}" style="${LINK}">${esc(bare(m.siteUrl))}</a>
    </td></tr></table>`,
    "30px 40px 34px"
  )}
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr>
</table>
</body>
</html>
`;
}

export const buildMail = (m: Mail): BuiltMail => ({ subject: m.subject, text: mailText(m), html: mailHtml(m) });
