// Einbürgerungstest learning layer — spaced repetition, coverage, readiness and
// gamification (XP, levels, streak, badges). Pure functions; storage lives in
// EinbuergerungService and UI in the Svelte components.

import { review, isoDate, type Sm2Schedule } from '@core/engine/sm2';
import { OFFICIAL } from '@core/engine/einbuergerung';

// ── per-question state ───────────────────────────────────────────────────────

export interface QuestionStat {
  seen: number;
  wrong: number;
  /** Whether the most recent answer was right — "still shaky" vs. "fixed now". */
  lastCorrect: boolean;
  // SM-2 schedule (absent on stats written before spaced repetition existed).
  reps?: number;
  intervalDays?: number;
  ease?: number;
  dueAt?: string; // local calendar date YYYY-MM-DD
  lastAt?: string; // local calendar date of the latest answer
}

/**
 * One answer → the question's next state. Right = SM-2 "good", wrong = "again".
 * A second right answer on the same day doesn't advance the schedule (re-asking a
 * question minutes later proves nothing about long-term memory); a wrong one always resets.
 */
export function nextStat(prev: QuestionStat | undefined, correct: boolean, now: Date = new Date()): QuestionStat {
  const today = isoDate(now);
  const base: QuestionStat = prev ?? { seen: 0, wrong: 0, lastCorrect: false };
  const counts = { seen: base.seen + 1, wrong: base.wrong + (correct ? 0 : 1), lastCorrect: correct, lastAt: today };
  if (correct && base.lastAt === today && base.lastCorrect && base.dueAt) {
    return { ...base, ...counts };
  }
  const schedule = review(scheduleOf(base), correct ? 'good' : 'again', now);
  return { ...base, ...counts, ...schedule };
}

function scheduleOf(s: QuestionStat): Sm2Schedule | null {
  if (!s.dueAt) return null;
  return { reps: s.reps ?? 0, intervalDays: s.intervalDays ?? 0, ease: s.ease ?? 2.5, dueAt: s.dueAt };
}

/** Right on two different days in a row — the question has stuck. */
export function isMastered(s: QuestionStat | undefined): boolean {
  return !!s && s.lastCorrect && (s.reps ?? 0) >= 2;
}

/** Seen before and scheduled for today or earlier. Unseen questions are "new", not due. */
export function isDue(s: QuestionStat | undefined, now: Date = new Date()): boolean {
  return !!s && (!s.dueAt || s.dueAt <= isoDate(now));
}

export interface Coverage {
  total: number;
  seen: number;
  mastered: number;
  /** Latest answer wrong. */
  shaky: number;
  due: number;
}

export function coverage(poolIds: readonly string[], stats: Record<string, QuestionStat>, now: Date = new Date()): Coverage {
  const c: Coverage = { total: poolIds.length, seen: 0, mastered: 0, shaky: 0, due: 0 };
  for (const id of poolIds) {
    const s = stats[id];
    if (!s) continue;
    c.seen++;
    if (isMastered(s)) c.mastered++;
    if (!s.lastCorrect) c.shaky++;
    if (isDue(s, now)) c.due++;
  }
  return c;
}

/** Due questions, most overdue first (wrong-last ones before right-last ones on a tie). */
export function dueIds(poolIds: readonly string[], stats: Record<string, QuestionStat>, now: Date = new Date()): string[] {
  return poolIds
    .filter(id => isDue(stats[id], now))
    .sort((a, b) => {
      const sa = stats[a]!, sb = stats[b]!;
      const da = sa.dueAt ?? '', db = sb.dueAt ?? '';
      if (da !== db) return da < db ? -1 : 1;
      return Number(sa.lastCorrect) - Number(sb.lastCorrect);
    });
}

export function unseenIds(poolIds: readonly string[], stats: Record<string, QuestionStat>): string[] {
  return poolIds.filter(id => !stats[id]);
}

/** How many of the latest questions the endless mode keeps out of the next draw. */
export const ENDLESS_GAP = 20;

