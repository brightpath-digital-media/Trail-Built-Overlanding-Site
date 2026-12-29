#!/usr/bin/env node
/**
 * Offline guard for the Trail Built quiz template (quiz.html).
 *
 * 1. Result-card lighting images: every RESULTS product tagged "Best Lighting" must use a
 *    photo that actually shows lighting and is already referenced elsewhere in the repo
 *    (the guide page), never the smartphone-GPS dashboard photo.
 * 2. Quiz option markup: options render inside <button> elements, so they must use only
 *    phrasing content (no <div> nested in a <button>). The label/desc spans stay block-level
 *    via CSS so the look is unchanged.
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const quizHtml = fs.readFileSync(path.join(root, 'quiz.html'), 'utf8');
assert.ok(quizHtml.length > 0, 'quiz.html must not be empty');

// ── 1. Lighting result-card images ────────────────────────────────────────────
const LIGHTING_GUIDE = 'articles/best-off-road-light-bars.html';
const guideHtml = fs.readFileSync(path.join(root, LIGHTING_GUIDE), 'utf8');

// Collect every image URL referenced by pages other than quiz.html.
const otherImageUrls = new Set();
function collectHtml(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) { collectHtml(full); continue; }
    if (!entry.name.endsWith('.html') || full === path.join(root, 'quiz.html')) continue;
    const html = fs.readFileSync(full, 'utf8').replace(/&amp;/g, '&');
    for (const m of html.matchAll(/https?:\/\/[^\s"'<>)]+\.(?:jpe?g|png|webp)(?:\?[^\s"'<>)]*)?/gi)) {
      otherImageUrls.add(m[0]);
    }
  }
}
collectHtml(root);

// Extract the RESULTS object literal.
const resultsStart = quizHtml.indexOf('const RESULTS = {');
assert.ok(resultsStart > -1, 'quiz.html must define const RESULTS');
const resultsEnd = quizHtml.indexOf('\n};', resultsStart);
assert.ok(resultsEnd > resultsStart, 'RESULTS object literal must close');
const resultsBlock = quizHtml.slice(resultsStart, resultsEnd);

const lightingCards = resultsBlock.split('\n').filter(line => line.includes('"Best Lighting"'));
assert.ok(lightingCards.length >= 4, `expected a lighting card per rig result, found ${lightingCards.length}`);

const GPS_PHOTO = '30954662';
const GPS_SLUG = 'smartphone-gps-navigation';
for (const line of lightingCards) {
  const imgMatch = line.match(/img:\s*"([^"]+)"/);
  assert.ok(imgMatch, `lighting card must have an img URL: ${line.trim()}`);
  const img = imgMatch[1];
  assert.ok(!img.includes(GPS_PHOTO) && !img.includes(GPS_SLUG),
    `lighting card still uses the phone GPS photo: ${img}`);
  assert.ok(otherImageUrls.has(img),
    `lighting card image must already be referenced elsewhere in the repo: ${img}`);
  assert.ok(guideHtml.replace(/&amp;/g, '&').includes(img),
    `lighting card image must come from the lighting guide page (${LIGHTING_GUIDE}): ${img}`);
}
assert.ok(!quizHtml.includes(GPS_PHOTO), 'quiz.html must not reference the phone GPS photo id');

// ── 2. No div inside button; option text stays block-level ────────────────────
const buttonBlocks = [...quizHtml.matchAll(/<button\b[\s\S]*?<\/button>/gi)].map(m => m[0]);
assert.ok(buttonBlocks.length > 0, 'quiz.html must contain button elements');
for (const block of buttonBlocks) {
  assert.ok(!/<div\b/i.test(block),
    `a <div> is nested inside a <button>: ${block.replace(/\s+/g, ' ').slice(0, 160)}`);
}
assert.ok(/<span class="qz-option-label">\$\{opt\.label\}<\/span>/.test(quizHtml),
  'option label must be rendered as a span, not a div');
assert.ok(/<span class="qz-option-desc">\$\{opt\.desc\}<\/span>/.test(quizHtml),
  'option description must be rendered as a span, not a div');
for (const cls of ['qz-option-label', 'qz-option-desc']) {
  const rule = quizHtml.match(new RegExp(`\\.${cls}\\s*\\{[^}]*\\}`));
  assert.ok(rule, `quiz.html must define .${cls} CSS`);
  assert.ok(/display:\s*block/.test(rule[0]), `.${cls} must set display: block to keep the same look`);
}

console.log(`Quiz card markup test passed: ${lightingCards.length} lighting cards use a repo lighting image; no div inside button.`);
