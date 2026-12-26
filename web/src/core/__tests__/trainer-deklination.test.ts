import { describe, it, expect } from 'vitest';
import { readTrainerFile } from '@core/content/trainer-files';
import type { Genus, Kasus } from '@core/engine/deklination';
import { cardProblems } from '@core/engine/trainer';
import {
  BEIDE, adjEnding, answerOf, buildCard, buildSteps, checkTyped, declineDet, declineIndef, inTrack, lemma, parseDeklination, summaryOf,
  type Track,
} from '@core/engine/trainers/deklination';

const patterns = parseDeklination(readTrainerFile('deklination/muster.txt'));
const all = patterns.flatMap(p => p.sentences.map((s, i) => ({ p, s, i })));
const byId = new Map(patterns.map(p => [p.id, p]));
const CASES: Kasus[] = ['nom', 'akk', 'dat', 'gen'];
const forms = (f: (k: Kasus) => string) => CASES.map(f).join(' ');

describe('declension beyond the shared tables', () => {
  it('declines article words', () => {
    expect(forms(k => declineDet('welcher', 'm', k))).toBe('welcher welchen welchem welches');
    expect(forms(k => declineDet('alle', 'p', k))).toBe('alle alle allen aller');
    expect(forms(k => declineDet('mehrere', 'p', k))).toBe('mehrere mehrere mehreren mehrerer');
    expect(forms(k => declineDet('das', 'n', k))).toBe('das das dem des');
    expect(forms(k => declineDet('eure', 'f', k))).toBe('eure eure eurer eurer');
    expect(declineDet('zwei', 'p', 'dat')).toBe('zwei');
  });
  it('knows which words the adjective follows', () => {
    const plural = (det: string) => forms(k => adjEnding(det, 'p', k));
    for (const det of ['die', 'alle', 'beide', 'keine', 'diese']) expect(plural(det), det).toBe('en en en en');
    for (const det of ['viele', 'einige', 'mehrere', 'zwei']) expect(plural(det), det).toBe('e e en er');
  });
  it('declines einer/keiner/meiner', () => {
    expect((['m', 'n', 'f'] as Genus[]).map(g => declineIndef('ein', g, 'nom'))).toEqual(['einer', 'eins', 'eine']);
    expect(declineIndef('mein', 'n', 'akk')).toBe('meins');
    expect(declineIndef('kein', 'm', 'dat')).toBe('keinem');
    expect(declineIndef('unser', 'n', 'nom')).toBe('unseres');
  });
});

