import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PraepPattern, parseMuster } from '@core/content/praepositionen';
import { adjectiveEnding, contract, declineDeterminer, declinePhrase, type Genus, type Kasus } from '@core/engine/deklination';
import {
  NUR_AKKUSATIV, NUR_DATIV, NUR_GENITIV, WECHSEL,
  baseForm, buildCard, buildSteps, checkTypedForm, inTrack, solvedSentence,
} from '@core/engine/praepositionen';
import { MIN_NEW, SESSION_SIZE, buildSession, cardProblems, upToLevel } from '@core/engine/trainer';
import { nextStat, type QuestionStat } from '@core/engine/einbuergerung-learn';
import { TrainerService } from '@core/services/trainer-service';
import type { StorageService } from '@core/services/storage';

const patterns = parseMuster(readFileSync(resolve(__dirname, '../../../../PRAEPOSITIONEN/muster.txt'), 'utf8'));
const byId = new Map(patterns.map(p => [p.id, p]));
const CASES: Kasus[] = ['nom', 'akk', 'dat', 'gen'];
const row = (f: (g: Genus, k: Kasus) => string, g: Genus) => CASES.map(k => f(g, k)).join(' ');

function memory(): StorageService {
  const m = new Map<string, string>();
  return {
    get: (k: string) => (m.has(k) ? JSON.parse(m.get(k)!) : null),
    set: (k: string, v: unknown) => void m.set(k, JSON.stringify(v)),
    remove: (k: string) => void m.delete(k),
  } as StorageService;
}

describe('declension tables', () => {
  it('declines der-words', () => {
    expect((['m', 'f', 'n', 'p'] as Genus[]).map(g => row((x, k) => declineDeterminer('der', x, k), g))).toEqual([
      'der den dem des', 'die die der der', 'das das dem des', 'die die den der',
    ]);
    expect(row((g, k) => declineDeterminer('dieser', g, k), 'm')).toBe('dieser diesen diesem dieses');
    expect(row((g, k) => declineDeterminer('viele', g, k), 'p')).toBe('viele viele vielen vieler');
  });
  it('declines ein-words', () => {
    expect((['m', 'f', 'n', 'p'] as Genus[]).map(g => row((x, k) => declineDeterminer('mein', x, k), g))).toEqual([
      'mein meinen meinem meines', 'meine meine meiner meiner', 'mein mein meinem meines', 'meine meine meinen meiner',
    ]);
    expect(row((g, k) => declineDeterminer('euer', g, k), 'm')).toBe('euer euren eurem eures');
  });
  it('declines adjectives: weak, mixed, strong', () => {
    const table = (det: string | null) => (['m', 'f', 'n', 'p'] as Genus[]).map(g => row((x, k) => adjectiveEnding(det, x, k), g));
    expect(table('der')).toEqual(['e en en en', 'e e en en', 'e e en en', 'en en en en']);
    expect(table('mein')).toEqual(['er en en en', 'e e en en', 'es es en en', 'en en en en']);
    expect(table(null)).toEqual(['er en em en', 'e e er er', 'es es em en', 'e e en er']);
    expect(declinePhrase('mein', 'neu', 'm', 'akk')).toBe('meinen neuen');
  });
  it('contracts only where German does', () => {
    expect(contract('in', 'dem neuen')).toBe('im neuen');
    expect(contract('zu', 'der')).toBe('zur');
    expect(contract('auf', 'dem')).toBe('auf dem');
    expect(contract('in', 'den')).toBe('in den');
    expect(contract('an', 'dem')).toBe('am');
  });
});

describe('muster.txt', () => {
  it('is valid, with unique ids', () => {
    for (const p of patterns) expect(() => PraepPattern.parse(p), p.id).not.toThrow();
    expect(byId.size).toBe(patterns.length);
    expect(patterns.length).toBeGreaterThan(140);
    expect(byId.has('sich-freuen-auf') && byId.has('leiden-unter') && byId.has('nach')).toBe(true);
  });

  it('uses the only possible case for one-case prepositions', () => {
    const fixed: [string[], string][] = [[NUR_DATIV, 'dat'], [NUR_AKKUSATIV, 'akk'], [NUR_GENITIV, 'gen']];
    for (const p of patterns) {
      if (p.kind === 'wechsel') {
        expect(p.kasus, p.id).toBe(p.frage === 'wohin' ? 'akk' : 'dat');
        for (const s of p.sentences) expect(WECHSEL, p.id).toContain(s.prep);
      } else if (!WECHSEL.includes(p.prep!)) {
        const match = fixed.find(([preps]) => preps.includes(p.prep!));
        expect(match?.[1], p.id).toBe(p.kasus);
      }
    }
  });

  it('never puts a pronoun after a Genitiv preposition', () => {
    for (const p of patterns.filter(x => x.kasus === 'gen')) expect(p.sentences.every(s => s.genus !== 'x'), p.id).toBe(true);
  });

  it('marks dative plural nouns with -n (unless they end in -n/-s)', () => {
    for (const p of patterns.filter(x => x.kasus === 'dat')) {
      for (const s of p.sentences.filter(x => x.genus === 'p')) expect(s.nounForm, p.id).toMatch(/[ns]$/);
    }
  });

  it('marks masculine/neuter genitive nouns with -s or -n', () => {
    for (const p of patterns.filter(x => x.kasus === 'gen')) {
      for (const s of p.sentences.filter(x => x.genus === 'm' || x.genus === 'n')) expect(s.nounForm, p.id).toMatch(/[ns]$/);
    }
  });

  it('gives every step 3–4 distinct options with the answer once', () => {
    for (const p of patterns) for (const s of p.sentences) for (const step of buildSteps(p, s)) {
      expect(new Set(step.options).size, `${p.id} ${step.options}`).toBe(step.options.length);
      expect(step.options.length, `${p.id} ${step.options}`).toBeGreaterThanOrEqual(3);
      expect(step.options.filter(o => o === step.answer), p.id).toHaveLength(1);
    }
  });
});

