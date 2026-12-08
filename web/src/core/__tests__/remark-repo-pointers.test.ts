import { describe, it, expect } from 'vitest';
import remarkRepoPointers from '../../plugins/remark-repo-pointers.mjs';

type Node = { type: string; value?: string; url?: string; children?: Node[] };
const text = (value: string): Node => ({ type: 'text', value });
const code = (value: string): Node => ({ type: 'inlineCode', value });
const p = (...children: Node[]): Node => ({ type: 'paragraph', children });
const run = (...children: Node[]) => {
  const tree: Node = { type: 'root', children };
  remarkRepoPointers()(tree);
  return tree.children!;
};
const plain = (n: Node): string =>
  n.type === 'link' ? `[${n.children!.map(plain).join('')}](${n.url})` : n.value ?? n.children!.map(plain).join('');

describe('remark-repo-pointers (#478)', () => {
  it('drops the closing "➡️ Now do exercises.md" paragraph', () => {
    const out = run(
      p(text('Ende.')),
      p(text('➡️ '), { type: 'strong', children: [text('Now do '), code('exercises.md'), text('. Check yourself with '), code('solutions.md'), text(' only afterwards.')] }),
    );
    expect(out.map(plain)).toEqual(['Ende.']);
  });

  it('links inline mentions to the exercise page', () => {
    const [para] = run(p(text('Lesetext §7 lesen — dann Block C in '), code('exercises.md')));
    expect(plain(para)).toBe('Lesetext §7 lesen — dann Block C in den [Übungen](uebungen/)');
  });

  it('keeps English text English', () => {
    const [para] = run(p(text('Read this guide before attempting the mock exam in '), code('exercises.md'), text('. For more, see below.')));
    expect(plain(para)).toBe('Read this guide before attempting the mock exam in the [exercises](uebungen/). For more, see below.');
  });

  it('drops the sentence that mentions solutions.md', () => {
    const [para] = run(p(text('Unter Zeitdruck machen. Erst danach öffnest du '), code('solutions.md'), text('. Ziel: ≥ 70 %.')));
    expect(plain(para)).toBe('Unter Zeitdruck machen. Ziel: ≥ 70 %.');
  });

  it('drops a parenthetical file name', () => {
    const [para] = run(p(text('Das Übungsblatt ('), code('exercises.md'), text(') ist ein Modelltest.')));
    expect(plain(para)).toBe('Das Übungsblatt ist ein Modelltest.');
  });
});
