import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  BADGES,
  LEVELS,
  P_UNSEEN,
  coverage,
  dueIds,
  earnedBadges,
  examXp,
  isMastered,
  levelFor,
  longestRun,
  nextStat,
  boxOf,
  isDue,
  isProblem,
  pickEndless,
  selectForTest,
  ENDLESS_GAP,
  REVIEW_SHARE,
  readiness,
  bestStreak,
  streak,
  unseenIds,
  type BadgeContext,
  type QuestionStat,
} from '@core/engine/einbuergerung-learn';
import { BegriffSet, EbtQuestion, STATE_TOPIC, parseThemen } from '@core/content/einbuergerung';
import { EinbuergerungService, wordFromGlossary } from '@core/services/einbuergerung-service';
import type { StorageService } from '@core/services/storage';
import { isoDate } from '@core/engine/sm2';

const ROOT = resolve(__dirname, '../../../..');
const day = (iso: string, hour = 12) => new Date(`${iso}T${String(hour).padStart(2, '0')}:00:00`);

function fakeStorage(): StorageService {
  const store = new Map<string, unknown>();
  return {
    get: <T>(k: string) => (store.has(k) ? (store.get(k) as T) : null),
    set: <T>(k: string, v: T) => void store.set(k, structuredClone(v)),
    remove: (k: string) => void store.delete(k),
  };
}

describe('nextStat (Karteikasten)', () => {
  it('puts a question answered right the first time in Fach 1, due tomorrow', () => {
    expect(nextStat(undefined, true, day('2026-12-01'))).toMatchObject({ seen: 1, wrong: 0, lastCorrect: true, box: 1, dueAt: '2026-12-02' });
  });

  it('moves up one Fach per due right answer: 1 → 3 → 7 → 21 → 60 days', () => {
    let s = nextStat(undefined, true, day('2026-12-01'));
    const path: [string, number, string][] = [
      ['2026-12-02', 2, '2026-12-05'],
      ['2026-12-05', 3, '2026-12-12'],
      ['2026-12-12', 4, '2027-01-02'],
      ['2027-01-02', 5, '2027-03-03'],
      ['2027-03-03', 5, '2027-05-02'],
    ];
    for (const [when, box, due] of path) {
      s = nextStat(s, true, day(when));
      expect(s).toMatchObject({ box, dueAt: due });
    }
    expect(isMastered(s)).toBe(true);
  });

  it('counts as learned only from Fach 4 — right on 3 spaced days after Fach 1', () => {
    let s = nextStat(undefined, true, day('2026-12-01'));
    s = nextStat(s, true, day('2026-12-02'));
    s = nextStat(s, true, day('2026-12-05'));
    expect(isMastered(s)).toBe(false);
    s = nextStat(s, true, day('2026-12-12'));
    expect(isMastered(s)).toBe(true);
  });

  it('ignores a right answer before the due day (no early promotion)', () => {
    const a = nextStat(undefined, true, day('2026-12-01', 9));
    const b = nextStat(a, true, day('2026-12-01', 18));
    expect(b).toMatchObject({ seen: 2, box: 1, dueAt: '2026-12-02' });
  });

  it('sends a wrong answer back to the Lernfach, due at once, and counts a lapse', () => {
    let s = nextStat(undefined, true, day('2026-12-01'));
    s = nextStat(s, true, day('2026-12-02'));
    const miss = nextStat(s, false, day('2026-12-05'));
    expect(miss).toMatchObject({ wrong: 1, box: 0, lapses: 1, dueAt: '2026-12-05' });
    expect(isDue(miss, day('2026-12-05'))).toBe(true);
    // a first-time wrong answer is not a lapse
    expect(nextStat(undefined, false, day('2026-12-01'))).toMatchObject({ box: 0, lapses: 0 });
  });

  it('leaves the Lernfach only after 2 right answers in a row', () => {
    let s = nextStat(undefined, false, day('2026-12-01'));
    s = nextStat(s, true, day('2026-12-01'));
    expect(s).toMatchObject({ box: 0, streak: 1 });
    s = nextStat(s, false, day('2026-12-01'));
    expect(s).toMatchObject({ box: 0, streak: 0 });
    s = nextStat(s, true, day('2026-12-01'));
    s = nextStat(s, true, day('2026-12-01'));
    expect(s).toMatchObject({ box: 1, dueAt: '2026-12-02' });
  });

  it('flags a Problemfrage after 4 lapses', () => {
    let s = nextStat(undefined, true, day('2026-12-01'));
    for (let i = 0; i < 4; i++) {
      expect(isProblem(s)).toBe(false);
      s = nextStat(s, false, day('2026-12-02'));
      s = nextStat(nextStat(s, true, day('2026-12-02')), true, day('2026-12-02'));
    }
    expect(s.lapses).toBe(4);
    expect(isProblem(s)).toBe(true);
  });

  it('schedules nothing after the day before the exam', () => {
    let s = nextStat(undefined, true, day('2026-12-01'), '2026-12-10');
    s = nextStat(s, true, day('2026-12-02'), '2026-12-10');
    s = nextStat(s, true, day('2026-12-05'), '2026-12-10');
    expect(s).toMatchObject({ box: 3, dueAt: '2026-12-09' }); // +7 days would be 12-12
    // past exam: normal intervals again
    expect(nextStat(undefined, true, day('2026-12-20'), '2026-12-10')).toMatchObject({ dueAt: '2026-12-21' });
  });

  it('reads stats from the SM-2 era as boxes', () => {
    expect(boxOf({ seen: 3, wrong: 1, lastCorrect: false, reps: 0 })).toBe(0);
    expect(boxOf({ seen: 1, wrong: 0, lastCorrect: true, reps: 1 })).toBe(1);
    expect(boxOf({ seen: 4, wrong: 0, lastCorrect: true, reps: 3 })).toBe(3);
    expect(boxOf({ seen: 3, wrong: 1, lastCorrect: true })).toBe(1);
    const next = nextStat({ seen: 2, wrong: 0, lastCorrect: true, reps: 2, dueAt: '2026-12-01' } as QuestionStat, true, day('2026-12-01'));
    expect(next).toMatchObject({ seen: 3, box: 4 });
    expect(next).not.toHaveProperty('reps');
  });
});

