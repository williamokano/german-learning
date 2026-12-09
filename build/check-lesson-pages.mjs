#!/usr/bin/env node
/**
 * check-lesson-pages — scans the BUILT lesson pages (web/dist/<level>/<lesson>/
 * index.html) for the navigation rules of issue #479:
 *
 *   H1       exactly one <h1> per page (the page header; the markdown h1 is dropped)
 *   DUP-ID   no id used twice (Full and Kurzfassung share a page, so Short ids
 *            carry a `short-` prefix)
 *   TOC      every link in a view's table of contents points at a heading
 *            inside that view's prose section
 *
 * Run after `pnpm -C web build`:
 *
 *   node build/check-lesson-pages.mjs
 */
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const DIST = resolve(dirname(fileURLToPath(import.meta.url)), '../web/dist');
const LEVELS = ['a1', 'a2', 'b1', 'b2', 'c1'];

if (!existsSync(DIST)) {
  console.error('[check-lesson-pages] web/dist not found — run `pnpm -C web build` first');
  process.exit(2);
}

const ids = html => [...html.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
const section = (html, view) =>
  new RegExp(`<section class="prose"[^>]*data-view="${view}"[^>]*>([\\s\\S]*?)</section>`).exec(html)?.[1] ?? null;
const tocList = (html, view) =>
  new RegExp(`<ul data-toc="${view}"[^>]*>([\\s\\S]*?)</ul>`).exec(html)?.[1] ?? null;

const problems = [];
let pages = 0;
for (const level of LEVELS) {
  const dir = join(DIST, level);
  if (!existsSync(dir)) continue;
  for (const lesson of readdirSync(dir)) {
    const file = join(dir, lesson, 'index.html');
    if (!existsSync(file)) continue;
    pages++;
    const page = `${level}/${lesson}`;
    const html = readFileSync(file, 'utf8');

    const h1s = (html.match(/<h1[\s>]/g) ?? []).length;
    if (h1s !== 1) problems.push(`${page}: H1 — ${h1s} <h1> elements`);

    const seen = new Set();
    for (const id of ids(html)) {
      if (seen.has(id)) problems.push(`${page}: DUP-ID — "${id}"`);
      seen.add(id);
    }

    for (const view of ['full', 'short']) {
      const list = tocList(html, view);
      if (list === null) continue;
      const body = section(html, view);
      if (body === null) { problems.push(`${page}: TOC — ${view} list without a ${view} section`); continue; }
      const targets = new Set(ids(body));
      const hrefs = [...list.matchAll(/href="#([^"]+)"/g)].map(m => m[1]);
      if (!hrefs.length) problems.push(`${page}: TOC — ${view} list is empty`);
      for (const href of hrefs) {
        if (!targets.has(href)) problems.push(`${page}: TOC — ${view} link #${href} has no target in the ${view} view`);
      }
    }
  }
}

if (problems.length) {
  console.error(`[check-lesson-pages] FAIL: ${problems.length} problem(s)`);
  for (const p of problems) console.error('  ' + p);
  process.exit(1);
}
console.log(`[check-lesson-pages] OK: ${pages} lesson page(s) checked.`);
