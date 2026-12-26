// Writes dist/sw.js after the build from src/sw/sw-template.js: the precache list
// (app code, key pages, the whole Einbürgerungstest) and a version hash over those
// files and the worker code itself, so every deploy that changes them gets a fresh cache.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Pages precached at install, relative to the base. */
export const PRECACHE_PAGES = ['', 'today/', 'einbuergerungstest/', 'praepositionen/', 'flashcards/einbuergerung/', 'sicherung/'];
/** Folders precached completely. */
const PRECACHE_DIRS = ['_astro', 'einbuergerungstest', 'icons'];
/** Folders whose pages are all precached (each subfolder has an index.html). */
const PRECACHE_PAGE_DIRS = ['trainer'];
const PRECACHE_FILES = ['manifest.webmanifest', 'favicon.svg', 'favicon.ico'];

function walk(dir) {
  return readdirSync(dir).flatMap(name => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

export default function serviceWorker() {
  let base = '/';
  return {
    name: 'service-worker',
    hooks: {
      'astro:config:done': ({ config }) => {
        base = config.base.replace(/\/$/, '');
      },
      'astro:build:done': ({ dir, logger }) => {
        const out = fileURLToPath(dir);
        const pages = [
          ...PRECACHE_PAGES,
          ...PRECACHE_PAGE_DIRS.flatMap(d => walk(join(out, d)))
            .filter(f => f.endsWith('index.html'))
            .map(f => relative(out, f).split('\\').join('/').replace(/index\.html$/, '')),
        ];
        const files = [
          ...PRECACHE_DIRS.flatMap(d => walk(join(out, d))).filter(f => !f.endsWith('.html')),
          ...PRECACHE_FILES.map(f => join(out, f)),
          ...pages.map(p => join(out, p, 'index.html')),
        ];
        const template = readFileSync(new URL('../sw/sw-template.js', import.meta.url), 'utf8');
        const hash = createHash('sha256').update(template);
        for (const f of files) hash.update(relative(out, f)).update(readFileSync(f));
        const version = hash.digest('hex').slice(0, 12);
        const urls = [
          ...files.filter(f => !f.endsWith('index.html')).map(f => `${base}/${relative(out, f).split('\\').join('/')}`),
          ...pages.map(p => `${base}/${p}`),
        ];
        const fill = { VERSION: version, BASE: base, PRECACHE: urls };
        let sw = template;
        for (const [key, value] of Object.entries(fill)) {
          const decl = `const ${key} = __${key}__;`;
          if (!sw.includes(decl)) throw new Error(`sw-template.js: missing "${decl}"`);
          sw = sw.replace(decl, `const ${key} = ${JSON.stringify(value)};`);
        }
        if (/__[A-Z]+__/.test(sw)) throw new Error('sw-template.js: unfilled placeholder');
        writeFileSync(join(out, 'sw.js'), sw);
        const kb = Math.round(files.reduce((s, f) => s + statSync(f).size, 0) / 1024);
        logger.info(`sw.js ${version}: ${urls.length} files precached (${kb} KB)`);
      },
    },
  };
}
