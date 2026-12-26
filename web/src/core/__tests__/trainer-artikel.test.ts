import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { parse as parseYaml } from 'yaml';
import { cardProblems, type TrainerCard } from '@core/engine/trainer';
import { contract } from '@core/engine/deklination';
import {
  ARTICLES, buildCard, checkTyped, formOf, isKind, parseArtikel, parseBedeutung, parseRegeln, parseWoerter, reasons, wrongPlurals,
  type Article, type ArtikelPattern,
} from '@core/engine/trainers/artikel';

const ROOT = resolve(__dirname, '../../../..');
const read = (f: string) => readFileSync(resolve(ROOT, 'TRAINER/artikel', f), 'utf8');
const patterns = parseArtikel({ regeln: read('regeln.txt'), woerter: read('woerter.txt'), bedeutung: read('bedeutung.txt') });
const byId = new Map(patterns.map(p => [p.id, p]));
const all = patterns.flatMap(p => p.sentences.map((s, i) => ({ p, s, i })));
const step = (c: TrainerCard, kind: string) => c.steps.find(s => s.kind === kind);
/** Same case and article word as a plain sentence of `p`, to test the computed forms. */
const cardOf = (id: string, i = 0) => buildCard(byId.get(id)!, i);

describe('content', () => {
  it('has unique ids, valid keys and enough sentences', () => {
    expect(byId.size).toBe(patterns.length);
    expect(patterns.filter(isKind('wort')).length).toBeGreaterThan(140);
    for (const p of patterns) {
      expect(p.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(p.sentences.length, p.id).toBeGreaterThanOrEqual(3);
      expect(new Set(p.sentences.map(s => s.before + s.after)).size, p.id).toBe(p.sentences.length);
    }
  });

  it('shows different nouns for each rule', () => {
    for (const p of patterns.filter(isKind('regel'))) expect(new Set(p.sentences.map(s => s.noun)).size, p.id).toBe(p.sentences.length);
  });

  it('explains every rule and offers wrong ones', () => {
    for (const p of patterns.filter(x => x.kind === 'regel' || x.kind === 'ausnahme')) {
      expect(p.why, p.id).toBeTruthy();
      for (const s of p.sentences) expect(reasons(p, s).wrong.length, p.id).toBeGreaterThanOrEqual(2);
    }
  });

  it('uses nouns that really have the ending their rule names', () => {
    for (const { p, s } of all) {
      if (p.kind === 'wort' || p.kind === 'bedeutung' || !p.article) continue;
      const endings = [...p.title.matchAll(/-([a-zäöü]+)/g)].map(m => m[1]!);
      if (endings.length && !p.title.startsWith('Verb')) expect(endings.some(e => s.noun.endsWith(e)), `${p.id} ${s.noun}`).toBe(true);
      if (p.title.startsWith('Ge-')) expect(s.noun, p.id).toMatch(/^Ge/);
    }
  });

  it('claims "no rule" only for words that no safe ending covers', () => {
    const safe = patterns.filter(p => p.kind === 'regel' && p.article && p.reliability !== 'meistens' && /^-/.test(p.title) && !/bei|Fremd/.test(p.title));
    for (const w of patterns.filter(isKind('wort'))) {
      if (w.why) continue; // Kuchen, Knie … say why the ending doesn't count
      for (const r of safe) for (const [, e] of r.title.matchAll(/-([a-zäöü]+)/g)) {
        expect(w.title.length > e!.length + 1 && w.title.endsWith(e!), `${w.title} endet auf -${e}`).toBe(false);
      }
    }
  });

  it('gives every meaning of a homonym at least two sentences', () => {
    for (const p of patterns.filter(isKind('bedeutung'))) for (const m of p.meanings) {
      expect(p.sentences.filter(s => s.article === m.article).length, `${m.article} ${p.title}`).toBeGreaterThanOrEqual(2);
    }
  });

  it('writes contractions in the gap, so "in dem" never stays uncontracted', () => {
    for (const { p, s } of all) {
      if (s.prep) expect(contract(s.prep, formOf(s)), `${p.id}: ${s.before}`).not.toContain(' ');
      else if (s.det === s.article) {
        const last = s.before.split(' ').at(-1)!.toLowerCase();
        if (['in', 'an', 'zu', 'von', 'bei'].includes(last)) {
          expect(contract(last, formOf(s)), `${p.id}: ${s.before} [${formOf(s)}] ${s.nounForm}`).toContain(' ');
        }
      }
    }
  });

  it('does not repeat the noun with its article or give the gender away by a pronoun after the gap', () => {
    for (const { p, s } of all) {
      const rest = `${s.before} ${s.after}`;
      expect(rest, p.id).not.toMatch(new RegExp(`(?<![A-Za-zÄÖÜäöüß])${s.noun}(?![a-zäöüß])`));
      expect(s.after, `${p.id}: ${s.after}`).not.toMatch(/^, (der|die|das|den|dem|er|es|sie) /);
    }
  });
});

describe('vocab.yml', () => {
  it('agrees on the gender of every noun taught in the course', () => {
    const course = new Map<string, Set<string>>();
    for (const level of ['A1', 'A2', 'B1', 'B2', 'C1']) for (const dir of readdirSync(resolve(ROOT, level))) {
      const file = resolve(ROOT, level, dir, 'vocab.yml');
      if (!existsSync(file)) continue;
      for (const e of (parseYaml(readFileSync(file, 'utf8')) as { entries: { de: string; pos: string; article?: Article }[] }).entries) {
        if (e.pos === 'noun' && e.article) course.set(e.de, (course.get(e.de) ?? new Set()).add(e.article));
      }
    }
    let shared = 0;
    const conflicts: string[] = [];
    for (const { p, s } of all) {
      const known = course.get(s.noun);
      if (!known || p.kind === 'bedeutung') continue;
      shared++;
      if (!known.has(s.article)) conflicts.push(`${s.article} ${s.noun}, vocab.yml: ${[...known]}`);
    }
    expect(shared).toBeGreaterThan(200);
    expect(conflicts).toEqual([]);
    // A homonym may be taught with one meaning only, but never with an article we don't list.
    for (const p of patterns.filter(isKind('bedeutung'))) for (const a of course.get(p.title) ?? []) expect(p.meanings.map(m => m.article), p.title).toContain(a);
  });
});

describe('cards', () => {
  const both = (p: ArtikelPattern, i: number) => [buildCard(p, i), buildCard(p, i, { articleOnly: true })];

  it('are clean for every sentence, in both modes', () => {
    expect(all.flatMap(({ p, i }) => both(p, i)).flatMap(cardProblems)).toEqual([]);
  });

  it('keep der, die, das in that order', () => {
    for (const { p, i } of all) expect(step(buildCard(p, i), 'genus')!.options).toEqual([...ARTICLES]);
  });

  it('do not reveal the rule before it is asked', () => {
    for (const { p, s, i } of all) {
      const c = buildCard(p, i);
      if (step(c, 'grund')) expect(step(c, 'genus')!.why, `${p.id} ${s.noun}`).toContain('nächste Frage');
      expect(step(buildCard(p, i, { articleOnly: true }), 'genus')!.why).not.toContain('nächste Frage');
    }
  });

  it('ask article, rule and form for rules; article, plural and form for words', () => {
    expect(cardOf('r-ung').steps.map(s => s.kind)).toEqual(['genus', 'grund', 'form']);
    expect(cardOf('w-loeffel')).toMatchObject({
      label: 'Löffel', prompts: Array(3).fill('Kann ich bitte noch _____ **Löffel** haben?'),
      solved: 'Kann ich bitte noch **einen Löffel** haben?', summary: 'der Löffel, die Löffel',
    });
    expect(cardOf('w-loeffel').steps.map(s => s.kind)).toEqual(['genus', 'plural', 'form']);
    expect(cardOf('w-milch').steps.map(s => s.kind)).toEqual(['genus', 'form']);
    expect(cardOf('b-see').enAlways).toBe(true);
  });

  it('names the broken rule for exceptions', () => {
    const g = step(cardOf('a-er-das'), 'grund')!;
    expect(g.answer).toBe('-er → meistens der');
    expect([...g.options].sort()).toEqual(['-er → meistens der', '-er → meistens die', 'keine Ausnahme: -er → meistens das']);
  });

  it('accepts typed forms with or without preposition and noun', () => {
    const s = byId.get('w-bett')!.sentences[0]!;
    for (const ok of ['das', 'ins', 'in das', 'ins Bett', ' INS bett ']) expect(checkTyped(s, ok), ok).toBe(true);
    for (const bad of ['dem', 'im', '']) expect(checkTyped(s, bad), bad).toBe(false);
  });

  it('builds plausible wrong plurals but never a valid one', () => {
    expect(wrongPlurals('Baum', 'Bäume', [])).toEqual(['Baume', 'Baumen', 'Bäumer', 'Baums', 'Baum']);
    expect(wrongPlurals('Garten', 'Gärten', [])).toEqual(['Garten', 'Gartens', 'Gartene']);
    expect(wrongPlurals('Balkon', 'Balkone', ['Balkons'])).not.toContain('Balkons');
    for (const p of patterns.filter(x => x.plural)) expect(wrongPlurals(p.title, p.plural!, p.otherPlurals).length, p.id).toBeGreaterThanOrEqual(2);
  });
});

describe('parser errors', () => {
  const word = (s: string) => () => parseWoerter(`# Tisch | der | A1 | Tische | table\n${s}`);
  const rule = (s: string) => () => parseRegeln(`# x | * | A1 | X | immer\n${s}`);
  it('rejects malformed input', () => {
    expect(word('Ich kaufe [akk die]. = x')).toThrow(/passt nicht/);
    expect(word('Ich kaufe [akk foo]. = x')).toThrow(/Artikelwort/);
    expect(word('Ich kaufe [gen der]. = x')).toThrow(/Kasus/);
    expect(word('Ich kaufe [akk der].')).toThrow(/Lücke/);
    expect(word('[akk der] kaufe ich. = x')).toThrow(/Satzanfang/);
    expect(rule('Ich kaufe [akk ein Tisch]. = x')).toThrow(/nicht eindeutig/);
    expect(rule('Ich kaufe [akk die]. = x')).toThrow(/Nomen fehlt/);
    expect(rule('Ich sehe [akk die Haustür<Tor]. = x')).toThrow(/endet nicht/);
    expect(() => parseRegeln('# x | der | A1 | X | selten')).toThrow(/immer/);
    expect(() => parseWoerter('# Tisch | der | A1')).toThrow(/5 Felder/);
    expect(() => parseWoerter('# Tisch | der | Z9 | - | table')).toThrow(/Niveau/);
    expect(() => parseWoerter('Ich kaufe [akk der]. = x')).toThrow(/Kopfzeile/);
    expect(() => parseBedeutung('# See | A2 | der = lake')).toThrow(/zwei/);
  });
});
