/**
 * Site-wide SEO settings, shared by astro.config.mjs (sitemap) and AppShell (meta).
 *
 * PRIVATE_PATHS are pages whose content is the learner's own state (progress,
 * due cards, backups). They are useless to a search visitor, so they carry
 * `noindex` and stay out of the sitemap. Paths are relative to the base path.
 */
export const SITE_NAME = 'Deutsch lernen';
export const SITE_DESCRIPTION =
  'Kostenloser Deutschkurs von A1 bis C1: Lektionen mit Audio, interaktive Übungen, ' +
  'Karteikarten mit Wiederholung, Hörverstehen und Einbürgerungstest. Ohne Anmeldung.';

export const PRIVATE_PATHS = ['/today/', '/path/', '/review/', '/plan/', '/flashcards/review/', '/sicherung/', '/404/'];

/** True when `pathname` (with or without the base path) is a private page. */
export function isPrivatePath(pathname, base = '') {
  const p = base && pathname.startsWith(base) ? pathname.slice(base.length) : pathname;
  const withSlash = p.endsWith('/') ? p : `${p}/`;
  return PRIVATE_PATHS.includes(withSlash.replace(/\.html\/$/, '/'));
}