/**
 * Next question for the endless (free-for-all) mode: a weighted random draw from
 * the whole pool. Questions whose last answer was wrong weigh most, then due
 * reviews, then unseen ones; questions answered right and not yet due still come
 * up now and then. The last `ENDLESS_GAP` questions are skipped so nothing repeats
 * straight away (unless the pool is that small).
 */
export function pickEndless(
  poolIds: readonly string[],
  stats: Record<string, QuestionStat>,
  recent: readonly string[],
  rng: () => number = Math.random,
  now: Date = new Date(),
): string | null {
  if (poolIds.length === 0) return null;
  const n = Math.min(ENDLESS_GAP, poolIds.length - 1);
  const gap = new Set(n > 0 ? recent.slice(-n) : []);
  const candidates = poolIds.filter(id => !gap.has(id));
  const weight = (id: string): number => {
    const s = stats[id];
    if (!s) return 3;
    if (!s.lastCorrect) return 5;
    return isDue(s, now) ? 4 : 1;
  };
  const weights = candidates.map(weight);
  let r = rng() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < candidates.length; i++) {
    r -= weights[i]!;
    if (r < 0) return candidates[i]!;
  }
  return candidates[candidates.length - 1] ?? null;
}

// ── readiness ────────────────────────────────────────────────────────────────

/** Assumed chance for a never-seen question: better than a blind guess (25 %), since many are common sense. */
export const P_UNSEEN = 0.4;

/** Estimated chance of answering this question right next time. */
export function recallChance(s: QuestionStat | undefined): number {
  if (!s || s.seen === 0) return P_UNSEEN;
  // Lifetime accuracy (Laplace-smoothed) blended with the latest answer, which says
  // more about today's memory; a mastered question (right on 2+ days) is trusted most.
  const accuracy = (s.seen - s.wrong + 1) / (s.seen + 2);
  const latest = !s.lastCorrect ? 0.3 : isMastered(s) ? 0.97 : 0.9;
  return 0.4 * accuracy + 0.6 * latest;
}

function binomial(n: number, p: number): number[] {
  const out = new Array(n + 1).fill(0);
  out[0] = 1;
  for (let i = 0; i < n; i++) {
    for (let k = i + 1; k > 0; k--) out[k] = out[k] * (1 - p) + out[k - 1] * p;
    out[0] *= 1 - p;
  }
  return out;
}

export interface Readiness {
  /** Chance to pass a real test (≥ 17 of 30 general + 3 state questions), 0–1. */
  passChance: number;
  /** Expected correct answers out of 33. */
  expected: number;
  /** Questions of the pool answered at least once — the estimate's evidence. */
  basedOn: number;
}

/**
 * Pass chance for the official format. Each question's chance comes from its history
 * (`recallChance`); the test draws 30 general + 3 state questions, so the score is
 * approximated as Binomial(30, mean general) + Binomial(3, mean state).
 */
export function readiness(
  generalIds: readonly string[],
  stateIds: readonly string[],
  stats: Record<string, QuestionStat>,
): Readiness {
  const mean = (ids: readonly string[]) =>
    ids.length === 0 ? P_UNSEEN : ids.reduce((sum, id) => sum + recallChance(stats[id]), 0) / ids.length;
  const pg = mean(generalIds);
  const ps = mean(stateIds);
  const g = binomial(OFFICIAL.general, pg);
  const s = binomial(OFFICIAL.state, ps);
  let pass = 0;
  g.forEach((pgk, kg) => s.forEach((psk, ks) => { if (kg + ks >= OFFICIAL.passMark) pass += pgk * psk; }));
  return {
    passChance: Math.min(1, Math.max(0, pass)),
    expected: OFFICIAL.general * pg + OFFICIAL.state * ps,
    basedOn: [...generalIds, ...stateIds].filter(id => stats[id]).length,
  };
}

// ── XP, levels, streak ───────────────────────────────────────────────────────

