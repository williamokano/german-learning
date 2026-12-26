import { describe, it, expect } from 'vitest';
import { readTrainerFile } from '@core/content/trainer-files';
import type { Genus, Kasus } from '@core/engine/deklination';
import { cardProblems, plain } from '@core/engine/trainer';
import {
  MODES, STEP_NAMES, bezugOf, buildCard, canJoin, compound, mainClause, parseRelativsaetze, relativePronoun,
} from '@core/engine/trainers/relativsaetze';

const patterns = parseRelativsaetze(readTrainerFile('relativsaetze/saetze.txt'));
const byId = new Map(patterns.map(p => [p.id, p]));
const all = patterns.flatMap(p => p.sentences.map((s, i) => ({ p, s, card: buildCard(p, i) })));
const joined = patterns.flatMap(p => p.sentences.filter(s => canJoin(p, s)).map((s, i) => ({ p, s, card: buildCard(p, i, { mode: 'satzbau' }) })));

describe('relative pronouns', () => {
  it('follow gender and case', () => {
    const row = (g: Genus) => (['nom', 'akk', 'dat', 'gen'] as Kasus[]).map(k => relativePronoun(g, k)).join(' ');
    expect((['m', 'f', 'n', 'p'] as Genus[]).map(row)).toEqual(['der den dem dessen', 'die die der deren', 'das das dem dessen', 'die die denen deren']);
  });
  it('builds wo-/da-compounds', () => {
    expect([compound('wo', 'über'), compound('wo', 'mit'), compound('da', 'an'), compound('da', 'für')]).toEqual(['worüber', 'womit', 'daran', 'dafür']);
  });
});

describe('saetze.txt', () => {
  it('has at least 3 different sentences per pattern', () => {
    expect(patterns.length).toBeGreaterThan(35);
    for (const p of patterns) expect(new Set(p.sentences.map(s => s.before + s.middle)).size, p.id).toBeGreaterThanOrEqual(3);
  });

  it('builds clean cards for every sentence in every mode', () => {
    const cards = [...all, ...joined, ...patterns.flatMap(p => p.sentences.map((_, i) => ({ card: buildCard(p, i, { mode: 'pronomen' }) })))];
    expect(cards.flatMap(x => cardProblems(x.card))).toEqual([]);
    for (const { card } of cards) for (const s of card.steps) expect(Object.keys(STEP_NAMES)).toContain(s.kind);
  });

  it('puts the clause between commas and marks no brackets', () => {
    for (const { card } of [...all, ...joined]) {
      expect(card.solved).toMatch(/, \*\*/);
      expect([card.solved, ...card.prompts].join(' ').replace(/_{5}/g, '')).not.toMatch(/[{}<>[\]|_/]/);
      expect(plain(card.solved)).toMatch(/[.?!]$/);
    }
  });

  it('shows 3–4 options and never offers welcher or a second right answer', () => {
    for (const { p, s, card } of all) for (const step of card.steps) {
      expect(step.options.length, p.id).toBeGreaterThanOrEqual(step.kind === 'bezug' ? 2 : 4);
      expect(step.options.join(' ')).not.toMatch(/welch/);
      for (const other of s.also) expect(step.options, p.id).not.toContain(other);
    }
    // "etwas, das" and "das Beste, das" are also used.
    for (const { s, p, card } of all.filter(x => x.p.kind === 'was')) {
      if (/\{(etwas|nichts|vieles|einiges|das \S+)\}/i.test(s.before)) {
        expect(card.steps[1]!.options, p.id).not.toContain('das');
        expect(card.steps[1]!.accept!('das')).toBe(true);
      }
    }
  });

  it('does not mark the Bezugswort while asking for it', () => {
    for (const { card } of all) card.steps.forEach((s, i) => { if (s.kind === 'bezug') expect(card.prompts[i]).not.toContain('**'); });
  });

  it('asks for the Bezugswort first when there is a rival noun', () => {
    const rivals = all.filter(x => x.s.before.includes('<'));
    expect(rivals.length).toBeGreaterThan(7);
    for (const { card } of rivals) expect(card.steps.map(s => s.kind)).toEqual(['bezug', 'genus', 'kasus', 'pronomen']);
  });

  it('never has an article after dessen/deren', () => {
    for (const { s, p } of all.filter(x => x.p.kind === 'gen')) expect(s.middle, p.id).not.toMatch(/^(der|die|das|den|dem|ein|eine|einen) /);
  });
});

