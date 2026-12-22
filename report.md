# Report — Task Q-20261106 (TB) and Q-20261218 (TB)

## Files changed

### 1. Broken `/js/script.js` references
- `articles/best-overlanding-packing-list-complete-guide.html` — replaced `<script src="../js/script.js"></script>` with the existing site scripts `../js/amazon.js` and `../js/main.js` (page now loads `products-data.js`, `amazon.js`, `main.js`, `guide-commerce.js`, the same set used by other standardized guide pages). Article body text untouched.
- `articles/best-overlanding-suspension-upgrades.html` — same script-tag fix.
- `articles/best-overlanding-tool-kits-and-recovery-bags.html` — same script-tag fix.
- `scripts/test-local-script-references.test.mjs` — new `node --test` test that walks every HTML file in the repo (skipping `.git` and `node_modules`), extracts local `<script src>` references, resolves them relative to the HTML file (or repo root for root-relative paths), and fails if the target file does not exist.

Source check: `scripts/generate-article.js` emits `../js/main.js`, `../js/amazon.js`, `../js/guide-commerce.js`; `templates/article-footer.html` contains no script tags; `scripts/standardize-guide-commerce.py` emits only existing files. No generator or template still emits `../js/script.js`. Only the three article files referenced it.

### 2. Newsletter previewText
- `scripts/prepare-weekly-newsletter.mjs`:
  - Added exported pure function `buildPreviewText(excerpt, maxLength = 160)`. Returns the excerpt unchanged when it is at most `maxLength` chars; otherwise cuts within `maxLength - 1` chars, retreats to the last whitespace boundary if the cut lands inside any token (word, number, or model name such as `S1.25`), trims trailing whitespace, and appends `…`. Total length is always `<= maxLength`, and the ellipsis appears only when shortened.
  - Replaced `article.excerpt.slice(0, 160)` with `buildPreviewText(article.excerpt, 160)`.
  - Guarded the top-level `main()` call with a direct-execution check (`process.argv[1]` resolved equals `import.meta.url` path) so importing the module in tests does not run the main flow.
- `scripts/test-newsletter-preview-text.test.mjs` — new `node --test` unit tests.

## Tests run and output

`node --test scripts/test-local-script-references.test.mjs scripts/test-newsletter-preview-text.test.mjs`

```
✔ every HTML page references only local script files that exist
✔ detects a missing local script reference
✔ short excerpt is left unchanged
✔ long excerpt is cut on a word boundary within 160 characters
✔ model name S1.25 is dropped whole when the boundary falls inside it
✔ model name S1.25 stays whole when it fits before the boundary
✔ excerpt of exactly 160 characters is unchanged
✔ importing the newsletter script does not run its main flow
ℹ tests 8
ℹ pass 8
ℹ fail 0
```

`node scripts/test-weekly-newsletter-selection.mjs`

```
PASS newest article is selected
PASS same-day tie breaks deterministically on slug
PASS stalled corpus fails loudly
PASS already-sent week stays quiet
ALL PASS scripts/test-weekly-newsletter-selection.mjs
```

`node scripts/test-no-price-claims.js; node scripts/test-generated-commerce-schema.js`

```
No-price detector tests passed: 2500 table cases ...
Buyer-guide commerce gate passed for all guides.
Generator commerce-schema stub passed the blocking validator.
```

## Not verified / left open
- Did not run a live browser or deploy to confirm the fixed pages render without console errors; verification was static script-reference existence plus the test suite.
- Existing staged newsletter meta files under `newsletters/` retain their old mid-word `previewText` values (left untouched per instructions); only future generations will use the new logic.
- Did not run the full `node --test` discovery across the repo (other legacy `scripts/test-*.js` files are standalone scripts); only the new test files and related existing tests above were run.
