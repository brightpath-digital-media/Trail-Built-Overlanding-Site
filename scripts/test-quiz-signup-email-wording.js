#!/usr/bin/env node
/**
 * Offline guard for the Trail Built quiz signup success message.
 *
 * The signup list is single opt-in (netlify/functions/subscribe.js adds the email
 * to Klaviyo; one welcome email follows), so no confirmation email is sent.
 * quiz.html must not promise a confirmation email, and must point to the welcome email.
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const quizHtml = fs.readFileSync(path.join(root, 'quiz.html'), 'utf8');
assert.ok(quizHtml.length > 0, 'quiz.html must not be empty');

const FORBIDDEN = /confirmation\s+e-?mail/i;
const hits = quizHtml.split('\n')
  .map((text, index) => ({ line: index + 1, text }))
  .filter(({ text }) => FORBIDDEN.test(text));

assert.strictEqual(
  hits.length,
  0,
  `quiz.html still contains a confirmation-email promise on line(s): ${hits.map(hit => `${hit.line}: ${hit.text.trim()}`).join(' | ')}`,
);

assert.ok(
  quizHtml.includes('Check your inbox for a welcome email.'),
  'quiz.html must tell new signups to check their inbox for a welcome email',
);

console.log('Quiz signup email wording test passed: quiz.html promises a welcome email, not a confirmation email.');
