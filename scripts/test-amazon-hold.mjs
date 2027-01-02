#!/usr/bin/env node
// The owner's hold of 2026-12-14: no build or workflow may request Amazon pages or image hosts.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import amazonHold from "./amazon-hold.js";
const { isAmazonWebUrl } = amazonHold;

const PRELOAD = "// Records every network attempt and refuses it, so the test can never reach Amazon.\nimport fs from \"node:fs\";\nglobalThis.fetch = async (url) => {\n  fs.appendFileSync(process.env.NET_LOG, String(url) + \"\\n\");\n  throw new Error(\"network disabled in test\");\n};\n";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "amazon-hold-"));
const preload = path.join(tmp, "no-network.mjs");
fs.writeFileSync(preload, PRELOAD);
const run = (args, cwd) => {
  const log = path.join(tmp, "net.log");
  fs.writeFileSync(log, "");
  const r = spawnSync(process.execPath, ["--import", pathToFileURL(preload).href, ...args], { cwd, env: { ...process.env, NET_LOG: log }, encoding: "utf8" });
  return { ...r, requests: fs.readFileSync(log, "utf8").split("\n").filter(Boolean) };
};

// Host predicate: pages and image hosts are held, the Creators API is not.
for (const url of ["https://www.amazon.com/dp/B000000000", "//m.media-amazon.com/images/I/x.jpg", "https://images-na.ssl-images-amazon.com/x.jpg", "https://amzn.to/abc", "https://www.amazon.co.uk/x"]) {
  assert.equal(isAmazonWebUrl(url), true, url);
}
for (const url of ["https://api.amazon.com/auth/o2/token", "https://creatorsapi.amazon/catalog/v1/getItems", "https://notamazon.com/x", "https://images.pexels.com/x.jpg", "/images/products/x.jpg"]) {
  assert.equal(isAmazonWebUrl(url), false, url);
}

// Image coverage gate: Amazon-hosted images are not requested, other remote images still are.
const site = path.join(tmp, "site");
fs.mkdirSync(site);
fs.writeFileSync(path.join(site, "index.html"), '<html><body><img src="https://m.media-amazon.com/images/I/held.jpg"><img src="https://maker.example/ok.jpg"></body></html>');
const cov = run([path.join(root, "scripts/validate-image-coverage.mjs"), "--dir", site, "--remote", "warn"]);
assert.ok(cov.requests.length > 0, "control: a non-Amazon image is still requested\n" + cov.stdout + cov.stderr);
assert.deepEqual(cov.requests.filter(isAmazonWebUrl), [], "image coverage requested an Amazon host");

// Article generator: refuses to download an Amazon image.
process.env.ARTICLES_DIR = tmp;
const source = fs.readFileSync(path.join(root, "scripts/generate-article.js"), "utf8");
assert.match(source, /if \(isAmazonWebUrl\(parsed\.href\)\)/, "download guard missing");
fs.rmSync(tmp, { recursive: true, force: true });
console.log("amazon hold: all checks passed");
