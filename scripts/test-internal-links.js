#!/usr/bin/env node
/**
 * Offline internal link check for Trail Built Overland.
 *
 * Scans every tracked .html page for internal href/src attributes (relative,
 * root-relative, or https://trailbuiltoverland.com/...) and verifies each one
 * resolves to a tracked file. Honors _redirects (if present), netlify.toml
 * [[redirects]], and Netlify-style extensionless / pretty URLs.
 *
 * No network access, no dependencies.
 *
 * Skips: external links, mailto:/tel:/javascript:/data:, anchors-only (#...),
 * and JavaScript template strings (e.g. quiz.html `${...}` values).
 */

'use strict';

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const root = path.resolve(__dirname, '..');
const SITE_HOSTS = new Set(['trailbuiltoverland.com', 'www.trailbuiltoverland.com']);

// ─── Tracked files ────────────────────────────────────────────────────────────

function gitList(args) {
  return execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
    .split('\0')
    .filter(Boolean);
}

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === '.git' || entry.name === 'node_modules') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (entry.isFile()) out.push(path.relative(root, full).split(path.sep).join('/'));
  }
  return out;
}

let trackedFiles;
let htmlFiles;
try {
  trackedFiles = new Set(gitList(['ls-files', '-z']));
  htmlFiles = gitList(['ls-files', '-z', '*.html']);
} catch (err) {
  const all = walk(root);
  trackedFiles = new Set(all);
  htmlFiles = all.filter(f => f.toLowerCase().endsWith('.html'));
}

// ─── Redirect rules (_redirects + netlify.toml) ──────────────────────────────

function compileFrom(from) {
  let src = from;
  // Host-level redirects (e.g. https://www.trailbuiltoverland.com/* -> non-www)
  // are already handled by treating both site hosts as internal in classify().
  if (/^https?:\/\//i.test(src)) return null;
  if (!src.startsWith('/')) src = '/' + src;
  const params = [];
  let re = '^';
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (ch === ':') {
      const m = src.slice(i).match(/^:([A-Za-z_][A-Za-z0-9_]*)/);
      if (m) {
        params.push(m[1]);
        re += '([^/]+)';
        i += m[0].length;
        continue;
      }
    }
    if (ch === '*') {
      params.push('splat');
      re += '(.*)';
      i += 1;
      continue;
    }
    re += ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    i += 1;
  }
  re += '$';
  return { regex: new RegExp(re), params };
}

function makeRule(from, to, status, force) {
  const compiled = compileFrom(from);
  if (!compiled) return null;
  return {
    from,
    to,
    status: Number.isFinite(status) ? status : 301,
    force: force === true,
    ...compiled,
  };
}

function loadRedirects() {
  const rules = [];

  // _redirects (if ever added): `from to [status]` per line, `#` comments.
  const redirectsFile = path.join(root, '_redirects');
  if (fs.existsSync(redirectsFile)) {
    for (const rawLine of fs.readFileSync(redirectsFile, 'utf8').split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const parts = line.split(/\s+/);
      if (parts.length < 2) continue;
      const status = parts[2] ? parseInt(parts[2], 10) : 301;
      const rule = makeRule(parts[0], parts[1], status, true);
      if (rule) rules.push(rule);
    }
  }

  // netlify.toml [[redirects]] blocks.
  const tomlFile = path.join(root, 'netlify.toml');
  if (fs.existsSync(tomlFile)) {
    const lines = fs.readFileSync(tomlFile, 'utf8').split(/\r?\n/);
    let inRedirect = false;
    let body = '';
    const flush = () => {
      if (!inRedirect) return;
      const get = key => {
        const m = body.match(new RegExp(`^\\s*${key}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s#]+))`, 'm'));
        return m ? (m[1] ?? m[2] ?? m[3]) : undefined;
      };
      const from = get('from');
      const to = get('to');
      if (from && to) {
        const statusRaw = get('status');
        const status = statusRaw ? parseInt(statusRaw, 10) : 301;
        const force = get('force') === 'true';
        const rule = makeRule(from, to, status, force);
        if (rule) rules.push(rule);
      }
      body = '';
    };
    for (const line of lines) {
      if (/^\s*\[\[redirects\]\]\s*(?:#.*)?$/.test(line)) {
        flush();
        inRedirect = true;
        continue;
      }
      if (inRedirect && /^\s*\[/.test(line)) {
        flush();
        inRedirect = false;
        continue;
      }
      if (inRedirect) body += line + '\n';
    }
    flush();
  }

  return rules;
}

const redirectRules = loadRedirects();

// ─── Link extraction ──────────────────────────────────────────────────────────

function stripHtmlNoise(html) {
  // Remove comments and script bodies (JS template strings live there).
  return html
    .replace(/<!--[\s\S]*?-->/g, m => m.replace(/[^\n]/g, ' '))
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, m => m.replace(/[^\n]/g, ' '));
}

function lineAt(text, index) {
  let line = 1;
  for (let i = 0; i < index && i < text.length; i++) {
    if (text.charCodeAt(i) === 10) line++;
  }
  return line;
}

function extractLinks(html) {
  const clean = stripHtmlNoise(html);
  const links = [];
  const tagRe = /<[a-zA-Z][a-zA-Z0-9:-]*(?:"[^"]*"|'[^']*'|[^'">])*>/g;
  const attrRe = /\b(href|src)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/gi;
  let tag;
  while ((tag = tagRe.exec(clean)) !== null) {
    let attr;
    attrRe.lastIndex = 0;
    while ((attr = attrRe.exec(tag[0])) !== null) {
      const value = (attr[2] ?? attr[3] ?? attr[4] ?? '').trim();
      links.push({
        attr: attr[1].toLowerCase(),
        value,
        line: lineAt(clean, tag.index + attr.index),
      });
    }
  }
  return links;
}

