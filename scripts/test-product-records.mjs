#!/usr/bin/env node
/** Run: node scripts/test-product-records.mjs */
import assert from "node:assert/strict";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { applyLinkChoice, chooseProductLink, findPageProblems, findRecordProblems, loadSite, renderProductBox } from "./product-records.mjs";

const now = new Date("2027-01-02T12:00:00Z");
const committed = loadSite(join(dirname(fileURLToPath(import.meta.url)), "..")).policy;
assert.equal(committed.amazonSearchLinks, false, "search links ship off");
assert.equal(committed.asinMaxAgeDays, 90);

const policy = { makerSourcedRecords: true, amazonSearchLinks: false, asinMaxAgeDays: 90 };
const record = (over = {}) => ({
  id: "acme-board", brand: "Acme", model: "Board", makerUrl: "https://www.example.com/board",
  facts: [{ key: "Length", value: "45 in", sourceUrl: "https://www.example.com/board", checkedOn: "2027-01-02" }],
  image: { policy: "none" }, amazon: { asin: null, confirmedOn: null, confirmedHow: null }, lastCheckedOn: "2027-01-02", ...over,
});
const confirmed = (confirmedOn) => record({ amazon: { asin: "B000000001", confirmedOn, confirmedHow: "test" } });

assert.equal(chooseProductLink(record(), policy, now).href, "https://www.example.com/board");
assert.equal(chooseProductLink(record(), policy, now).sponsored, false);
assert.equal(chooseProductLink(confirmed("2026-10-04"), policy, now).kind, "asin", "90 days old qualifies");
assert.equal(chooseProductLink(confirmed("2026-10-03"), policy, now).kind, "maker", "91 days old does not");
const on = { ...policy, amazonSearchLinks: true };
assert.equal(chooseProductLink(record(), on, now).href, "https://www.amazon.com/s?k=Acme%20Board&tag=trailbuiltove-20");

assert.deepEqual(findRecordProblems([record()], now), []);
const rejects = (records, pattern) => assert.match(findRecordProblems(records, now).join("\n"), pattern);
rejects([record(), record()], /duplicate id/);
rejects([record(), record({ id: "other" })], /duplicate name/);
rejects([record({ facts: [] })], /no facts/);
rejects([record({ makerUrl: "https://www.amazon.com/dp/B000000001" })], /maker's own site/);
rejects([record({ image: { policy: "own" } })], /image policy/);
rejects([record({ amazon: { asin: "B000000001", confirmedOn: null } })], /confirmedOn/);

const box = renderProductBox(record(), policy, now);
const row = '<tr data-record="acme-board"><td>Acme Board</td></tr>';
const check = (html, records = [record()], p = policy) => findPageProblems("a.html", html, records, p, now).join("\n");
assert.equal(check(`<table>${row}</table>${box}`), "");
assert.match(check(box + box), /two product boxes/);
assert.match(check(`<table>${row}${row}</table>${box}`), /twice in the comparison table/);
assert.match(check(`<table><tr data-record="ghost"></tr></table>${box}`), /has no product box/);
assert.match(check(box, []), /missing record/);
assert.match(check(box.replace("</h4>", '</h4><img src="x.jpg">')), /does not license/);
assert.match(check(box.replace("https://www.example.com/board\" rel", "https://www.amazon.com/dp/B000000009?tag=trailbuiltove-20\" rel")), /link choice/);
assert.match(check(box, [record()], { ...policy, makerSourcedRecords: false }), /makerSourcedRecords is off/);
assert.equal(check('<div class="product-box" data-asin="B000000001"></div>', [], { ...policy, makerSourcedRecords: false }), "", "ordinary guides are not affected");

// A confirmed ASIN that ages out falls back to the maker on the next build.
const fresh = renderProductBox(confirmed("2026-10-04"), policy, now);
const later = new Date("2027-03-01T00:00:00Z");
const rewritten = applyLinkChoice(fresh, [confirmed("2026-10-04")], policy, later);
assert.match(rewritten, /data-link-kind="maker"/);
assert.equal(findPageProblems("a.html", rewritten, [confirmed("2026-10-04")], policy, later).join(""), "");

console.log("test-product-records passed");
