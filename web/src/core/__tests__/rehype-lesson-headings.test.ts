import { describe, it, expect } from 'vitest';
import rehypeLessonHeadings, { isShortLesson } from '../../plugins/rehype-lesson-headings.mjs';

type Node = { type: string; tagName?: string; value?: string; properties?: Record<string, unknown>; children?: Node[] };
const el = (tagName: string, children: Node[] = [], properties: Record<string, unknown> = {}): Node =>
  ({ type: 'element', tagName, properties, children });
const text = (value: string): Node => ({ type: 'text', value });
const file = (path: string) => ({ history: [path] });

const lesson = (): Node => ({
  type: 'root',
  children: [
    el('h1', [text('A1 · Lektion 1 — Erste Kontakte')], { id: 'a1--lektion-1--erste-kontakte' }),
    el('p', [text('Intro')]),
    el('h2', [text('1. Dialog')], { id: '1-dialog' }),
    el('h3', [text('Dialog A')], { id: 'dialog-a' }),
    el('h5', [text('Detail')], { id: 'detail' }),
  ],
});

describe('rehype-lesson-headings (#479)', () => {
  it('drops the markdown h1 so the page header is the only h1', () => {
    const tree = lesson();
    rehypeLessonHeadings()(tree, file('/repo/A1/01-x/lesson.md'));
    expect(tree.children!.map(n => n.tagName)).toEqual(['p', 'h2', 'h3', 'h5']);
  });

  it('keeps Full-view ids and prefixes Kurzfassung ids with short-', () => {
    const full = lesson();
    rehypeLessonHeadings()(full, file('/repo/A1/01-x/lesson.md'));
    expect(full.children!.slice(1).map(n => n.properties!.id)).toEqual(['1-dialog', 'dialog-a', 'detail']);

    const short = lesson();
    rehypeLessonHeadings()(short, file('/repo/A1/01-x/lesson-short.md'));
    expect(short.children!.slice(1).map(n => n.properties!.id)).toEqual(['short-1-dialog', 'short-dialog-a', 'short-detail']);
  });

  it('appends an empty "#" anchor to h2–h4 pointing at the (prefixed) id', () => {
    const tree = lesson();
    rehypeLessonHeadings()(tree, file('/repo/A1/01-x/lesson-short.md'));
    const [, h2, h3, h5] = tree.children!;
    for (const [h, id] of [[h2, 'short-1-dialog'], [h3, 'short-dialog-a']] as const) {
      const a = h.children!.at(-1)!;
      expect(a.tagName).toBe('a');
      expect(a.properties).toMatchObject({ className: ['heading-anchor'], href: `#${id}` });
      expect(a.children).toEqual([]); // no text, so Astro's heading list is unchanged
    }
    expect(h5.children!.some(c => c.tagName === 'a')).toBe(false);
  });

  it('updates the heading list Astro hands to the page (TOC source)', () => {
    const vfile = {
      history: ['/repo/A1/01-x/lesson-short.md'],
      data: { astro: { headings: [
        { depth: 1, slug: 'a1--lektion-1', text: 'A1 · Lektion 1' },
        { depth: 2, slug: '1-dialog', text: '1. Dialog' },
      ] } },
    };
    rehypeLessonHeadings()(lesson(), vfile);
    expect(vfile.data.astro.headings).toEqual([{ depth: 2, slug: 'short-1-dialog', text: '1. Dialog' }]);
  });

  it('leaves headings without an id alone', () => {
    const tree: Node = { type: 'root', children: [el('h2', [text('x')])] };
    rehypeLessonHeadings()(tree, file('lesson.md'));
    expect(tree.children![0].children).toHaveLength(1);
  });

  it('recognises the Kurzfassung file by name only', () => {
    expect(isShortLesson(file('/r/A1/01/lesson-short.md'))).toBe(true);
    expect(isShortLesson(file('C:\\r\\A1\\01\\lesson-short.mdx'))).toBe(true);
    expect(isShortLesson(file('/r/A1/01/lesson.md'))).toBe(false);
    expect(isShortLesson(file('/r/A1/01/not-lesson-short.md'))).toBe(false);
    expect(isShortLesson(undefined)).toBe(false);
  });
});
