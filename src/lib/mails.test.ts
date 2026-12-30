import { test } from "node:test";
import assert from "node:assert/strict";
import { mailHtml } from "./mailTemplate";
import { clientAnswerMail, leadMail, waitlistMail } from "./mails";

const evil = '<img src=x onerror="alert(1)">';

test("what a visitor types is escaped in every e-mail", () => {
  for (const m of [
    leadMail({ locale: "cs", name: evil, email: `${evil}@b.cz`, message: evil, report: { id: "abc", host: evil } }),
    waitlistMail({ locale: "en", email: `${evil}@b.cz`, plan: "one", note: evil }),
    clientAnswerMail({ clientName: evil, host: evil, kind: "wants", findings: [evil], message: evil, token: "t" }),
  ]) {
    assert.doesNotMatch(m.html, /<img src=x/);
    assert.match(m.html, /&lt;img src=x/);
    assert.ok(m.text.includes(evil), "plain text stays readable");
  }
});

test("e-mails quoted to customers are in their language and show nothing internal", () => {
  for (const locale of ["cs", "en"] as const) {
    for (const m of [
      leadMail({ locale, name: "Jana", email: "a@b.cz", message: "x\ny", report: { id: "abc", host: "firma.cz" } }),
      waitlistMail({ locale, email: "a@b.cz", plan: "studio", note: "" }),
    ]) {
      assert.match(m.html, new RegExp(`<html lang="${locale}"`));
      assert.match(m.text, locale === "cs" ? /Odesláno|POPTÁVKA|ZÁJEM/ : /ENQUIRY|WAITLIST/);
      assert.doesNotMatch(m.html + m.text, /dashboard/);
    }
  }
  assert.match(leadMail({ locale: "cs", name: "J", email: "a@b.cz", message: "x\ny", report: { id: "abc", host: "firma.cz" } }).html, /x<br>y[\s\S]*\/cs\/report\/abc/);
});

test("only web and mail addresses become links", () => {
  const html = mailHtml({
    locale: "cs", subject: "s", eyebrow: "e", heading: "h", via: "v", siteUrl: "https://a.cz", at: new Date(0),
    rows: [{ label: "l", value: "v", href: "javascript:alert(1)" }], button: { label: "b", href: "javascript:alert(1)" },
  });
  assert.doesNotMatch(html, /javascript:/);
});
