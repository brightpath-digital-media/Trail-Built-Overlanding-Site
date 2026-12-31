#!/usr/bin/env node
/**
 * Offline link check for docs/email-templates.md.
 * Fails when an articles/<slug> or categories/<slug> link has no matching file
 * in the repository. No dependencies, no network.
 */

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DOC = path.join(ROOT, 'docs', 'email-templates.md');

// Match absolute site URLs and root-relative paths for articles/ and categories/.
const LINK_PATTERN = /(?:https?:\/\/trailbuiltoverland\.com)?\/((?:articles|categories)\/[A-Za-z0-9._\/-]+)/g;

function extractSectionLinks(text) {
  const links = [];
  const seen = new Set();
  for (const match of text.matchAll(LINK_PATTERN)) {
    const target = match[1].replace(/[.,;:!?)]+$/, '');
    if (!seen.has(target)) {
      seen.add(target);
      links.push(target);
    }
  }
  return links;
}

function targetExists(root, link) {
  const clean = link.split(/[?#]/, 1)[0].replace(/\/+$/, '');
  const base = path.join(root, clean);
  const candidates = /\.html$/i.test(clean) ? [base] : [`${base}.html`, base];
  return candidates.some(candidate => {
    try {
      return fs.statSync(candidate).isFile();
    } catch {
      return false;
    }
  });
}

function findBrokenLinks(docPath, root) {
  const text = fs.readFileSync(docPath, 'utf8');
  return extractSectionLinks(text).filter(link => !targetExists(root, link));
}

function selfTest() {
  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'trail-built-email-links-'));
  try {
    fs.mkdirSync(path.join(fixture, 'articles'));
    fs.mkdirSync(path.join(fixture, 'categories'));
    fs.writeFileSync(path.join(fixture, 'articles', 'real-article.html'), '<html></html>');
    fs.writeFileSync(path.join(fixture, 'categories', 'real-category.html'), '<html></html>');
    const doc = path.join(fixture, 'doc.md');
    fs.writeFileSync(doc, [
      '[ok](https://trailbuiltoverland.com/articles/real-article)',
      '[ok](https://trailbuiltoverland.com/categories/real-category)',
      '[broken](https://trailbuiltoverland.com/articles/missing-article)',
      '[broken](https://trailbuiltoverland.com/categories/missing-category)',
    ].join('\n'));
    assert.deepStrictEqual(findBrokenLinks(doc, fixture), [
      'articles/missing-article',
      'categories/missing-category',
    ]);
  } finally {
    fs.rmSync(fixture, { recursive: true, force: true });
  }
}

selfTest();

const broken = findBrokenLinks(DOC, ROOT);
if (broken.length > 0) {
  console.error('Broken articles/categories links in docs/email-templates.md:');
  for (const link of broken) console.error(`  - ${link}`);
  process.exit(1);
}
const total = extractSectionLinks(fs.readFileSync(DOC, 'utf8')).length;
console.log(`Email doc link check passed (${total} articles/categories links resolve).`);
