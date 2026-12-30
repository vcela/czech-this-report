import assert from "node:assert/strict";
import { test } from "node:test";
import { affects, compareVersions, isSevere, maskName, parseVulns, phpSupported, readWordPress } from "./wordpress";

test("WordPress is recognised from its own files only", () => {
  const wp = readWordPress(
    `<meta name="generator" content="WordPress 6.4.1" /><link href='https://example.com/blog/wp-content/themes/astra/style.css?ver=1'>
     <script src="/blog/wp-content/plugins/contact-form-7/a.js"></script><script>{"u":"https:\\/\\/example.com\\/blog\\/wp-content\\/plugins\\/elementor\\/x"}</script>
     <img src="https://other.org/wp-content/plugins/foreign/x.png">`,
    "https://www.example.com/blog/"
  )!;
  assert.deepEqual(wp, { base: "https://www.example.com/blog", core: "6.4.1", plugins: ["contact-form-7", "elementor"], themes: ["astra"] });
  assert.equal(readWordPress(`<p>We love WordPress</p><img src="https://other.org/wp-content/uploads/x.png">`, "https://example.com/"), null);
  assert.equal(readWordPress(`<meta name="generator" content="Joomla! 5">`, "https://example.com/"), null);
  assert.equal(readWordPress(`<script src="/wp-includes/js/a.js"></script>`, "https://example.com/x/y")!.base, "https://example.com");
});

test("versions compare like in PHP", () => {
  assert.ok(compareVersions("5.10", "5.9") > 0);
  assert.equal(compareVersions("6.4", "6.4.0"), 0);
  assert.ok(compareVersions("5.0-beta1", "5.0") < 0);
});

const raw = (operator: object, impact: object = []) => ({ operator, source: [{ id: "EUVD-1", name: "x" }, { id: "CVE-2024-1", name: "x" }], impact });

test("a flaw counts only for the versions it is in", () => {
  const [lt, range, open, broken] = parseVulns([
    raw({ max_version: "5.3.2", max_operator: "lt", unfixed: "0" }),
    raw({ min_version: "7.0.0", min_operator: "ge", max_version: "7.0.11", max_operator: "lt", unfixed: "0" }),
    raw({ min_version: null, max_version: null, unfixed: "1" }),
    raw({}),
  ]);
  assert.equal(lt.id, "CVE-2024-1");
  assert.deepEqual(["5.3.1", "5.3.2"].map((v) => affects(lt, v)), [true, false]);
  assert.deepEqual(["6.9", "7.0.0", "7.0.11"].map((v) => affects(range, v)), [false, true, false]);
  assert.equal(affects(open, "9.9"), true);
  assert.equal(affects(open, null), true);
  assert.equal(affects(lt, null), false);
  assert.equal(affects(broken, "1.0"), false);
  assert.deepEqual(parseVulns(null), []);
});

test("severity and kind come from the database, not from guesses", () => {
  const [sql, xss] = parseVulns([
    raw({}, { cvss3: { score: "8.6", pr: "none", ui: "none" }, cwe: [{ name: "Improper Neutralization of Special Elements used in an SQL Command ('SQL Injection')" }], epss: "0.005" }),
    raw({}, { cvss3: { score: "7.1", pr: "none", ui: "required" }, cwe: [{ name: "('Cross-site Scripting')" }], epss: "0.001", ssvc: { kev: false } }),
  ]);
  assert.equal(sql.kind, "sql");
  assert.equal(sql.epss, 0.005);
  assert.equal(isSevere(sql), true);
  assert.equal(xss.kind, "xss");
  assert.equal(isSevere(xss), false);
});

test("PHP support ends on the published day", () => {
  assert.equal(phpSupported("7.4.33"), false);
  assert.equal(phpSupported("8.2.1", new Date("2026-12-30")), true);
  assert.equal(phpSupported("8.2.1", new Date("2027-01-02")), false);
  assert.equal(phpSupported("9.1"), null);
  assert.equal(maskName("ondrej"), "o•••••");
});
