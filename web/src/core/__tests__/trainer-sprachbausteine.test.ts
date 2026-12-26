import { describe, expect, it } from 'vitest';
import { readTrainerFile } from '@core/content/trainer-files';
import {
  BANK_SIZE, SKILLS, SprachbausteineStore, choices, countRight, inGap, nextEmpty, parseTexts, pickNext, place, segments, solvedText, startsSentence, textProblems,
  type Draft, type SbText,
} from '@core/engine/trainers/sprachbausteine';
import type { StorageService } from '@core/services/storage';

const teil1 = parseTexts(readTrainerFile('sprachbausteine/teil1.txt'), 1);
const teil2 = parseTexts(readTrainerFile('sprachbausteine/teil2.txt'), 2);
const texts = [...teil1, ...teil2];

function memory(): StorageService & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    get: <T>(k: string) => (data.has(k) ? (JSON.parse(data.get(k)!) as T) : null),
    set: (k, v) => void data.set(k, JSON.stringify(v)),
    remove: k => void data.delete(k),
  };
}

describe('content', () => {
  it('has at least 8 B1 texts per Teil, with unique ids', () => {
    for (const t of [teil1, teil2]) expect(t.filter(x => x.level === 'B1').length).toBeGreaterThanOrEqual(8);
    expect(new Set(texts.map(t => t.id)).size).toBe(texts.length);
  });

  it.each(texts.map(t => [t.id, t] as const))('%s is well formed', (_, t) => {
    expect(textProblems(t)).toEqual([]);
    const words = solvedText(t).split(/\s+/).length;
    expect(words).toBeGreaterThanOrEqual(t.level === 'B1' ? 120 : 100);
    expect(words).toBeLessThanOrEqual(180);
    expect(new Set(t.gaps.map(g => g.skill)).size).toBeGreaterThanOrEqual(4);
  });

  it('has no Swiss spelling, English quotes or leftover marks', () => {
    for (const t of texts) {
      const all = [solvedText(t), ...t.gaps.map(g => g.why)].join('\n');
      expect(all).not.toMatch(/["{}]|undefined|\b(gross|heiss|weiss|ausser|strasse|gruss|grüsse|spass)\w*/i);
    }
  });

  it('uses every skill', () => {
    expect(new Set(texts.flatMap(t => t.gaps.map(g => g.skill)))).toEqual(new Set(Object.keys(SKILLS)));
  });
});

describe('parser', () => {
  const head = '== x | B1 | privat | Titel\nText {1}.\n\n';
  it.each([
    ['bad level', '== x | C9 | privat | T\n'],
    ['bad register', '== x | B1 | frech | T\n'],
    ['bad id', '== X y | B1 | privat | T\n'],
    ['unknown skill', `${head}1 magie | a | b, c | Weil.`],
    ['out of order', `${head}2 artikel | a | b, c | Weil.`],
    ['wrong number of columns', `${head}1 artikel | a | Weil.`],
  ])('rejects: %s', (msg, src) => expect(() => parseTexts(src, 1)).toThrow(msg));

  it('reports mechanical problems', () => {
    const t = teil2[0]!;
    expect(textProblems({ ...t, extra: t.extra.slice(1) }).join()).toContain('14 words');
    expect(textProblems({ ...t, extra: [t.gaps[0]!.answer, ...t.extra.slice(1)] }).join()).toContain('duplicate');
    const o = teil1[0]!;
    expect(textProblems({ ...o, gaps: o.gaps.map((g, i) => (i ? g : { ...g, wrong: [g.answer, 'x'] })) }).join()).toContain('distinct');
    expect(textProblems({ ...o, body: o.body.replace('{3}', '') }).join()).toContain('gap marks');
  });
});

describe('answering', () => {
  const one = teil1[0]!;
  const two = teil2[0]!;
  const empty = (t: SbText) => t.gaps.map(() => null);

  it('shuffles Teil 1 the same way within an attempt and differently between attempts', () => {
    const order = (n: number) => one.gaps.map((_, i) => choices(one, i, n).join());
    expect(order(0)).toEqual(order(0));
    expect(order(0)).not.toEqual(order(1));
    // Across all gaps the answer must not favour a position.
    const at = [0, 0, 0];
    for (const t of teil1) for (let n = 0; n < 5; n++) t.gaps.forEach((g, i) => at[choices(t, i, n).indexOf(g.answer)]!++);
    for (const n of at) expect(n / (teil1.length * 50)).toBeGreaterThan(0.25);
  });

  it('offers the same 15 words for every gap of Teil 2', () => {
    expect(choices(two, 0, 0)).toHaveLength(BANK_SIZE);
    expect(choices(two, 9, 3)).toEqual(choices(two, 0, 0));
  });

  it('never uses a bank word twice, but allows repeats in Teil 1', () => {
    let a = place(two, empty(two), 0, 'ihn');
    a = place(two, a, 4, 'ihn');
    expect(a.map((x, i) => x && i).filter(x => x !== null)).toEqual([4]);
    expect(place(two, a, 4, 'ihn')[4]).toBeNull();
    const b = place(one, place(one, empty(one), 0, 'als'), 1, 'als');
    expect(b.slice(0, 2)).toEqual(['als', 'als']);
  });

  it('finds the next empty gap', () => {
    expect(nextEmpty(['a', null, 'b', null], 1)).toBe(3);
    expect(nextEmpty(['a', null, 'b', 'c'], 3)).toBe(1);
    expect(nextEmpty(['a', 'b'], 0)).toBeNull();
  });

  it('capitalises bank words at the start of a sentence only', () => {
    const t = teil2.find(x => x.id === 't2-kaution')!;
    expect(startsSentence(t.body, 0)).toBe(true);
    expect(inGap(t, 0, 'obwohl')).toBe('Obwohl');
    expect(inGap(t, 1, 'mit')).toBe('mit');
  });

  it('keeps the whole text in the segments', () => {
    for (const t of texts) {
      expect(segments(t.body).map(p => p.map(s => ('text' in s ? s.text : `{${s.gap + 1}}${s.after}`)).join('')).join('\n\n')).toBe(t.body);
      expect(countRight(t, t.gaps.map(g => g.answer))).toBe(10);
      expect(countRight(t, empty(t))).toBe(0);
    }
  });
});

describe('progress', () => {
  it('picks new texts first, then the one done longest ago', () => {
    const [a, b, c] = teil1 as [SbText, SbText, SbText];
    const done = (last: number) => ({ attempts: 1, best: 5, last });
    expect(pickNext([a, b, c], {})).toBe(a);
    expect(pickNext([a, b, c], { [a.id]: done(5) })).toBe(b);
    expect(pickNext([a, b, c], { [a.id]: done(5), [b.id]: done(3), [c.id]: done(9) })).toBe(b);
    expect(pickNext([], {})).toBeUndefined();
  });

  it('counts attempts and keeps the best score', () => {
    const s = new SprachbausteineStore(memory());
    s.record('x', 7, 100);
    s.record('x', 4, 200);
    expect(s.log()).toEqual({ x: { attempts: 2, best: 7, last: 200 } });
  });

  it('restores a draft and ignores broken ones', () => {
    const m = memory();
    const s = new SprachbausteineStore(m);
    const [a, b] = [teil1[2]!, teil2[2]!];
    const part = (t: SbText) => ({ id: t.id, attempt: 1, answers: t.gaps.map((g, i) => (i < 3 ? g.answer : null)) });
    const good: Draft = { mode: 'pruefung', parts: [part(a), part(b)], elapsedSec: 90 };
    expect(s.draft(texts)).toBeNull();
    s.saveDraft(good);
    expect(s.draft(texts)).toEqual(good);
    const bad: unknown[] = [
      7, [], { ...good, mode: 'x' }, { ...good, elapsedSec: null }, { ...good, parts: [part(a)] },
      { ...good, parts: [{ ...part(a), id: 'weg' }, part(b)] },
      { ...good, parts: [{ ...part(a), answers: ['a'] }, part(b)] },
      { ...good, parts: [{ ...part(a), answers: part(a).answers.with(0, 'quatsch') }, part(b)] },
    ];
    for (const d of bad) {
      s.saveDraft(d as Draft);
      expect(s.draft(texts)).toBeNull();
    }
    s.clearDraft();
    expect([...m.data.keys()]).toEqual([]);
  });

  it('survives a damaged log', () => {
    const m = memory();
    m.data.set('gl:v1:trainer:sprachbausteine:texts', JSON.stringify({ a: 3, b: { attempts: 1, best: 2, last: 3 } }));
    expect(Object.keys(new SprachbausteineStore(m).log())).toEqual(['b']);
  });
});