describe('coverage / dueIds / unseenIds', () => {
  const now = day('2026-12-10');
  const stats: Record<string, QuestionStat> = {
    a: { seen: 4, wrong: 0, lastCorrect: true, box: 4, dueAt: '2026-12-30' },
    b: { seen: 1, wrong: 1, lastCorrect: false, box: 0, dueAt: '2026-12-08' },
    c: { seen: 1, wrong: 0, lastCorrect: true, box: 1, dueAt: '2026-12-10' },
    d: { seen: 2, wrong: 0, lastCorrect: true, box: 2, dueAt: '2026-12-09' },
    f: { seen: 9, wrong: 5, lastCorrect: true, box: 1, lapses: 4, dueAt: '2026-12-09' },
    x: { seen: 1, wrong: 1, lastCorrect: false, box: 0, dueAt: '2026-12-01' }, // outside the pool
  };
  const pool = ['a', 'b', 'c', 'd', 'e', 'f'];

  it('counts per box, learned, Lernfach, due and Problemfragen within the pool only', () => {
    expect(coverage(pool, stats, now)).toEqual({
      total: 6, seen: 5, mastered: 1, shaky: 1, due: 4, boxes: [1, 2, 1, 0, 1, 0], problems: 1,
    });
  });

  it('queues lowest Fach first, then most overdue', () => {
    expect(dueIds(pool, stats, now)).toEqual(['b', 'f', 'c', 'd']);
  });

  it('lists never-seen questions', () => {
    expect(unseenIds(pool, stats)).toEqual(['e']);
  });
});

describe('readiness', () => {
  const general = Array.from({ length: 300 }, (_, i) => String(i + 1));
  const state = Array.from({ length: 10 }, (_, i) => `BY-${i + 1}`);

  it('is pessimistic with no history', () => {
    const r = readiness(general, state, {});
    expect(r.basedOn).toBe(0);
    expect(r.expected).toBeCloseTo(33 * P_UNSEEN);
    expect(r.passChance).toBeLessThan(0.3);
  });

  it('is near-certain when everything was answered right repeatedly', () => {
    const stats = Object.fromEntries([...general, ...state].map(id => [id, { seen: 3, wrong: 0, lastCorrect: true, box: 4 }]));
    const r = readiness(general, state, stats);
    expect(r.basedOn).toBe(310);
    expect(r.passChance).toBeGreaterThan(0.999);
    expect(r.expected).toBeGreaterThan(29);
  });

  it('drops when the latest answers were wrong', () => {
    const stats = Object.fromEntries([...general, ...state].map(id => [id, { seen: 2, wrong: 2, lastCorrect: false }]));
    expect(readiness(general, state, stats).passChance).toBeLessThan(0.05);
  });
});

