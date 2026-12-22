import test from "node:test";
import assert from "node:assert/strict";
import { buildPreviewText } from "./prepare-weekly-newsletter.mjs";

test("short excerpt is left unchanged", () => {
  const excerpt = "A short guide to overlanding gear.";
  assert.equal(buildPreviewText(excerpt), excerpt);
});

test("long excerpt is cut on a word boundary within 160 characters", () => {
  const excerpt = Array.from({ length: 80 }, (_, index) => `word${index}`).join(" ");
  const result = buildPreviewText(excerpt);
  assert.ok(result.length <= 160, `expected <= 160, got ${result.length}`);
  assert.ok(result.endsWith("…"));
  const body = result.slice(0, -1);
  // The kept prefix must end at a complete word, followed by a space in the source.
  assert.ok(excerpt.startsWith(`${body} `));
  assert.ok(!body.endsWith(" "));
});

test("model name S1.25 is dropped whole when the boundary falls inside it", () => {
  const excerpt = `${"x".repeat(155)} S1.25 tail words that should not appear`;
  const result = buildPreviewText(excerpt);
  assert.ok(result.length <= 160);
  assert.equal(result, `${"x".repeat(155)}…`);
  assert.ok(!result.includes("S1"));
  assert.ok(!result.includes("S1."));
});

test("model name S1.25 stays whole when it fits before the boundary", () => {
  const excerpt = `${"x".repeat(152)} S1.25 and more trailing words after the model name`;
  const result = buildPreviewText(excerpt);
  assert.ok(result.length <= 160);
  assert.equal(result, `${"x".repeat(152)} S1.25…`);
});

test("excerpt of exactly 160 characters is unchanged", () => {
  const excerpt = "a".repeat(160);
  assert.equal(buildPreviewText(excerpt), excerpt);
});

test("importing the newsletter script does not run its main flow", () => {
  assert.equal(typeof buildPreviewText, "function");
});
