import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { EbtHelp, EbtQuestion, STATE_CODES, explanationHtml, segmentTerms, type StateCode } from '@core/content/einbuergerung';
import {
  MAX_QUESTIONS,
  OFFICIAL,
  buildExam,
  buildRetry,
  composition,
  passMark,
  scoreExam,
} from '@core/engine/einbuergerung';
import { EinbuergerungService, HISTORY_LIMIT } from '@core/services/einbuergerung-service';
import type { StorageService } from '@core/services/storage';

const ROOT = resolve(__dirname, '../../../..');
const raw: unknown[] = JSON.parse(readFileSync(resolve(ROOT, 'EINBUERGERUNGSTEST/fragen.json'), 'utf8'));
const catalogue: EbtQuestion[] = raw.map(q => EbtQuestion.parse(q));
const byId = new Map(catalogue.map(q => [q.id, q]));

/** Deterministic RNG (mulberry32) so draws are reproducible. */
function seeded(seed: number): () => number {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function fakeStorage(): StorageService {
  const store = new Map<string, unknown>();
  return {
    get: <T>(k: string) => (store.has(k) ? (store.get(k) as T) : null),
    set: <T>(k: string, v: T) => void store.set(k, structuredClone(v)),
    remove: (k: string) => void store.delete(k),
  };
}

describe('Einbürgerungstest catalogue (fragen.json)', () => {
  it('has 300 general questions numbered 1–300', () => {
    const general = catalogue.filter(q => q.part === 'general');
    expect(general.map(q => q.id)).toEqual(Array.from({ length: 300 }, (_, i) => String(i + 1)));
  });

  it('has exactly 10 questions for each of the 16 Bundesländer', () => {
    for (const code of STATE_CODES) {
      const ids = catalogue.filter(q => q.state === code).map(q => q.id);
      expect(ids, code).toEqual(Array.from({ length: 10 }, (_, i) => `${code}-${i + 1}`));
    }
  });

  it('has unique ids and four distinct options per question', () => {
    expect(byId.size).toBe(catalogue.length);
    for (const q of catalogue) expect(new Set(q.options).size, q.id).toBe(4);
  });

  it('ships every referenced image', () => {
    for (const q of catalogue) {
      for (const img of q.images ?? []) {
        expect(existsSync(resolve(ROOT, 'web/public/einbuergerungstest', img)), `${q.id}: ${img}`).toBe(true);
      }
    }
  });

  it('spot-checks known answers (incl. the hand overrides in join.py)', () => {
    const answerOf = (id: string) => byId.get(id)!.options[byId.get(id)!.answer];
    expect(answerOf('6')).toBe('Grundgesetz');
    expect(answerOf('14')).toBe('meine Meinung im Internet äußern kann.');
    expect(answerOf('199')).toBe('das Ministerium für Staatssicherheit.');
    expect(answerOf('BE-7')).toBe('Berlin');
    expect(answerOf('MV-10')).toBe('Außenministerin/Außenminister');
  });
});

describe('English help (fragen.en.json)', () => {
  const en: Record<string, unknown> = JSON.parse(readFileSync(resolve(ROOT, 'EINBUERGERUNGSTEST/fragen.en.json'), 'utf8'));

  it('covers exactly the catalogue ids', () => {
    expect(Object.keys(en).sort()).toEqual([...byId.keys()].sort());
  });

  it('parses, and every glossary term appears verbatim in the German text', () => {
    for (const [id, raw] of Object.entries(en)) {
      const help = EbtHelp.parse(raw);
      const q = byId.get(id)!;
      const german = [q.question, ...q.options].join(' ');
      for (const g of help.glossary) expect(german.includes(g.de), `${id}: ${g.de}`).toBe(true);
      if (q.imageMode === 'options') expect(help.options).toEqual(['Picture 1', 'Picture 2', 'Picture 3', 'Picture 4']);
    }
  });
});

describe('composition / passMark', () => {
  it('follows the official 30 + 3 split for 33 questions, pass at 17', () => {
    expect(composition(33)).toEqual({ general: 30, state: 3 });
    expect(passMark(33)).toBe(OFFICIAL.passMark);
  });

  it('scales the state share for other lengths and caps at the pools', () => {
    expect(composition(10)).toEqual({ general: 9, state: 1 });
    expect(composition(3)).toEqual({ general: 3, state: 0 });
    expect(composition(MAX_QUESTIONS)).toEqual({ general: 300, state: 10 });
    expect(composition(9999)).toEqual({ general: 300, state: 10 });
    expect(composition(0)).toEqual({ general: 1, state: 0 });
  });

  it('keeps the 17/33 share for custom lengths', () => {
    expect(passMark(10)).toBe(6);
    expect(passMark(66)).toBe(34);
  });
});

describe('buildExam', () => {
  it('draws 30 general + 3 questions of the chosen state, no duplicates', () => {
    const exam = buildExam(catalogue, 'BY', 33, seeded(1));
    const qs = exam.map(e => byId.get(e.id)!);
    expect(exam).toHaveLength(33);
    expect(new Set(exam.map(e => e.id)).size).toBe(33);
    expect(qs.filter(q => q.part === 'general')).toHaveLength(30);
    expect(qs.filter(q => q.part === 'state').every(q => q.state === 'BY')).toBe(true);
    expect(qs.filter(q => q.part === 'state')).toHaveLength(3);
  });

  it('gives every item a permutation of the four options', () => {
    for (const item of buildExam(catalogue, 'HH', 33, seeded(2))) {
      expect([...item.order].sort()).toEqual([0, 1, 2, 3]);
    }
  });

  it('reshuffles option order between draws', () => {
    const all = (seed: number) => buildExam(catalogue, 'NW', MAX_QUESTIONS, seeded(seed));
    const a = new Map(all(3).map(e => [e.id, e.order.join()]));
    const b = all(4);
    const changed = b.filter(e => a.get(e.id) !== e.order.join()).length;
    // 24 permutations → ~96% of questions should land in a different order
    expect(changed / b.length).toBeGreaterThan(0.85);
  });

  it('can cover the whole pool for one state', () => {
    const state: StateCode = 'SL';
    const exam = buildExam(catalogue, state, MAX_QUESTIONS, seeded(5));
    expect(exam).toHaveLength(310);
  });

  it('buildRetry re-asks exactly the given ids', () => {
    const retry = buildRetry(catalogue, ['1', 'BW-3', '42'], seeded(6));
    expect(retry.map(e => e.id).sort()).toEqual(['1', '42', 'BW-3']);
  });
});

describe('scoreExam', () => {
  const items = buildExam(catalogue, 'BE', 33, seeded(7));

  it('passes with 17 correct, fails with 16', () => {
    const answers = items.map((it, i) => (i < 17 ? byId.get(it.id)!.answer : (byId.get(it.id)!.answer + 1) % 4));
    const r = scoreExam(items, answers, byId);
    expect(r).toMatchObject({ total: 33, correct: 17, passMark: 17, passed: true });
    expect(r.wrongIds).toEqual(items.slice(17).map(e => e.id));

    answers[0] = (answers[0]! + 1) % 4;
    expect(scoreExam(items, answers, byId)).toMatchObject({ correct: 16, passed: false });
  });

  it('counts unanswered questions as wrong', () => {
    const r = scoreExam(items, items.map(() => null), byId);
    expect(r.correct).toBe(0);
    expect(r.wrongIds).toHaveLength(33);
  });
});

describe('EinbuergerungService', () => {
  const result = { total: 3, correct: 2, passMark: 2, passed: true, wrongIds: ['5'] };

  it('records attempts and per-question stats', () => {
    const svc = new EinbuergerungService(fakeStorage());
    svc.record({ state: 'BW', kind: 'custom', answeredIds: ['1', '5', 'BW-2'], result, durationSec: 61.4, now: new Date('2026-12-05T10:00:00Z') });
    expect(svc.history()).toEqual([
      { at: '2026-12-05T10:00:00.000Z', state: 'BW', kind: 'custom', total: 3, correct: 2, passMark: 2, passed: true, durationSec: 61, wrongIds: ['5'] },
    ]);
    expect(svc.stats()['5']).toMatchObject({ seen: 1, wrong: 1, lastCorrect: false, box: 0 });
    expect(svc.stats()['1']).toMatchObject({ seen: 1, wrong: 0, box: 1 });
    expect(svc.weakIds()).toEqual(['5']);

    // it leaves the Lernfach after 2 right answers in a row, keeping the count
    const once = { ...result, total: 1, correct: 1, wrongIds: [] };
    svc.record({ state: 'BW', kind: 'retry', answeredIds: ['5'], result: once, durationSec: 5, now: new Date('2026-12-06T10:00:00Z') });
    expect(svc.weakIds()).toEqual(['5']);
    svc.record({ state: 'BW', kind: 'retry', answeredIds: ['5'], result: once, durationSec: 5, now: new Date('2026-12-06T10:05:00Z') });
    expect(svc.stats()['5']).toMatchObject({ seen: 3, wrong: 1, lastCorrect: true, box: 1 });
    expect(svc.weakIds()).toEqual([]);
  });

  it(`keeps only the last ${HISTORY_LIMIT} attempts`, () => {
    const svc = new EinbuergerungService(fakeStorage());
    for (let i = 0; i < HISTORY_LIMIT + 5; i++) svc.record({ state: 'BW', kind: 'official', answeredIds: [], result, durationSec: i });
    expect(svc.history()).toHaveLength(HISTORY_LIMIT);
    expect(svc.history()[0].durationSec).toBe(5);
  });

  it('sanitises stored prefs', () => {
    const storage = fakeStorage();
    storage.set('gl:v1:einbuergerung:prefs', { state: 'XX', count: -3, feedback: 'nope' });
    expect(new EinbuergerungService(storage).prefs()).toEqual({ state: null, count: 33, feedback: 'end', dailyGoal: 20, examDate: null, selection: 'smart' });
    const svc = new EinbuergerungService(storage);
    svc.setPrefs({ state: 'TH', count: 50, feedback: 'instant' });
    expect(svc.prefs()).toEqual({ state: 'TH', count: 50, feedback: 'instant', dailyGoal: 20, examDate: null, selection: 'smart' });
    svc.setPrefs({ dailyGoal: 33 });
    expect(svc.prefs().dailyGoal).toBe(33);
    svc.setPrefs({ dailyGoal: 7 });
    expect(svc.prefs().dailyGoal).toBe(20);
    svc.setPrefs({ examDate: '2027-02-15' });
    expect(svc.prefs().examDate).toBe('2027-02-15');
    svc.setPrefs({ examDate: 'soon' as unknown as string });
    expect(svc.prefs().examDate).toBeNull();
    svc.setPrefs({ selection: 'random' });
    expect(svc.prefs().selection).toBe('random');
    svc.setPrefs({ selection: 'nope' as unknown as 'random' });
    expect(svc.prefs().selection).toBe('smart');
  });
});

describe('segmentTerms', () => {
  const g = (de: string) => ({ de, en: de.toUpperCase() });

  it('splits text around glossary terms, preferring the longest overlap', () => {
    const segs = segmentTerms('Die Judikative und die Exekutive', [g('Judikative'), g('Exekutive'), g('Die Judikative')]);
    expect(segs.map(s => [s.text, s.term?.de ?? null])).toEqual([
      ['Die Judikative', 'Die Judikative'],
      [' und die ', null],
      ['Exekutive', 'Exekutive'],
    ]);
  });

  it('marks every occurrence and leaves text without terms intact', () => {
    expect(segmentTerms('a Wahl b Wahl', [g('Wahl')]).filter(s => s.term)).toHaveLength(2);
    expect(segmentTerms('nichts', [])).toEqual([{ text: 'nichts' }]);
    expect(segmentTerms('', [g('x')])).toEqual([]);
  });
});

describe('explanationHtml', () => {
  it('escapes HTML and renders **bold**', () => {
    expect(explanationHtml('Judges belong to the **Judikative** <script>'))
      .toBe('Judges belong to the <strong>Judikative</strong> &lt;script&gt;');
  });
});