describe('XP, levels, streaks', () => {
  it('awards XP per answer plus bonuses for passing/acing the simulation', () => {
    expect(examXp({ correct: 20, answered: 33, total: 33, official: true, passed: true })).toBe(20 * 10 + 13 * 2 + 50);
    expect(examXp({ correct: 33, answered: 33, total: 33, official: true, passed: true })).toBe(330 + 50 + 100);
    expect(examXp({ correct: 10, answered: 10, total: 10, official: false, passed: true })).toBe(100);
    expect(examXp({ correct: 3, answered: 5, total: 30, official: false, passed: false })).toBe(34); // skipped earn nothing
  });

  it('maps XP to a level with progress to the next', () => {
    expect(levelFor(0)).toMatchObject({ level: 1, name: LEVELS[0].name, progress: 0 });
    expect(levelFor(275)).toMatchObject({ level: 2, floor: 150, next: 400, progress: 0.5 });
    expect(levelFor(1e6)).toMatchObject({ level: LEVELS.length, next: null, progress: 1 });
  });

  it('counts a streak ending today or yesterday, not older', () => {
    const d = (n: number) => ({ answered: n, correct: n, xp: 0 });
    const days = { '2026-12-07': d(5), '2026-12-08': d(3), '2026-12-09': d(1), '2026-12-05': d(9) };
    expect(streak(days, day('2026-12-09'))).toBe(3);
    expect(streak(days, day('2026-12-10'))).toBe(3); // today not practised yet
    expect(streak(days, day('2026-12-11'))).toBe(0);
    expect(bestStreak(days)).toBe(3);
    expect(bestStreak({ '2026-12-31': d(1), '2027-01-01': d(1) })).toBe(2);
  });

  it('finds the longest run of right answers', () => {
    expect(longestRun([true, true, false, true, true, true, false])).toBe(3);
    expect(longestRun([])).toBe(0);
  });
});

describe('badges', () => {
  const base: BadgeContext = {
    attempts: [], stats: {}, poolIds: ['1', '2', 'BY-1'], stateIds: ['BY-1'], topics: { t: ['1'] },
    bestStreak: 0, bestCombo: 0, wordsSaved: 0, perfectDrills: 0,
  };
  const ok: QuestionStat = { seen: 4, wrong: 0, lastCorrect: true, box: 4, dueAt: '2027-01-01' };

  it('earns nothing on a blank slate', () => {
    expect(earnedBadges(base)).toEqual([]);
  });

  it('earns test, coverage and mastery badges from the context', () => {
    const got = earnedBadges({
      ...base,
      attempts: [{ kind: 'official', total: 33, correct: 33, passed: true, durationSec: 500 }],
      stats: { '1': ok, 'BY-1': ok },
      bestStreak: 7,
      bestCombo: 12,
    });
    expect(got).toEqual(expect.arrayContaining(['erster-test', 'bestanden', 'perfekt', 'blitz', 'serie-3', 'serie-7', 'combo-10', 'halbzeit', 'mein-land', 'themen-profi']));
    expect(got).not.toContain('alles-gesehen');
    expect(got).not.toContain('meister');
  });

  it('has unique ids', () => {
    expect(new Set(BADGES.map(b => b.id)).size).toBe(BADGES.length);
  });
});