export const XP = { correct: 10, wrong: 2, drillCorrect: 5, pass: 50, perfect: 100 } as const;

export interface DayLog {
  answered: number;
  correct: number;
  xp: number;
}

/**
 * XP for one finished exam: per answered question (skipped ones earn nothing), plus a
 * bonus for passing / acing the official simulation.
 */
export function examXp(input: { correct: number; answered: number; total: number; official: boolean; passed: boolean }): number {
  let xp = input.correct * XP.correct + Math.max(0, input.answered - input.correct) * XP.wrong;
  if (input.official && input.passed) xp += XP.pass;
  if (input.official && input.correct === input.total) xp += XP.perfect;
  return xp;
}

/** The learner's path to the Einbürgerung — one stage per XP threshold. */
export const LEVELS = [
  { xp: 0, name: 'Ankunft', icon: '🧳' },
  { xp: 150, name: 'Anmeldung', icon: '📝' },
  { xp: 400, name: 'Sprachkurs', icon: '💬' },
  { xp: 800, name: 'Orientierungskurs', icon: '🧭' },
  { xp: 1500, name: 'Probetest', icon: '✏️' },
  { xp: 2500, name: 'Prüfungsreif', icon: '🎓' },
  { xp: 4000, name: 'Einbürgerung', icon: '🇩🇪' },
  { xp: 6000, name: 'Urkunde', icon: '📜' },
] as const;

export interface LevelInfo {
  level: number; // 1-based
  name: string;
  icon: string;
  xp: number;
  /** XP where this level started / the next one starts (null at the top). */
  floor: number;
  next: number | null;
  /** 0–1 progress towards the next level (1 at the top). */
  progress: number;
}

export function levelFor(xp: number): LevelInfo {
  let i = 0;
  while (i + 1 < LEVELS.length && xp >= LEVELS[i + 1]!.xp) i++;
  const cur = LEVELS[i]!;
  const next = LEVELS[i + 1]?.xp ?? null;
  return {
    level: i + 1,
    name: cur.name,
    icon: cur.icon,
    xp,
    floor: cur.xp,
    next,
    progress: next === null ? 1 : (xp - cur.xp) / (next - cur.xp),
  };
}

function shiftDay(day: string, delta: number): string {
  const [y, m, d] = day.split('-').map(Number);
  return isoDate(new Date(y!, m! - 1, d! + delta));
}

/**
 * Consecutive practice days ending today — or ending yesterday, so a streak isn't
 * shown as lost before today's session has happened.
 */
export function streak(days: Record<string, DayLog>, now: Date = new Date()): number {
  const active = (d: string) => (days[d]?.answered ?? 0) > 0;
  let day = isoDate(now);
  if (!active(day)) day = shiftDay(day, -1);
  let n = 0;
  while (active(day)) { n++; day = shiftDay(day, -1); }
  return n;
}

