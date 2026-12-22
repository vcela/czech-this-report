/** Run with: npm run test:address */
import assert from "node:assert/strict";
import test from "node:test";
import { defaultBrand, inSite, parseSiteAddress, siteBase, siteDomain, sitePagePattern } from "./siteAddress";
import { classify } from "./traffic";

const JOB = "example.cz/job";

test("a folder is its own site, a bare domain stays what it was", () => {
  assert.deepEqual(parseSiteAddress("https://www.example.cz/"), { url: "https://www.example.cz", host: "example.cz" });
  assert.deepEqual(parseSiteAddress("https://example.cz/index.php?a=1#x"), { url: "https://example.cz", host: "example.cz" });
  assert.deepEqual(parseSiteAddress("https://example.cz/job/"), { url: "https://example.cz/job/", host: JOB });
  // same site however it is typed
  for (const u of ["https://example.cz/job", "https://www.example.cz/job/index.html", "https://example.cz/job/?x=1"])
    assert.equal(parseSiteAddress(u).host, JOB);
  assert.equal(siteDomain(JOB), "example.cz");
  assert.equal(siteBase(JOB), "/job");
  assert.equal(siteBase("example.cz"), "");
  assert.equal(defaultBrand("example.cz"), "example");
  assert.equal(defaultBrand(JOB), "");
});

test("inSite keeps the folder apart from the rest of the domain", () => {
  assert.ok(inSite("https://www.example.cz/job", JOB));
  assert.ok(inSite("https://example.cz/job/a?b", JOB));
  assert.ok(!inSite("https://example.cz/", JOB));
  assert.ok(!inSite("https://example.cz/jobs", JOB));
  assert.ok(!inSite("https://evil.cz/job/", JOB));
  assert.ok(inSite("https://shop.example.cz/x", "example.cz"));
  assert.ok(!inSite("https://notexample.cz/", "example.cz"));
  assert.ok(!inSite("garbage", JOB));
});

test("Search Console pattern", () => {
  assert.equal(sitePagePattern("example.cz"), null);
  const re = new RegExp(sitePagePattern(JOB)!);
  assert.ok(re.test("https://www.example.cz/job/a") && re.test("https://example.cz/job"));
  assert.ok(!re.test("https://example.cz/jobs") && !re.test("https://examplexcz/job"));
});

test("coming from the rest of the domain is a visit, moving inside the folder is not", () => {
  const from = (r: string) => classify("https://example.cz/job/b", r, JOB);
  assert.equal(from("https://example.cz/job/").kind, "internal");
  assert.equal(from("https://example.cz/").kind, "referral");
  assert.equal(from("https://example.cz/").label, "example.cz");
});