describe('EinbuergerungService — gamification + words', () => {
  const result = { total: 33, correct: 33, passMark: 17, passed: true, wrongIds: [] };

  it('logs XP per day and reports badges once', () => {
    const svc = new EinbuergerungService(fakeStorage());
    const { xp } = svc.record({ state: 'BY', kind: 'official', answeredIds: Array.from({ length: 33 }, (_, i) => String(i + 1)), result, durationSec: 900, combo: 33, now: day('2026-12-05') });
    expect(xp).toBe(480);
    expect(svc.totalXp()).toBe(480);
    expect(svc.days()['2026-12-05']).toEqual({ answered: 33, correct: 33, xp: 480 });
    expect(svc.game().bestCombo).toBe(33);

    const catalogue = { poolIds: ['1'], stateIds: [], topics: {} };
    const first = svc.syncBadges(catalogue);
    expect(first).toEqual(expect.arrayContaining(['erster-test', 'bestanden', 'perfekt', 'combo-33', 'alles-gesehen']));
    expect(svc.syncBadges(catalogue)).toEqual([]);
  });

  it('records drills and remembers perfect ones', () => {
    const svc = new EinbuergerungService(fakeStorage());
    expect(svc.recordDrill({ setId: 'gewalten', total: 6, correct: 5 })).toBe(25);
    expect(svc.game().perfectDrills).toEqual([]);
    svc.recordDrill({ setId: 'gewalten', total: 6, correct: 6 });
    svc.recordDrill({ setId: 'gewalten', total: 6, correct: 6 });
    expect(svc.game().perfectDrills).toEqual(['gewalten']);
  });

  it('turns glossary entries into dictionary-form words and toggles them', () => {
    expect(wordFromGlossary({ de: 'Steuern', en: 'taxes', note: 'die Steuer, -n' })).toMatchObject({ de: 'Steuer', article: 'die' });
    expect(wordFromGlossary({ de: 'gilt', en: 'applies', note: 'gelten' })).toMatchObject({ de: 'gelten', article: null });
    expect(wordFromGlossary({ de: 'Abgeordnete', en: 'MP', note: 'der/die Abgeordnete' })).toMatchObject({ de: 'Abgeordnete', article: null });
    expect(wordFromGlossary({ de: 'Wahlrecht', en: 'right to vote' })).toMatchObject({ de: 'Wahlrecht', article: null });

    const svc = new EinbuergerungService(fakeStorage());
    const g = { de: 'Steuern', en: 'taxes', note: 'die Steuer, -n' };
    expect(svc.toggleWord(g, '1')).toBe(true);
    expect(svc.hasWord(g)).toBe(true);
    expect(svc.words()).toHaveLength(1);
    expect(svc.toggleWord(g, '1')).toBe(false);
    expect(svc.words()).toEqual([]);
  });
});

describe('topic + Begriffe data', () => {
  const catalogue: EbtQuestion[] = JSON.parse(readFileSync(resolve(ROOT, 'EINBUERGERUNGSTEST/fragen.json'), 'utf8'));
  const ids = new Set(catalogue.map(q => q.id));

  it('tags every general question with exactly one topic', () => {
    const topics = parseThemen(readFileSync(resolve(ROOT, 'EINBUERGERUNGSTEST/themen.json'), 'utf8'));
    const tagged = topics.flatMap(t => t.ids);
    expect(tagged.sort()).toEqual(catalogue.filter(q => q.part === 'general').map(q => q.id).sort());
    expect(topics.find(t => t.id === STATE_TOPIC)?.ids).toEqual([]);
  });

  it('has valid drill sets that point at real catalogue questions', () => {
    const raw = JSON.parse(readFileSync(resolve(ROOT, 'EINBUERGERUNGSTEST/begriffe.json'), 'utf8'));
    const sets = raw.sets.map((s: unknown) => BegriffSet.parse(s));
    expect(sets.length).toBeGreaterThanOrEqual(10);
    expect(new Set(sets.map((s: BegriffSet) => s.id)).size).toBe(sets.length);
    for (const s of sets as BegriffSet[]) {
      for (const qid of s.questionIds) expect(ids.has(qid), `${s.id}: ${qid}`).toBe(true);
      for (const t of s.terms) expect(s.items.some(i => i.answer === t.de), `${s.id}: ${t.de} never asked`).toBe(true);
    }
  });
});

describe('EinbuergerungService — skipped questions', () => {
  it('leaves unanswered questions out of stats and the day log', () => {
    const svc = new EinbuergerungService(fakeStorage());
    svc.record({
      state: 'BE', kind: 'topic', answeredIds: ['1', '2'], durationSec: 30, now: day('2026-12-05'),
      result: { total: 10, correct: 1, passMark: 6, passed: false, wrongIds: ['2', '3', '4', '5', '6', '7', '8', '9', '10'] },
    });
    expect(Object.keys(svc.stats()).sort()).toEqual(['1', '2']);
    expect(svc.days()['2026-12-05']).toEqual({ answered: 2, correct: 1, xp: 12 });
    expect(svc.history()[0]).toMatchObject({ total: 10, correct: 1 });
  });
});

