#!/usr/bin/env node
/**
 * Maker-sourced product records for hand-written guides (owner decision 2027-01-02). No network.
 *
 * A guide marks such a product box with data-record="<id>" (the id is in data/product-records.json).
 * Link order: an ASIN confirmed within content-policy asinMaxAgeDays; else an Amazon search link, only while
 * amazonSearchLinks is on; else the maker's own page. With makerSourcedRecords off, no guide may use a record.
 *
 * Usage: node scripts/product-records.mjs [--apply] [root]
 *   --apply rewrites each record box's button to today's link choice before checking (used by the build,
 *   so a confirmed ASIN that ages out falls back instead of failing).
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const TAG = "trailbuiltove-20";
const ASIN = /^[A-Z0-9]{10}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const AMAZON_HOST = /(^|\.)(amazon\.[a-z.]+|amzn\.to|media-amazon\.com|ssl-images-amazon\.com)$/i;
const BUTTON = /<a class="btn btn-primary product-record-link"[^>]*>[^<]*<\/a>/g;

const escapeHtml = (value) => String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const displayName = (record) => `${record.brand} ${record.model}`;

export function chooseProductLink(record, policy, now = new Date()) {
  if (record.linkOverride !== "maker") {
    const { asin, confirmedOn } = record.amazon ?? {};
    if (asin && ASIN.test(asin) && DATE.test(confirmedOn ?? "")) {
      const age = (Date.parse(`${now.toISOString().slice(0, 10)}T00:00:00Z`) - Date.parse(`${confirmedOn}T00:00:00Z`)) / 86_400_000;
      if (age >= 0 && age <= policy.asinMaxAgeDays) {
        return { kind: "asin", href: `https://www.amazon.com/dp/${asin}?tag=${TAG}`, label: "View on Amazon", sponsored: true };
      }
    }
    if (policy.amazonSearchLinks === true) {
      const query = displayName(record);
      return { kind: "search", href: `https://www.amazon.com/s?k=${encodeURIComponent(query)}&tag=${TAG}`, label: `Search Amazon for ${query}`, sponsored: true };
    }
  }
  return { kind: "maker", href: record.makerUrl, label: `See it at ${record.brand}`, sponsored: false };
}

export function renderButton(record, policy, now) {
  const link = chooseProductLink(record, policy, now);
  const rel = link.sponsored ? "sponsored nofollow noopener" : "noopener";
  return `<a class="btn btn-primary product-record-link" data-link-kind="${link.kind}" href="${escapeHtml(link.href)}" rel="${rel}" target="_blank">${escapeHtml(link.label)}</a>`;
}

export function renderProductBox(record, policy, now) {
  const name = escapeHtml(displayName(record));
  const facts = record.facts.map((fact) => `<li><strong>${escapeHtml(fact.key)}:</strong> ${escapeHtml(fact.value)}</li>`).join("\n");
  const sources = [...new Set(record.facts.map((fact) => fact.sourceUrl))]
    .map((url) => `<a href="${escapeHtml(url)}" rel="noopener" target="_blank">${escapeHtml(record.brand)}'s page</a>`).join(", ");
  return `<div class="product-box" data-record="${escapeHtml(record.id)}" data-product="${name}" data-image-free="maker-sourced record without a licensed photo">
<div class="product-box-header">
<div class="product-box-info">
<h4>${name}</h4>
</div>
</div>
<div class="product-box-pros">
<h5>What the maker publishes</h5>
<ul>
${facts}
</ul>
</div>
<p>Source: ${sources}, read ${escapeHtml(record.lastCheckedOn)}.</p>
<p>${renderButton(record, policy, now)}</p>
</div>`;
}

function httpsHost(url) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" ? parsed.hostname.toLowerCase() : null;
  } catch {
    return null;
  }
}

const siteOf = (host) => host.split(".").slice(-2).join(".");

export function findRecordProblems(records, now = new Date()) {
  const problems = [];
  const today = now.toISOString().slice(0, 10);
  const badDate = (value) => !DATE.test(value ?? "") || value > today;
  const seen = { id: new Set(), name: new Set(), asin: new Set() };
  for (const record of records) {
    const fail = (message) => problems.push(`record ${record.id}: ${message}`);
    for (const [kind, value] of [["id", record.id], ["name", `${record.brand} ${record.model}`.toLowerCase()], ["asin", record.amazon?.asin]]) {
      if (value && seen[kind].has(value)) fail(`duplicate ${kind}`);
      seen[kind].add(value);
    }
    if (!record.id || !record.brand?.trim() || !record.model?.trim()) fail("needs id, brand and model");
    const makerHost = httpsHost(record.makerUrl);
    if (!makerHost || AMAZON_HOST.test(makerHost)) fail("makerUrl must be an https page on the maker's own site");
    if (!record.facts?.length) fail("has no facts");
    for (const fact of record.facts ?? []) {
      const host = httpsHost(fact.sourceUrl);
      if (!fact.key?.trim() || !fact.value?.trim()) fail("has an empty fact");
      if (!host || !makerHost || siteOf(host) !== siteOf(makerHost)) fail(`fact "${fact.key}" must cite the maker's own site`);
      if (badDate(fact.checkedOn)) fail(`fact "${fact.key}" needs a past checkedOn date`);
      if (/[$£€]\s?\d/.test(fact.value ?? "")) fail(`fact "${fact.key}" states a price`);
    }
    if (badDate(record.lastCheckedOn)) fail("lastCheckedOn needs a past date");
    // Only text-first records are supported on this site so far.
    if (record.image?.policy !== "none") fail('image policy must be "none"');
    const asin = record.amazon?.asin;
    if (asin && (!ASIN.test(asin) || badDate(record.amazon.confirmedOn) || !record.amazon.confirmedHow?.trim())) {
      fail("a confirmed ASIN needs 10 characters, confirmedOn and confirmedHow");
    }
  }
  return problems;
}

/** [start, end] of every record-backed product box. */
function recordBoxes(html) {
  return [...html.matchAll(/<div class="product-box" data-record="([^"]*)"/g)].map((match) => {
    const rest = html.slice(match.index + 1);
    const next = rest.search(/<div class="product-box"|<h2 id="faq"|<\/article>/);
    return { id: match[1], start: match.index, end: next < 0 ? html.length : match.index + 1 + next };
  });
}

