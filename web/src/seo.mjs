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

/**
 * Browser-tab title, one template for every page: `{page} · {context} · Deutsch lernen`.
 * `context` (e.g. "A1", "Karteikarten") is optional; with no page the brand stands alone.
 * @param {string | undefined} page
 * @param {string | undefined} [context]
 * @returns {string}
 */
export function pageTitle(page, context) {
  return [page, context].filter(p => p && p !== SITE_NAME).concat(SITE_NAME).join(' · ');
}

export const PRIVATE_PATHS = ['/today/', '/path/', '/review/', '/plan/', '/flashcards/review/', '/sicherung/', '/404/'];

/** True when `pathname` (with or without the base path) is a private page. */
export function isPrivatePath(pathname, base = '') {
  const p = base && pathname.startsWith(base) ? pathname.slice(base.length) : pathname;
  const withSlash = p.endsWith('/') ? p : `${p}/`;
  return PRIVATE_PATHS.includes(withSlash.replace(/\.html\/$/, '/'));
}

/** Share image (1200×630), relative to the base path. Source: src/assets/og-image.svg,
 *  rendered by build/gen-og-image.mjs. */
export const OG_IMAGE = {
  path: '/og-image.png',
  width: 1200,
  height: 630,
  alt: 'Deutsch lernen: kostenloser Deutschkurs von A1 bis C1',
};

const COURSE_NAME = `${SITE_NAME}: Deutschkurs A1 bis C1`;
const CONTENT_LICENSE = 'https://creativecommons.org/licenses/by-sa/4.0/';

/**
 * schema.org BreadcrumbList for a crumb trail. The site home leads the list; a
 * crumb without a link is the current page when last, and otherwise a label
 * with no page of its own (it then gets no `item`).
 * @param {{ label: string; href?: string }[]} crumbs
 * @param {{ homeUrl: string; pageUrl: string; site: URL | string | undefined }} urls
 */
export function breadcrumbJsonLd(crumbs, { homeUrl, pageUrl, site }) {
  const items = [{ name: SITE_NAME, item: homeUrl }];
  crumbs.forEach((c, i) => {
    const last = i === crumbs.length - 1;
    const item = c.href ? new URL(c.href, site).href : last ? pageUrl : undefined;
    items.push(item ? { name: c.label, item } : { name: c.label });
  });
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, ...it })),
  };
}

/**
 * The whole course as a schema.org Course (home page).
 * @param {{ homeUrl: string; levels: string[] }} args
 */
export function courseJsonLd({ homeUrl, levels }) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Course',
    name: COURSE_NAME,
    description: SITE_DESCRIPTION,
    url: homeUrl,
    inLanguage: 'de',
    educationalLevel: levels.join(', '),
    isAccessibleForFree: true,
    license: CONTENT_LICENSE,
    provider: { '@type': 'Organization', name: SITE_NAME, url: homeUrl },
    offers: { '@type': 'Offer', category: 'Free', price: 0, priceCurrency: 'EUR' },
    hasCourseInstance: { '@type': 'CourseInstance', courseMode: 'Online' },
  };
}

/**
 * One lesson as a schema.org LearningResource that is part of the Course.
 * @param {{ name: string; alternateName?: string; description: string; pageUrl: string;
 *           homeUrl: string; level: string; teaches?: string[] }} args
 */
export function lessonJsonLd({ name, alternateName, description, pageUrl, homeUrl, level, teaches = [] }) {
  return {
    '@context': 'https://schema.org',
    '@type': 'LearningResource',
    name,
    ...(alternateName ? { alternateName } : {}),
    description,
    url: pageUrl,
    inLanguage: 'de',
    learningResourceType: 'Lesson',
    educationalLevel: level,
    ...(teaches.length ? { teaches } : {}),
    isAccessibleForFree: true,
    license: CONTENT_LICENSE,
    isPartOf: { '@type': 'Course', name: COURSE_NAME, url: homeUrl },
  };
}

/** Serialise JSON-LD for a <script> body; `<` is escaped so no value can close the tag. */
export function jsonLdScript(data) {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}