describe('pickEndless (free-for-all draw)', () => {
  const now = new Date('2026-12-06T10:00:00Z');
  const pool = Array.from({ length: 40 }, (_, i) => String(i + 1));
  const right: QuestionStat = { seen: 4, wrong: 0, lastCorrect: true, box: 4, dueAt: '2026-12-20' };
  const wrong: QuestionStat = { seen: 1, wrong: 1, lastCorrect: false, box: 0, dueAt: '2026-12-06' };
  let seed = 1;
  const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

  it('returns null for an empty pool and the only id for a pool of one', () => {
    expect(pickEndless([], {}, [], rng, now)).toBeNull();
    expect(pickEndless(['7'], {}, ['7'], rng, now)).toBe('7');
  });

  it('never repeats one of the last ENDLESS_GAP questions', () => {
    const recent = pool.slice(0, ENDLESS_GAP);
    for (let i = 0; i < 200; i++) expect(recent).not.toContain(pickEndless(pool, {}, recent, rng, now));
  });

  it('caps reviews at REVIEW_SHARE of the draws while unseen questions are left', () => {
    // 20 questions answered wrong, 20 never seen: the wrong ones must not crowd out the new ones.
    const stats: Record<string, QuestionStat> = Object.fromEntries(pool.slice(0, 20).map(id => [id, wrong]));
    const recent: string[] = [];
    for (let i = 0; i < 16; i++) recent.push(pickEndless(pool, stats, recent, rng, now)!);
    expect(recent.filter(id => stats[id]).length).toBe(16 * REVIEW_SHARE);
    expect(new Set(recent).size).toBe(16);
  });

  it('serves reviews in every slot once everything has been seen', () => {
    const stats: Record<string, QuestionStat> = Object.fromEntries(pool.map(id => [id, right]));
    stats['1'] = wrong;
    expect(pickEndless(pool, stats, [], rng, now)).toBe('1');
  });
});

describe('selectForTest (which questions a test asks)', () => {
  const now = new Date('2026-12-06T10:00:00Z');
  const pool = Array.from({ length: 300 }, (_, i) => String(i + 1));
  const wrong: QuestionStat = { seen: 1, wrong: 1, lastCorrect: false, box: 0, dueAt: '2026-12-06', lastAt: '2026-12-06' };
  const notDue = (lastAt: string): QuestionStat => ({ seen: 1, wrong: 0, lastCorrect: true, box: 1, dueAt: '2026-12-20', lastAt });
  let seed = 3;
  const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

  it('takes at most REVIEW_SHARE reviews and fills the rest with unseen questions', () => {
    const stats: Record<string, QuestionStat> = Object.fromEntries(pool.slice(0, 100).map(id => [id, wrong]));
    const picked = selectForTest(pool, stats, 30, rng, now);
    expect(new Set(picked).size).toBe(30);
    expect(picked.filter(id => stats[id]).length).toBe(Math.round(30 * REVIEW_SHARE));
  });

  it('covers the whole pool in pool / n tests when every answer is right', () => {
    const stats: Record<string, QuestionStat> = {};
    const seen = new Set<string>();
    for (let t = 0; t < 10; t++) {
      for (const id of selectForTest(pool, stats, 30, rng, now)) {
        seen.add(id);
        stats[id] = notDue('2026-12-06');
      }
    }
    expect(seen.size).toBe(300);
  });

  it('without unseen questions: due ones first, then the least recently answered', () => {
    const ids = ['a', 'b', 'c', 'd'];
    const stats = { a: wrong, b: notDue('2026-12-05'), c: notDue('2026-11-01'), d: notDue('2026-12-04') };
    expect(selectForTest(ids, stats, 2, rng, now).sort()).toEqual(['a', 'c']);
  });
});

describe('EinbuergerungService — Karteikasten rounds', () => {
  it('saves each answer at once and does not re-apply them when the round is recorded', () => {
    const svc = new EinbuergerungService(fakeStorage());
    const now = day('2026-12-06');
    svc.answer('7', false, now);
    svc.answer('7', true, now);
    svc.answer('7', true, now);
    expect(svc.stats()['7']).toMatchObject({ seen: 3, wrong: 1, box: 1 });
    const { attempt, xp } = svc.record({
      state: 'BY', kind: 'kasten', answeredIds: ['7', '7', '7'], statsSaved: true, now,
      result: { total: 3, correct: 2, passMark: 2, passed: true, wrongIds: ['7'] }, durationSec: 30,
    });
    expect(svc.stats()['7']).toMatchObject({ seen: 3, wrong: 1, box: 1 });
    expect(xp).toBe(2 * 10 + 2);
    expect(attempt.wrongIds).toEqual(['7']);
    expect(svc.days()[isoDate(now)]).toMatchObject({ answered: 3, correct: 2 });
  });

  it('caps intervals at the stored exam date', () => {
    const svc = new EinbuergerungService(fakeStorage());
    svc.setPrefs({ examDate: '2026-12-10' });
    svc.answer('9', true, day('2026-12-06'));
    expect(svc.stats()['9']!.dueAt).toBe('2026-12-07');
    svc.answer('9', true, day('2026-12-07'));
    expect(svc.stats()['9']).toMatchObject({ box: 2, dueAt: '2026-12-09' }); // +3 days would be exam day
  });
});