// ─── Resolution ───────────────────────────────────────────────────────────────

function decodeEntities(s) {
  return s
    .replace(/&amp;/gi, '&')
    .replace(/&#38;/g, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/g, "'");
}

function normalizeSitePath(p) {
  let decoded;
  try {
    decoded = decodeURIComponent(p);
  } catch {
    decoded = p;
  }
  let norm = path.posix.normalize(decoded);
  if (!norm.startsWith('/')) norm = '/' + norm;
  // path.posix.normalize keeps a leading ".." for escapes like /../x
  if (norm === '/..' || norm.startsWith('/../')) return null;
  return norm;
}

function classify(rawValue) {
  const value = decodeEntities(rawValue).trim();
  if (!value) return { type: 'skip' };
  if (value.startsWith('#')) return { type: 'skip' };
  if (/^(?:mailto|tel|sms|javascript|data|blob|about):/i.test(value)) return { type: 'skip' };

  let pathPart = value;
  if (value.startsWith('//') || /^https?:\/\//i.test(value)) {
    let url;
    try {
      url = new URL(value.startsWith('//') ? 'https:' + value : value);
    } catch {
      return { type: 'skip' };
    }
    if (!SITE_HOSTS.has(url.hostname.toLowerCase())) return { type: 'skip' };
    pathPart = url.pathname + url.search;
  } else if (/^[a-z][a-z0-9+.-]*:/i.test(value)) {
    // Other schemes (ftp:, etc.) are external / not file paths.
    return { type: 'skip' };
  } else if (value.startsWith('/')) {
    pathPart = value;
  } else {
    return { type: 'relative', value };
  }

  // Strip query and fragment.
  pathPart = pathPart.split('#', 1)[0].split('?', 1)[0];
  if (!pathPart) return { type: 'skip' };
  const norm = normalizeSitePath(pathPart);
  if (!norm) return { type: 'broken', reason: 'path escapes site root' };
  return { type: 'root', path: norm };
}

function fileExists(rel) {
  return trackedFiles.has(rel);
}

function staticResolve(sitePath) {
  const p = sitePath.replace(/^\/+/, '');
  if (p === '') return fileExists('index.html');

  // Exact tracked file.
  if (fileExists(p)) return true;

  // Trailing slash: directory index or pretty URL.
  if (sitePath.endsWith('/')) {
    if (fileExists(p + 'index.html')) return true;
    if (fileExists(p.replace(/\/$/, '') + '.html')) return true;
    return false;
  }

  // Extensionless / pretty URL: /foo -> foo.html or foo/index.html
  if (!path.posix.extname(p)) {
    if (fileExists(p + '.html')) return true;
    if (fileExists(p + '/index.html')) return true;
  }
  return false;
}

function applyRule(rule, sitePath) {
  const m = sitePath.match(rule.regex);
  if (!m) return null;
  const captures = {};
  rule.params.forEach((name, idx) => {
    captures[name] = m[idx + 1];
  });
  let target = rule.to.replace(/:([A-Za-z_][A-Za-z0-9_]*)/g, (all, name) =>
    Object.prototype.hasOwnProperty.call(captures, name) ? captures[name] : all
  );
  return target;
}

function resolveSitePath(startPath, depth = 0, seen = new Set()) {
  if (depth > 10) return { ok: false, reason: 'redirect loop' };
  if (seen.has(startPath)) return { ok: false, reason: 'redirect loop' };
  seen.add(startPath);

  const sitePath = startPath.split('#', 1)[0].split('?', 1)[0] || '/';

  const handleTarget = target => {
    // External redirect target (e.g. /go/:asin -> Amazon): valid destination.
    const full = target.match(/^https?:\/\/([^/]+)(\/.*)?$/i);
    if (full) {
      if (!SITE_HOSTS.has(full[1].toLowerCase())) return { ok: true, external: true };
      const next = normalizeSitePath(full[2] || '/');
      if (!next) return { ok: false, reason: 'redirect target escapes site root' };
      return resolveSitePath(next, depth + 1, seen);
    }
    if (target.startsWith('//')) return { ok: true, external: true };
    if (!target.startsWith('/')) {
      return resolveSitePath('/' + path.posix.normalize(target), depth + 1, seen);
    }
    return resolveSitePath(target, depth + 1, seen);
  };

  // 1. Forced redirects apply before static files.
  for (const rule of redirectRules) {
    if (!rule.force) continue;
    const target = applyRule(rule, sitePath);
    if (target === null) continue;
    if (rule.status >= 400) {
      return { ok: false, reason: `blocked by ${rule.status} redirect ${rule.from}` };
    }
    return handleTarget(target);
  }

  // 2. Static file (including pretty / extensionless URLs).
  if (staticResolve(sitePath)) return { ok: true };

  // 3. Non-forced redirects (e.g. /go/:asin -> Amazon).
  for (const rule of redirectRules) {
    if (rule.force) continue;
    const target = applyRule(rule, sitePath);
    if (target === null) continue;
    if (rule.status >= 400) {
      return { ok: false, reason: `blocked by ${rule.status} redirect ${rule.from}` };
    }
    return handleTarget(target);
  }

  return { ok: false, reason: 'no matching file or redirect' };
}

function resolveLink(page, link) {
  const cls = classify(link.value);
  if (cls.type === 'skip') return { status: 'skip' };

  if (cls.type === 'root') {
    return { ...resolveSitePath(cls.path), path: cls.path };
  }

  // Relative path: resolve against the page's directory.
  const pageDir = path.posix.dirname('/' + page);
  const joined = path.posix.normalize(path.posix.join(pageDir, cls.value.split('#', 1)[0].split('?', 1)[0]));
  const norm = normalizeSitePath(joined);
  if (!norm) return { ok: false, reason: 'path escapes site root', path: cls.value };
  return { ...resolveSitePath(norm), path: norm };
}

// ─── Main ─────────────────────────────────────────────────────────────────────

function main() {
  const broken = [];
  const checked = [];
  let checkedLinks = 0;
  let skippedLinks = 0;

  for (const page of htmlFiles) {
    const html = fs.readFileSync(path.join(root, page), 'utf8');
    for (const link of extractLinks(html)) {
      // Skip JS template strings and template placeholders.
      if (link.value.includes('${') || link.value.includes('{{') || link.value.includes('<%')) {
        skippedLinks++;
        continue;
      }
      const result = resolveLink(page, link);
      if (result.status === 'skip' || (!result.ok && result.reason === undefined && result.status === 'skip')) {
        skippedLinks++;
        continue;
      }
      checkedLinks++;
      checked.push({ page, ...link });
      if (!result.ok) {
        broken.push({
          page,
          line: link.line,
          attr: link.attr,
          value: link.value,
          path: result.path || link.value,
          reason: result.reason || 'not found',
        });
      }
    }
  }

  console.log(`test-internal-links: scanned ${htmlFiles.length} HTML pages, checked ${checkedLinks} internal links (${skippedLinks} skipped).`);

  if (broken.length > 0) {
    console.error(`\nBroken internal links (${broken.length}):\n`);
    for (const b of broken) {
      console.error(`  ${b.page}:${b.line}  ${b.attr}="${b.value}"`);
      console.error(`      -> ${b.path} (${b.reason})`);
    }
    process.exit(1);
  }

  console.log('All internal links resolve.');
}

if (require.main === module) {
  main();
}

module.exports = {
  extractLinks,
  classify,
  resolveSitePath,
  resolveLink,
  loadRedirects,
};