describe('sentences', () => {
  it('builds natural solved sentences', () => {
    const w = byId.get('warten-auf')!;
    expect(solvedSentence(w.sentences[2]!, 'akk')).toBe('Sie wartet vor dem Kino auf ihren neuen Freund.');
    expect(solvedSentence(byId.get('zu')!.sentences[1]!, 'dat')).toBe('Wie komme ich zur Post?');
    expect(baseForm(w.sentences[2]!)).toBe('ihr neuer Freund');
  });
  it('accepts typed answers with or without preposition, noun and contraction', () => {
    const s = byId.get('in-wo')!.sentences[0]!;
    for (const ok of ['dem', 'in dem', 'im', 'im Park', ' In dem park ']) expect(checkTypedForm(s, 'dat', ok), ok).toBe(true);
    for (const bad of ['den', 'ins', 'in den', '']) expect(checkTypedForm(s, 'dat', bad), bad).toBe(false);
  });
  it('asks Wo/Wohin for Wechselpräpositionen and only the form in declension mode', () => {
    const p = byId.get('legen')!;
    expect(buildSteps(p, p.sentences[0]!).map(s => s.kind)).toEqual(['frage', 'kasus', 'form']);
    expect(buildSteps(p, p.sentences[0]!, { formOnly: true }).map(s => s.kind)).toEqual(['form']);
  });
  it('builds clean cards for every sentence, in both modes', () => {
    const bad = patterns.flatMap(p => p.sentences.flatMap((_, i) => [buildCard(p, i), buildCard(p, i, { formOnly: true })].flatMap(cardProblems)));
    expect(bad).toEqual([]);
    const later = 'Ich warte **auf** _____ Bus schon seit zehn Minuten.';
    expect(buildCard(byId.get('warten-auf')!, 0)).toMatchObject({
      prompts: ['Ich warte ___ _____ Bus schon seit zehn Minuten.', later, later],
      solved: 'Ich warte **auf den Bus** schon seit zehn Minuten.',
      summary: 'warten auf + Akkusativ',
    });
  });
  it('rejects malformed input', () => {
    const head = '# x | auf | akk | A2 | verb | x | an in um\n';
    expect(() => parseMuster(`${head}Ich warte [m die Bus]. = x`)).toThrow(/Genus/);
    expect(() => parseMuster(`${head}Ich warte [m Bus]. = x`)).toThrow(/deklinieren/);
    expect(() => parseMuster(`${head}Ich warte.`)).toThrow();
  });
});

describe('sessions', () => {
  const now = new Date('2026-12-26T10:00:00');
  it('starts with the easiest patterns and filters by track and level', () => {
    const pool = upToLevel(patterns, 'A2');
    expect(pool.every(p => p.level <= 'A2')).toBe(true);
    const ids = buildSession(pool, {}, Math.random, now);
    expect(ids).toHaveLength(SESSION_SIZE);
    for (const p of pool.filter(x => x.level === 'A1')) expect(ids).toContain(p.id);
    expect(patterns.filter(inTrack('wechsel')).every(p => p.kind === 'wechsel')).toBe(true);
  });
  it('keeps room for new patterns however many reviews are due', () => {
    const pool = upToLevel(patterns, 'B2');
    const stats: Record<string, QuestionStat> = {};
    for (const p of pool.slice(0, 60)) stats[p.id] = nextStat(undefined, false, now);
    const ids = buildSession(pool, stats, Math.random, now);
    expect(ids.filter(id => !stats[id])).toHaveLength(MIN_NEW);
  });
  it('rotates sentences', () => {
    const p = byId.get('warten-auf')!;
    expect(buildCard(p, 0).en).toBe(p.sentences[0]!.en);
    expect(buildCard(p, 1).en).toBe(p.sentences[1]!.en);
    expect(buildCard(p, p.sentences.length).en).toBe(p.sentences[0]!.en);
  });
});

describe('TrainerService', () => {
  const now = new Date('2026-12-26T10:00:00');
  it('counts each step, but the pattern only when all steps were right', () => {
    const s = new TrainerService(memory(), 'praepositionen');
    const stat = s.answer('warten-auf', [{ kind: 'prep', ok: true }, { kind: 'kasus', ok: false }, { kind: 'form', ok: true }], { now });
    expect(stat).toMatchObject({ box: 0, lastCorrect: false });
    expect(s.steps()).toMatchObject({ prep: { right: 1, total: 1 }, kasus: { right: 0, total: 1 }, form: { right: 1, total: 1 } });
    expect(s.days()['2026-12-26']).toMatchObject({ answered: 1, correct: 0 });
  });
  it('leaves the Karteikasten alone in declension practice', () => {
    const s = new TrainerService(memory(), 'praepositionen');
    s.answer('warten-auf', [{ kind: 'form', ok: false }], { schedule: false, now });
    expect(s.stats()).toEqual({});
    expect(s.steps().form!.total).toBe(1);
  });
  it('falls back to defaults on broken prefs', () => {
    const m = memory();
    m.set('gl:v1:praepositionen:prefs', { level: 'Z9', dailyGoal: 7 });
    expect(new TrainerService(m, 'praepositionen').prefs()).toEqual({ level: 'B1', input: 'choice', dailyGoal: 20 });
  });
});
