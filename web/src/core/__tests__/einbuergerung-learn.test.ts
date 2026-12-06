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
  pickEndless,
  ENDLESS_GAP,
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

describe('nextStat (spaced repetition per question)', () => {
  it('schedules a right answer for tomorrow, then 6 days later', () => {
    const a = nextStat(undefined, true, day('2026-12-01'));
    expect(a).toMatchObject({ seen: 1, wrong: 0, lastCorrect: true, reps: 1, dueAt: '2026-12-02' });
    const b = nextStat(a, true, day('2026-12-02'));
    expect(b).toMatchObject({ seen: 2, reps: 2, dueAt: '2026-12-08' });
    expect(isMastered(b)).toBe(true);
  });

  it('brings a wrong answer back tomorrow and resets mastery', () => {
    const mastered = nextStat(nextStat(undefined, true, day('2026-12-01')), true, day('2026-12-02'));
    const miss = nextStat(mastered, false, day('2026-12-08'));
    expect(miss).toMatchObject({ wrong: 1, lastCorrect: false, reps: 0, dueAt: '2026-12-09' });
    expect(isMastered(miss)).toBe(false);
  });

  it('does not advance the schedule for a second right answer on the same day', () => {
    const a = nextStat(undefined, true, day('2026-12-01', 9));
    const b = nextStat(a, true, day('2026-12-01', 18));
    expect(b).toMatchObject({ seen: 2, reps: 1, dueAt: '2026-12-02' });
  });

  it('upgrades stats written before scheduling existed', () => {
    const legacy: QuestionStat = { seen: 3, wrong: 1, lastCorrect: true };
    expect(nextStat(legacy, true, day('2026-12-01'))).toMatchObject({ seen: 4, wrong: 1, reps: 1, dueAt: '2026-12-02' });
  });
});

describe('coverage / dueIds / unseenIds', () => {
  const now = day('2026-12-10');
  const stats: Record<string, QuestionStat> = {
    a: { seen: 2, wrong: 0, lastCorrect: true, reps: 2, dueAt: '2026-12-15' },
    b: { seen: 1, wrong: 1, lastCorrect: false, reps: 0, dueAt: '2026-12-08' },
    c: { seen: 1, wrong: 0, lastCorrect: true, reps: 1, dueAt: '2026-12-10' },
    d: { seen: 1, wrong: 0, lastCorrect: true }, // legacy, unscheduled → due
    x: { seen: 1, wrong: 1, lastCorrect: false, dueAt: '2026-12-01' }, // outside the pool
  };
  const pool = ['a', 'b', 'c', 'd', 'e'];

  it('counts seen, mastered, shaky and due within the pool only', () => {
    expect(coverage(pool, stats, now)).toEqual({ total: 5, seen: 4, mastered: 1, shaky: 1, due: 3 });
  });

  it('orders due questions most-overdue first', () => {
    expect(dueIds(pool, stats, now)).toEqual(['d', 'b', 'c']);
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
    const stats = Object.fromEntries([...general, ...state].map(id => [id, { seen: 3, wrong: 0, lastCorrect: true, reps: 3 }]));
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
  const ok: QuestionStat = { seen: 2, wrong: 0, lastCorrect: true, reps: 2, dueAt: '2027-01-01' };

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
  const right: QuestionStat = { seen: 2, wrong: 0, lastCorrect: true, reps: 2, dueAt: '2026-12-20' };
  const wrong: QuestionStat = { seen: 1, wrong: 1, lastCorrect: false, dueAt: '2026-12-07' };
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

  it('favours wrong answers over mastered ones', () => {
    const stats: Record<string, QuestionStat> = Object.fromEntries(pool.map(id => [id, right]));
    stats['1'] = wrong;
    const hits = Array.from({ length: 2000 }, () => pickEndless(pool, stats, [], rng, now)).filter(id => id === '1').length;
    // weight 5 vs 39 × 1 → about 11 % of draws, versus 2.5 % without the boost
    expect(hits / 2000).toBeGreaterThan(0.07);
  });
});