export function applyLinkChoice(html, records, policy, now) {
  const byId = new Map(records.map((record) => [record.id, record]));
  let out = html;
  for (const box of recordBoxes(html).reverse()) {
    const record = byId.get(box.id);
    if (!record) continue;
    const block = out.slice(box.start, box.end).replace(BUTTON, () => renderButton(record, policy, now));
    out = out.slice(0, box.start) + block + out.slice(box.end);
  }
  return out;
}

export function findPageProblems(page, html, records, policy, now) {
  const problems = [];
  const fail = (message) => problems.push(`${page}: ${message}`);
  const boxes = recordBoxes(html);
  const rows = [...html.matchAll(/<tr data-record="([^"]*)"/g)].map((match) => match[1]);
  if (!boxes.length && !rows.length && !/data-record=/.test(html)) return problems;
  if (policy.makerSourcedRecords !== true) {
    fail("uses maker-sourced records while content-policy makerSourcedRecords is off");
    return problems;
  }
  const byId = new Map(records.map((record) => [record.id, record]));
  const ids = boxes.map((box) => box.id);
  for (const id of new Set(ids.filter((id, i) => ids.indexOf(id) !== i))) fail(`record ${id} appears in two product boxes`);
  for (const id of new Set(rows.filter((id, i) => rows.indexOf(id) !== i))) fail(`record ${id} appears twice in the comparison table`);
  if (rows.length) {
    for (const id of rows) if (!ids.includes(id)) fail(`comparison row ${id} has no product box`);
    for (const id of ids) if (!rows.includes(id)) fail(`product box ${id} has no comparison row`);
  }
  for (const box of boxes) {
    const record = byId.get(box.id);
    if (!record) {
      fail(`product box points to a missing record ${box.id}`);
      continue;
    }
    const block = html.slice(box.start, box.end);
    if (!block.includes(`<h4>${escapeHtml(displayName(record))}</h4>`)) fail(`box ${box.id} heading differs from the record's brand and model`);
    if (/<img\b/i.test(block)) fail(`box ${box.id} shows an image its record does not license`);
    if (!/data-image-free="[^"]+"/.test(block)) fail(`box ${box.id} must say why it has no image`);
    const buttons = block.match(BUTTON) ?? [];
    if (buttons.length !== 1 || buttons[0] !== renderButton(record, policy, now)) fail(`box ${box.id} button differs from the current link choice`);
    const choice = chooseProductLink(record, policy, now);
    const amazonLinks = [...block.matchAll(/href="(https:\/\/(?:www\.)?amazon\.com[^"]*)"/g)].map((m) => m[1].replace(/&amp;/g, "&"));
    if (amazonLinks.some((href) => href !== choice.href)) fail(`box ${box.id} has an Amazon link outside the link choice`);
  }
  return problems;
}

export function loadSite(root) {
  const policy = JSON.parse(readFileSync(join(root, "content-policy.json"), "utf8"));
  const file = join(root, "data", "product-records.json");
  const records = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")).products : [];
  return { policy, records };
}

function main() {
  const args = process.argv.slice(2);
  const apply = args.includes("--apply");
  const root = resolve(args.find((arg) => !arg.startsWith("--")) ?? join(dirname(fileURLToPath(import.meta.url)), ".."));
  const { policy, records } = loadSite(root);
  const now = new Date();
  const problems = findRecordProblems(records, now);
  let pages = 0;
  for (const name of readdirSync(join(root, "articles")).filter((n) => n.endsWith(".html"))) {
    const path = join(root, "articles", name);
    let html = readFileSync(path, "utf8");
    if (!html.includes("data-record=")) continue;
    pages += 1;
    if (apply && policy.makerSourcedRecords === true) {
      const next = applyLinkChoice(html, records, policy, now);
      if (next !== html) writeFileSync(path, (html = next));
    }
    problems.push(...findPageProblems(`articles/${name}`, html, records, policy, now));
  }
  if (problems.length) {
    console.error(`product-records: ${problems.length} problem(s)`);
    problems.forEach((problem) => console.error(`  - ${problem}`));
    process.exit(1);
  }
  console.log(`product-records passed: ${records.length} record(s), ${pages} guide(s) using them; search links ${policy.amazonSearchLinks ? "on" : "off"}.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
