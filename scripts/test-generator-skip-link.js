#!/usr/bin/env node
/**
 * Credential-free generator skip-link contract test.
 * It renders a fixed guide through buildHTML() and checks the template keeps the
 * skip link and the programmatically focusable main target used by published articles.
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { buildHTML } = require('./generate-article');

const root = path.join(__dirname, '..');

// The existing article page is the source of truth for the skip-link markup.
const existingHtml = fs.readFileSync(path.join(root, 'articles', '4runner-5th-gen-overland-build-guide.html'), 'utf8');
const existingSkipLink = existingHtml.match(/<a class="skip-link"[^>]*>[^<]*<\/a>/);
assert.ok(existingSkipLink, 'existing article is missing its skip link');
const existingMain = existingHtml.match(/<main id="main-content"[^>]*>/);
assert.ok(existingMain, 'existing article is missing its main landmark');

const asins = ['B0SKIPLNK1', 'B0SKIPLNK2', 'B0SKIPLNK3', 'B0SKIPLNK4', 'B0SKIPLNK5'];
const products = asins.map((asin, index) => ({
  asin,
  name: `Stub Recovery Product ${index + 1}`,
  reviewBody: `A credential-free editorial summary for Stub Recovery Product ${index + 1}.`,
}));
const bodyHTML = `
<h2 id="top-picks">Our Top Picks</h2>
${products.map(product => `<div class="product-box" data-asin="${product.asin}" data-product="${product.name}"><div class="product-box-info"><h4>${product.name}</h4><p class="product-summary">${product.reviewBody}</p></div><a class="btn-amazon" data-asin="${product.asin}" href="https://www.amazon.com/dp/${product.asin}?tag=trailbuiltove-20" rel="sponsored nofollow noopener" target="_blank">Check current price on Amazon</a></div>`).join('\n')}
<h2 id="faq">FAQ</h2>
<h3>Does the template emit a skip link?</h3><p>Yes. The skip link is the first element inside the body.</p>`;

const html = buildHTML({
  slug: 'stub-skip-link',
  title: 'Best Stub Recovery Gear 2026 — Trail Built',
  description: 'A credential-free local skip-link contract test for the article generator template.',
  ogImage: 'https://images.unsplash.com/photo-1533591380348-14193f1de18f?w=1200&q=80',
  topic: 'stub recovery gear',
  bodyHTML,
  date: '2026-08-20',
  dateHuman: 'August 20, 2026',
  products,
});

// Exact markup copied from an existing article, placed directly after <body>.
assert.ok(
  html.includes(`<body>\n${existingSkipLink[0]}\n`),
  'generated article must open the body with the existing skip-link markup',
);
assert.strictEqual(html.match(/class="skip-link"/g).length, 1, 'generated article must contain exactly one skip link');
assert.ok(html.includes(existingMain[0]), `generated article main must match existing markup: ${existingMain[0]}`);
assert.ok(
  html.includes('<main id="main-content" tabindex="-1">'),
  'generated article main must have id="main-content" and tabindex="-1"',
);

console.log('Generator skip-link stub passed.');
