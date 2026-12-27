import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SKIP_DIRS = new Set([".git", "node_modules"]);

function htmlFiles(directory) {
  const files = [];
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) files.push(...htmlFiles(path.join(directory, entry.name)));
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith(".html")) {
      files.push(path.join(directory, entry.name));
    }
  }
  return files;
}

function localScriptPaths(html) {
  const sources = [];
  const tagPattern = /<script\b[^>]*>/gi;
  const srcPattern = /\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i;
  for (const match of html.matchAll(tagPattern)) {
    const srcMatch = match[0].match(srcPattern);
    if (!srcMatch) continue;
    const src = (srcMatch[1] ?? srcMatch[2] ?? srcMatch[3] ?? "").trim();
    if (!src) continue;
    if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(src)) continue;
    if (src.includes("{{")) continue;
    sources.push(src.split(/[?#]/, 1)[0]);
  }
  return sources;
}

test("every HTML page references only local script files that exist", () => {
  const missing = [];
  for (const file of htmlFiles(root)) {
    const html = fs.readFileSync(file, "utf8");
    for (const src of localScriptPaths(html)) {
      const target = src.startsWith("/")
        ? path.join(root, src.slice(1))
        : path.resolve(path.dirname(file), src);
      if (!fs.existsSync(target) || !fs.statSync(target).isFile()) {
        missing.push(`${path.relative(root, file)} -> ${src}`);
      }
    }
  }
  assert.deepEqual(missing, [], `Missing local script files:\n${missing.join("\n")}`);
});

test("detects a missing local script reference", () => {
  const sample = '<script src="../js/does-not-exist.js?v=1"></script>';
  assert.deepEqual(localScriptPaths(sample), ["../js/does-not-exist.js"]);
  assert.ok(!fs.existsSync(path.resolve(root, "articles", "../js/does-not-exist.js")));
});