describe('cards', () => {
  it('asks Genus → Kasus → Pronomen and explains the rule', () => {
    const c = buildCard(byId.get('dat-f')!, 0);
    expect(c.steps.map(s => s.answer)).toEqual(['feminin', 'Dativ', 'der']);
    expect(c.solved).toBe('Die Frau, **der** ich eben gedankt habe, hat meine Tasche gefunden.');
    expect(c.steps[2]!.why).toBe('Bezugswort: **die Frau** (feminin) · danken + Dativ → **der**.');
  });
  it('keeps the preposition in front of the pronoun', () => {
    const c = buildCard(byId.get('gen-praep')!, 0);
    expect(c.prompts[0]).toBe('**Der Freund**, mit _____ Auto wir gefahren sind, wollte kein Geld für das Benzin.');
    expect(c.solved).toContain('**mit dessen** Auto');
  });
  it('accepts welcher and the preposition when typed', () => {
    const step = buildCard(byId.get('praep-dat-p')!, 0).steps[2]!;
    for (const ok of ['denen', 'mit denen', 'welchen', ' Mit welchen']) expect(step.accept!(ok), ok).toBe(true);
    for (const bad of ['den', 'die', 'mit den', '']) expect(step.accept!(bad), bad).toBe(false);
    expect(buildCard(byId.get('wo-ort')!, 0).steps[1]!.accept!('in welcher')).toBe(true);
  });
  it('tells what was refers to', () => {
    const kinds = (id: string) => byId.get(id)!.sentences.map(s => bezugOf(byId.get(id)!, s));
    expect(new Set(kinds('was-das'))).toEqual(new Set(['pronomen']));
    expect(new Set(kinds('was-superlativ'))).toEqual(new Set(['adjektiv']));
    expect(new Set(kinds('was-satz'))).toEqual(new Set(['satz']));
    expect(new Set(kinds('das-nomen'))).toEqual(new Set(['nomen']));
  });
});

describe('joining two sentences', () => {
  it('splits separable verbs in the main clause only', () => {
    const p = byId.get('akk-p')!;
    const s = p.sentences.find(x => x.noun === 'Gäste')!;
    expect(mainClause(s, 'akk')).toBe('Ich hole sie morgen vom Bahnhof ab.');
    const card = joined.find(x => x.s === s)!.card;
    expect(card.prompts).toEqual(['Die Gäste kommen aus Polen. Ich hole sie morgen vom Bahnhof ab.']);
    expect(card.steps[0]!.answer).toBe('die ich morgen vom Bahnhof abhole');
    expect(card.steps[0]!.options).toEqual(expect.arrayContaining(['die ich hole morgen vom Bahnhof ab', 'die ich sie morgen vom Bahnhof abhole', 'denen ich morgen vom Bahnhof abhole']));
  });
  it('uses subject clauses only in the middle of the main clause', () => {
    expect(joined.length).toBeGreaterThan(30);
    for (const { p, card } of joined.filter(x => x.p.kind === 'nom')) expect(card.solved, p.id).toMatch(/\*\*, /);
  });
});

describe('modes and parser', () => {
  it('has something to practise in every mode', () => {
    for (const m of MODES) {
      const pool = m.filter ? patterns.filter(m.filter) : patterns;
      expect(pool.length, m.id).toBeGreaterThan(3);
      for (const p of pool) expect(() => buildCard(p, 7, { mode: m.id }), `${m.id} ${p.id}`).not.toThrow();
    }
  });
  it('rejects malformed input', () => {
    const parse = (kind: string, line: string) => () => parseRelativsaetze(`# x | ${kind} | A2\n${line}`);
    expect(parse('nom', 'Der Hund, [m Hund | | bellt], nervt. = x')).toThrow(/markiert/);
    expect(parse('nom', '{Der Hund} [m Hund | | bellt], nervt. = x')).toThrow(/Erwartet/);
    expect(parse('akk', '{Der Hund}, [m Hund | | ich sehe], nervt. = x')).toThrow(/Verb/);
    expect(parse('praep-akk', '{Der Hund}, [m Hund | mit | ich gehe], nervt. = x')).toThrow(/Kasus/);
    expect(parse('praep-akk', '{Der Hund}, [m Hund | auf | ich warte], nervt. = x')).toThrow(/Wechsel/);
    expect(parse('foo', '')).toThrow(/Kopfzeile/);
    expect(() => parseRelativsaetze('# a | nom | A2\n# a | nom | A2')).toThrow(/Doppelte/);
  });
});
