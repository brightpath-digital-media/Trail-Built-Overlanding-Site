# Report: skip link and focusable `<main>` in the article generator

## Base check
- `git log -1` at start: `2eb333c fix: keep skip-link target clear of the sticky header (#94)` — confirmed present as the base commit.

## What changed (file by file)
1. `scripts/generate-article.js` — in the `buildHTML()` template only:
   - Added `<a class="skip-link" href="#main-content">Skip to main content</a>` as the first element inside `<body>`, replacing the blank line that was there. This is the exact skip-link markup used by the existing articles in `articles/` (verified against `articles/4runner-5th-gen-overland-build-guide.html`, `articles/best-overlanding-recovery-gear.html` and others; the class `skip-link` and styles already exist in `css/style.css`).
   - Changed `<main id="main-content">` to `<main id="main-content" tabindex="-1">`, matching existing articles.
2. `scripts/test-generator-skip-link.js` (new) — credential-free local contract test in the style of `scripts/test-generated-commerce-schema.js`. It requires `buildHTML` from the generator, renders a fixed five-product stub guide in memory (no files written, no network), reads an existing article to obtain the reference skip-link and `<main>` markup, and asserts:
   - the generated body begins with `<body>` immediately followed by the existing article's exact skip-link markup;
   - exactly one `class="skip-link"` element is generated;
   - the generated `<main>` matches the existing article's `<main id="main-content" tabindex="-1">`.
3. `report.md` (this file).

Nothing else changed: no articles regenerated, no CSS/markup elsewhere touched, no CI/signing/secrets.

## Verification
- `node scripts/test-generator-skip-link.js` — passed (`Generator skip-link stub passed.`).
- `node scripts/test-generated-commerce-schema.js` — passed.
- `node scripts/test-no-price-claims.js` — passed.
- `node scripts/test-generated-product-boxes.js` — passed; `git status` confirmed it left no working-tree changes behind.

## Not verified
- Did not run the full generator (it needs `GROQ_API_KEY` and network calls; out of scope).
- Did not verify the new test fails against the pre-change template (creating a temporary baseline copy outside the working dir required approval I did not pursue); the diff shows the two asserted strings were absent before the change.
- Did not render a generated article in a browser to visually confirm skip-link focus behavior; the CSS for `.skip-link` and `main:focus` was already present and unchanged.

## Risk
- Low. The change only affects newly generated articles. Note that generated articles still load `../css/style.css` via the generator's existing link; the skip-link styling lives in `css/style.css` (already shipped), so generated pages pick it up with no extra change.
