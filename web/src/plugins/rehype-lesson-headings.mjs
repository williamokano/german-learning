/**
 * Lesson-page heading fixes (issue #479). Must run right after Astro's
 * `rehypeHeadingIds` (listed before it in astro.config.mjs), so the headings
 * already carry their slug ids and `file.data.astro.headings` is filled:
 *
 * - Drops the markdown h1 ("A1 · Lektion 1 — …"). The page header already
 *   shows the title, so the page ends up with exactly one <h1>.
 * - Prefixes every heading id in a `lesson-short.md` with `short-`. Both views
 *   are on the same page, so without it the Full and Short headings share ids
 *   and Short-view links jump into the (hidden) Full view.
 * - Appends a "#" anchor link to h2–h4 so a section can be linked directly.
 *   The link has no text content (the "#" is CSS).
 *
 * The heading list that `render()` returns (used for the page's TOC) is
 * updated the same way: no h1, prefixed slugs.
 */
import { visit, SKIP } from 'unist-util-visit';

const ANCHORED = new Set(['h2', 'h3', 'h4']);

/** True for the Kurzfassung source file. */
export function isShortLesson(file) {
  const path = file?.history?.[0] ?? file?.path ?? '';
  return /(^|[\\/])lesson-short\.mdx?$/.test(path);
}

export default function rehypeLessonHeadings() {
  return (tree, file) => {
    const prefix = isShortLesson(file) ? 'short-' : '';
    visit(tree, 'element', (node, index, parent) => {
      if (node.tagName === 'h1' && parent && index != null) {
        parent.children.splice(index, 1);
        return [SKIP, index];
      }
      if (!/^h[2-6]$/.test(node.tagName)) return;
      const id = node.properties?.id;
      if (typeof id !== 'string' || !id) return;
      const fullId = prefix + id;
      node.properties.id = fullId;
      if (ANCHORED.has(node.tagName)) {
        node.children.push({
          type: 'element',
          tagName: 'a',
          properties: {
            className: ['heading-anchor'],
            href: `#${fullId}`,
            ariaLabel: 'Direktlink zu diesem Abschnitt',
          },
          children: [],
        });
      }
      return SKIP;
    });

    const headings = file?.data?.astro?.headings;
    if (Array.isArray(headings)) {
      file.data.astro.headings = headings
        .filter(h => h.depth > 1)
        .map(h => ({ ...h, slug: prefix + h.slug }));
    }
  };
}