describe('muster.txt', () => {
  it('has unique ids and at least 3 different sentences per pattern', () => {
    expect(byId.size).toBe(patterns.length);
    expect(patterns.length).toBeGreaterThan(90);
    for (const p of patterns) {
      expect(p.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(new Set(p.sentences.map(s => s.en)).size, p.id).toBe(p.sentences.length);
      expect(p.sentences.length, p.id).toBeGreaterThanOrEqual(3);
    }
  });
  it('uses the case each verb asks for', () => {
    const allowed = { akk: ['akk', 'nom'], dativ: ['dat', 'nom'], beide: ['dat', 'akk'] };
    for (const p of patterns) {
      if (!(p.kind in allowed)) continue;
      expect(BEIDE.includes(p.name), p.id).toBe(p.kind === 'beide');
      for (const s of p.sentences) expect(allowed[p.kind as keyof typeof allowed], p.id).toContain(s.kasus);
      if (p.kind === 'beide') expect(new Set(p.sentences.map(s => s.kasus)).size, p.id).toBe(2);
    }
  });
  it('names the verb or preposition behind every Dativ', () => {
    for (const { p, s } of all) if (s.kasus === 'dat' && s.type !== 'refl' && !p.rules.dat) expect(s.reason, p.id + s.before).toBeTruthy();
  });
  it('changes the noun where German does', () => {
    for (const { p, s } of all) {
      if (s.type !== 'noun') continue;
      if (s.genus === 'p' && s.kasus === 'dat') expect(s.nounForm, p.id).toMatch(/[ns]$/);
      if ((s.genus === 'm' || s.genus === 'n') && s.kasus === 'gen') expect(s.nounForm, p.id).toMatch(/[ns]$/);
      if (s.genus === 'm' && s.kasus !== 'nom' && /(e|ent|ant|ist|Herr|Nachbar|Mensch)$/.test(s.noun) && !/(Käse|Kaffee)$/.test(s.noun)) expect(s.nounForm, p.id).toMatch(/ns?$/);
      if (s.kasus === 'nom') expect(s.nounForm, p.id).toBe(s.noun);
    }
  });
  it('covers every mode', () => {
    for (const t of ['verben', 'adjektive', 'pronomen', 'genitiv'] as Track[]) expect(patterns.filter(inTrack(t)).length, t).toBeGreaterThan(9);
  });
});

describe('cards', () => {
  it('are clean for every sentence in both modes, whatever the shuffle', () => {
    const bad = all.flatMap(({ p, i }) => [0.01, 0.5, 0.99].flatMap(r => [buildCard(p, i, { rng: () => r }), buildCard(p, i, { formOnly: true, rng: () => r })].flatMap(cardProblems)));
    expect(bad).toEqual([]);
  });
  it('offer at least 3 forms', () => {
    for (const { p, s } of all) expect(buildSteps(p, s).at(-1)!.options.length, `${p.id} ${answerOf(s)}`).toBeGreaterThanOrEqual(3);
  });
  it('never offer the other number or a tolerated ending as wrong', () => {
    const options = (id: string, i: number) => Array.from({ length: 40 }, () => buildSteps(byId.get(id)!, byId.get(id)!.sentences[i]!).at(-1)!.options).flat();
    expect(options('fragen', 1)).not.toContain('die Verkäufer');
    expect(options('antworten', 1)).not.toContain('den Kunden');
    expect(options('adj-nomen', 2)).not.toContain('den Verletzten');
    expect(options('adj-alle', 1)).not.toContain('beide kleine Kinder');
    expect(options('gen-ohne-artikel', 3)).not.toContain('einiger alten Häuser');
  });
  it('do not show the summary or a label that names the case before the answer', () => {
    for (const { p, i } of all) {
      const c = buildCard(p, i);
      if (c.label) expect(['akk', 'dativ', 'beide'], p.id).toContain(p.kind);
      for (const t of [c.label ?? '', ...c.prompts, c.steps[0]!.hint ?? '']) expect(t, p.id).not.toMatch(/Nominativ|Akkusativ|Dativ|Genitiv/);
    }
  });
  it('ask case, gender, who shows the case, and form', () => {
    const kinds = (id: string, i = 0) => buildCard(byId.get(id)!, i).steps.map(s => s.kind);
    expect(kinds('adj-ein-akk')).toEqual(['kasus', 'genus', 'signal', 'form']);
    expect(kinds('akk-objekt')).toEqual(['kasus', 'genus', 'form']);
    expect(kinds('helfen')).toEqual(['kasus', 'form']); // Nachbar: no question about the gender
    expect(kinds('pron-ich')).toEqual(['kasus', 'form']);
    expect(kinds('kein', 1)).toEqual(['kasus', 'genus', 'form']); // Führerschein is no person on -in
    expect(buildCard(byId.get('helfen')!, 0, { formOnly: true }).steps.map(s => s.kind)).toEqual(['form']);
    expect(buildCard(byId.get('helfen')!, 0)).toMatchObject({
      prompts: Array(2).fill('Ich helfe _____ (mein- alt- Nachbar) beim Umzug.'),
      solved: 'Ich helfe **meinem alten Nachbarn** beim Umzug.',
      summary: 'helfen + Dativ',
    });
  });
  it('accept typed forms', () => {
    const at = (id: string, i: number) => byId.get(id)!.sentences[i]!;
    expect(checkTyped(at('akk-objekt', 0), 'meinen')).toBe(true);
    expect(checkTyped(at('akk-objekt', 0), 'Meinen Schlüssel ')).toBe(true);
    expect(checkTyped(at('helfen', 0), 'meinem alten')).toBe(false); // the noun changes too
    expect(checkTyped(at('gen-mn', 2), 'des Filmes')).toBe(true);
    expect(checkTyped(at('gen-mn', 2), 'des Film')).toBe(false);
    expect(checkTyped(at('einer', 1), 'eines')).toBe(true);
    expect(checkTyped(at('einer', 1), 'ein')).toBe(false);
  });
});

describe('parser', () => {
  const head = '# x | A2 | dativ | to x\n';
  it('reads the format', () => {
    const [p] = parseDeklination(`${head}! Tipp\n> dat Regel\nIch x [dat m ein teuer/teur Kunde/Kunden]. = I x.`);
    expect(p).toMatchObject({ id: 'x', note: 'Tipp', rules: { dat: 'Regel' } });
    expect(answerOf(p!.sentences[0]!)).toBe('einem teuren Kunden');
    expect(lemma(p!.sentences[0]!)).toBe('ein- teuer- Kunde');
    expect(summaryOf(p!)).toBe('x + Dativ');
  });
  it('rejects malformed input', () => {
    const bad: [string, RegExp][] = [
      ['# x | A2 | dativ', /4 Felder/], ['# x | A9 | dativ | y', /Niveau/], ['# x | A2 | foo | y', /Art/],
      ['Ich x [dat m der Mann]. = x', /Kopfzeile/], [`${head}Ich x den Mann. = x`, /Lücke/], [`${head}Ich x [dat m die Mann]. = x`, /Genus/],
      [`${head}Ich x [foo m der Mann]. = x`, /Kasus/], [`${head}Ich x [dat m Mann]. = x`, /deklinieren/], [`${head}Ich x [dat x foo]. = x`, /Pronomen/],
      [`${head}Ich x [dat m der alt]. = x`, /Nomen/], [`${head}Ich x [dat m *der Mann]. = x`, /ein, kein/], [`${head}> foo`, /Kasus/],
    ];
    for (const [text, re] of bad) expect(() => parseDeklination(text), text).toThrow(re);
  });
});
