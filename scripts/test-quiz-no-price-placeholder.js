#!/usr/bin/env node
/**
 * Offline guard for the Trail Built quiz template.
 *
 * quiz.html must not carry the leftover "Check current price" placeholder: not as an
 * option icon or label, and not as a result-product card badge. The phrase is checked
 * verbatim and the failing line(s) are reported.
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const quizHtml = fs.readFileSync(path.join(root, 'quiz.html'), 'utf8');
assert.ok(quizHtml.length > 0, 'quiz.html must not be empty');

const PLACEHOLDER = 'Check current price';
const hits = quizHtml.split('\n')
  .map((text, index) => ({ line: index + 1, text }))
  .filter(({ text }) => text.includes(PLACEHOLDER));

assert.strictEqual(
  hits.length,
  0,
  `quiz.html still contains "${PLACEHOLDER}" on line(s): ${hits.map(hit => `${hit.line}: ${hit.text.trim()}`).join(' | ')}`,
);

console.log(`Quiz placeholder test passed: quiz.html contains no "${PLACEHOLDER}".`);

// Saved results call showResult() on load, so the guide title map must be declared first.
const scriptStart = quizHtml.indexOf('const QUESTIONS');
assert.ok(quizHtml.indexOf('const GUIDE_TITLES') > -1 && quizHtml.indexOf('const GUIDE_TITLES') < scriptStart, 'GUIDE_TITLES must be declared before the quiz script runs');
console.log('Quiz guide title order test passed.');