export function bestStreak(days: Record<string, DayLog>): number {
  const active = Object.keys(days).filter(d => days[d]!.answered > 0).sort();
  let best = 0, run = 0, prev = '';
  for (const d of active) {
    run = prev && shiftDay(prev, 1) === d ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return best;
}

/** Longest run of consecutive right answers in a sequence (true = right). */
export function longestRun(results: readonly boolean[]): number {
  let best = 0, run = 0;
  for (const ok of results) { run = ok ? run + 1 : 0; best = Math.max(best, run); }
  return best;
}

// ── badges ───────────────────────────────────────────────────────────────────

export interface BadgeContext {
  attempts: { kind: string; total: number; correct: number; passed: boolean; durationSec: number }[];
  stats: Record<string, QuestionStat>;
  /** The learner's test pool: 300 general + their state's 10. */
  poolIds: readonly string[];
  stateIds: readonly string[];
  /** Question ids per topic (general topics only). */
  topics: Record<string, readonly string[]>;
  bestStreak: number;
  bestCombo: number;
  wordsSaved: number;
  perfectDrills: number;
}

export interface Badge {
  id: string;
  icon: string;
  name: string;
  /** How to earn it, shown on locked badges too. */
  how: string;
  earned: (c: BadgeContext) => boolean;
}

const officials = (c: BadgeContext) => c.attempts.filter(a => a.kind === 'official');
const all = (ids: readonly string[], c: BadgeContext, f: (s: QuestionStat | undefined) => boolean) =>
  ids.length > 0 && ids.every(id => f(c.stats[id]));

export const BADGES: readonly Badge[] = [
  { id: 'erster-test', icon: '🚀', name: 'Erste Schritte', how: 'Einen Test abschließen', earned: c => c.attempts.length > 0 },
  { id: 'bestanden', icon: '✅', name: 'Bestanden', how: 'Eine Testsimulation bestehen', earned: c => officials(c).some(a => a.passed) },
  { id: 'perfekt', icon: '💯', name: 'Volle Punktzahl', how: '33 von 33 in einer Testsimulation', earned: c => officials(c).some(a => a.correct === a.total) },
  { id: 'blitz', icon: '⚡', name: 'Blitzschnell', how: 'Eine Testsimulation in unter 10 Minuten bestehen', earned: c => officials(c).some(a => a.passed && a.durationSec < 600) },
  { id: 'fuenf-in-folge', icon: '🏅', name: 'Fünf in Folge', how: '5 Testsimulationen hintereinander bestehen', earned: c => longestRun(officials(c).map(a => a.passed)) >= 5 },
  { id: 'serie-3', icon: '🔥', name: '3-Tage-Serie', how: '3 Tage hintereinander üben', earned: c => c.bestStreak >= 3 },
  { id: 'serie-7', icon: '📅', name: 'Wochenserie', how: '7 Tage hintereinander üben', earned: c => c.bestStreak >= 7 },
  { id: 'serie-30', icon: '🗓️', name: 'Monatsserie', how: '30 Tage hintereinander üben', earned: c => c.bestStreak >= 30 },
  { id: 'combo-10', icon: '🎯', name: 'Zehn am Stück', how: '10 Fragen hintereinander richtig', earned: c => c.bestCombo >= 10 },
  { id: 'combo-33', icon: '🌟', name: 'Unaufhaltsam', how: '33 Fragen hintereinander richtig', earned: c => c.bestCombo >= 33 },
  { id: 'halbzeit', icon: '🌓', name: 'Halbzeit', how: 'Die Hälfte deiner 310 Fragen gesehen', earned: c => c.poolIds.filter(id => c.stats[id]).length * 2 >= c.poolIds.length && c.poolIds.length > 0 },
  { id: 'alles-gesehen', icon: '🗺️', name: 'Alles gesehen', how: 'Alle 310 Fragen deines Tests gesehen', earned: c => all(c.poolIds, c, s => !!s) },
  { id: 'mein-land', icon: '🏛️', name: 'Landeskunde', how: 'Alle 10 Landesfragen gemeistert', earned: c => all(c.stateIds, c, isMastered) },
  { id: 'themen-profi', icon: '📚', name: 'Themenprofi', how: 'Alle Fragen eines Themas gemeistert', earned: c => Object.values(c.topics).some(ids => all(ids, c, isMastered)) },
  { id: 'meister', icon: '👑', name: 'Alles gemeistert', how: 'Alle 310 Fragen gemeistert', earned: c => all(c.poolIds, c, isMastered) },
  { id: 'wortsammler', icon: '🗂️', name: 'Wortschatzkiste', how: '10 Wörter als Karteikarten gespeichert', earned: c => c.wordsSaved >= 10 },
  { id: 'begriffe', icon: '🧩', name: 'Begriffsklar', how: 'Eine Begriffsübung fehlerfrei', earned: c => c.perfectDrills >= 1 },
];

export function earnedBadges(c: BadgeContext): string[] {
  return BADGES.filter(b => b.earned(c)).map(b => b.id);
}
