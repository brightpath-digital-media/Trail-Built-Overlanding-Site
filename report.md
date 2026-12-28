# Report: quiz.html "Check current price" placeholder cleanup

Date: 2026-12-28
Branch: ds/bp-tb-quiz-placeholder-1330-20261228-1327

## What changed (file by file)

### `quiz.html`
- **Result-product card template** (`showResult()` → `document.getElementById("result-products").innerHTML`):
  deleted the whole line `<div class="card-meta"><span class="badge">Check current price</span></div>`
  from inside `<div class="card-body">`. Nothing replaced it. The card now renders the image,
  the existing `<h3>`, and the "Read review →" CTA only.
- **Quiz option template** (`renderQuestion()`, `qzQuestionArea.innerHTML`):
  - Non-image icon fallback changed from `` `<span class="qz-option-icon">Check current price</span>` ``
    to `` `<span class="qz-option-icon">${opt.icon}</span>` ``. The image branch
    (`opt.icon.startsWith('http')` → `<img class="qz-option-icon-img" ...>`) is unchanged.
  - The sibling label span on the next line, previously `<span>Check current price</span>`,
    is now `<span>${opt.label}</span>`.
  - **Note on this deviation:** the task described the fallback as `<span>Check current price</span>`
    and asked for `<span>${opt.icon}</span>`. In the actual file there were two placeholders in the
    option template: the icon fallback already carried `class="qz-option-icon"`
    (`<span class="qz-option-icon">Check current price</span>`), and the next line was the bare
    `<span>Check current price</span>` that is the option's label slot. Applying `<span>${opt.icon}</span>`
    literally to the label slot would have (a) left "Check current price" in the icon fallback so the
    required new test would still fail, and (b) rendered the icon twice (and printed raw image URLs as
    visible text for icon questions). I restored the icon slot to `${opt.icon}` (keeping its existing
    `qz-option-icon` styling class) and the label slot to `${opt.label}`. Both were the original template
    values before commit `dc8aea4` ("Complete research copy compliance audit") overwrote them with the
    placeholder.

### `scripts/test-quiz-no-price-placeholder.js` (new)
- Offline Node test in the same style as the other `scripts/test-*.js`: reads `quiz.html` relative to
  `__dirname`, asserts it is non-empty, filters its lines for the verbatim phrase `Check current price`,
  and asserts zero matches. On failure it lists the offending line numbers and trimmed line text via
  `assert.strictEqual`; on success it prints a one-line pass message. No dependencies, no network.

### `report.md` (new)
- This report.

No other files were modified. No workflow, CI, secrets, or product data were touched.

## What was verified and how
1. `grep -i price quiz.html` → no matches (previously lines 671, 672, 736).
2. `node scripts/test-quiz-no-price-placeholder.js` → passes ("Quiz placeholder test passed: quiz.html
   contains no \"Check current price\".").
   - Also confirmed the assertion logic fails on a sample string containing the phrase (it reports the
     offending line).
3. `git diff -- quiz.html` reviewed: exactly the two hunks above; the image branch is byte-identical.
4. Syntax check of the inline quiz script: extracted inline `<script>` blocks from `quiz.html` to
   `/tmp/quiz-inline-*.js` and ran `node --check`; the gtag block and the main quiz script (the two JS
   blocks) parse OK. (The other two inline blocks are JSON-LD, not JS.)
5. Ran all offline `scripts/test-*.js` (17 of the 18 `test-*.js` files; the 18th is the network liveness test skipped below):
   - test-add-article.js — PASS (26 passed, 0 failed)
   - test-amazon-eligibility-probe.js — PASS
   - test-anchor-logic.js — PASS (9 passed, 0 failed)
   - test-asin-precheck.js — PASS
   - test-generated-commerce-schema.js — PASS
   - test-generated-product-boxes.js — PASS
   - test-generator-skip-link.js — PASS
   - test-hero-library.js — PASS
   - test-no-price-claims.js — PASS (2500 table cases)
   - test-no-price-mode.js — PASS
   - test-outage-tiers.js — PASS
   - test-overwrite-guard.js — PASS
   - test-page-recheck.js — PASS
   - test-quiz-no-price-placeholder.js — PASS (new)
   - test-rotate-featured.js — PASS
   - test-verified-pool-persistence.js — PASS
   - test-verified-pool.js — PASS
   - `git status --porcelain` after the test run shows only `M quiz.html`, `?? scripts/test-quiz-no-price-placeholder.js` and `?? report.md`; the tests clean up their own temporary outputs.
6. `.mjs` tests (`scripts/test-*.mjs`) were not run: the task asked for `scripts/test-*.js`.

## What was not verified
- `scripts/test-hero-library-liveness.js` was **not run**: it makes live HTTPS HEAD requests to
  third-party image hosts, which the session rules forbid. It is unrelated to `quiz.html`.
- No browser/DOM rendering of `quiz.html`: the option template was not executed against a live DOM, so
  emoji-icon and image-icon option buttons and the result cards were not visually inspected. Only
  static template inspection and JS syntax checking were done.
- `scripts/test-*.mjs` tests were not run (out of the stated scope).

## Risks / notes
- **Label-only restoration in the option template:** commit `dc8aea4` had replaced the original
  `<div class="qz-option-label">${opt.label}</div>` + `<div class="qz-option-desc">${opt.desc}</div>`
  block with a single `<span>Check current price</span>`. I restored only the label (`${opt.label}`)
  in that span, so option descriptions (`opt.desc`) remain unrendered, as they already were before this
  change. Restoring the `.qz-option-label` / `.qz-option-desc` markup would be a separate change.
- **Deleted card badge vs. original tag:** the deleted result-card line originally rendered `${p.tag}`
  before `dc8aea4` replaced it with the placeholder. Per the task, the whole line was deleted, so the
  result card no longer shows a tag badge. If tag badges are wanted back, that needs a separate,
  content-reviewed change.
- The new test checks the exact phrase `Check current price` (case-sensitive substring). If the quiz
  ever legitimately adds the canonical "Check current price on Amazon" button, this test would flag it
  and the test would need narrowing.
- The option template interpolates `${opt.icon}` and `${opt.label}` unescaped, matching the original
  pre-`dc8aea4` template; both come from the hard-coded `QUESTIONS` array in `quiz.html`, not from
  user input.
