// Einbürgerungstest learning layer — Karteikasten (Leitner boxes), coverage, readiness and
// gamification (XP, levels, streak, badges). Pure functions; storage lives in
// EinbuergerungService and UI in the Svelte components.

import { isoDate } from '@core/engine/sm2';
import { OFFICIAL } from '@core/engine/einbuergerung';
import { shuffle } from '@core/content/flashcards';

// ── per-question state: the Karteikasten (Leitner boxes) ─────────────────────
//
//   Lernen (0) ──2× richtig in Folge──▶ 1 ─1 Tag─▶ 2 ─3 Tage─▶ 3 ─7 Tage─▶ 4 ✔ ─21 Tage─▶ 5 ─60 Tage─▶ 5 …
//      ▲                                                                         │
//      └────────────────────── any wrong answer (lapse if box ≥ 1) ──────────────┘
//
// A question you get right the first time starts in box 1. Only a right answer on or
// after the due day moves it up — re-asking it minutes later proves nothing about
// long-term memory. Box 4+ = "gelernt": out of the forced queue, back now and then as
// a check-up that the earlier answers weren't a fluke.

export const BOX_DAYS = [0, 1, 3, 7, 21, 60] as const;
export const LAST_BOX = BOX_DAYS.length - 1;
/** Box from which a question counts as learned (right on 3 spaced days after box 1). */
export const LEARNED_BOX = 4;
/** Right answers in a row that move a question out of box 0 (Lernen). */
export const RELEARN_STREAK = 2;
/** Lapses (wrong after having left box 0) that mark a question as a Problemfrage. */
export const PROBLEM_LAPSES = 4;

export interface QuestionStat {
  seen: number;
  wrong: number;
  /** Whether the most recent answer was right. */
  lastCorrect: boolean;
  /** Karteikasten box 0–5 (absent on stats written before the boxes existed). */
  box?: number;
  /** Right answers in a row while in box 0. */
  streak?: number;
  /** Times it fell back to box 0 after having been learned once. */
  lapses?: number;
  dueAt?: string; // local calendar date YYYY-MM-DD
  lastAt?: string; // local calendar date of the latest answer
  /** Legacy SM-2 repetitions — only read to place old stats in a box. */
  reps?: number;
}

/** The question's box; stats from the SM-2 era map onto it (wrong → 0, right on 2+ days → 3). */
export function boxOf(s: QuestionStat): number {
  if (typeof s.box === 'number') return s.box;
  if (!s.lastCorrect) return 0;
  return (s.reps ?? 0) >= 2 ? 3 : 1;
}

export const rightCount = (s: QuestionStat) => s.seen - s.wrong;

function addDays(day: string, n: number): string {
  const d = new Date(`${day}T12:00:00`);
  d.setDate(d.getDate() + n);
  return isoDate(d);
}

/**
 * One answer → the question's next state (see the diagram above). With an `examDate`,
 * no review is scheduled after the day before the exam.
 */
export function nextStat(
  prev: QuestionStat | undefined,
  correct: boolean,
  now: Date = new Date(),
  examDate?: string | null,
): QuestionStat {
  const today = isoDate(now);
  const counts = {
    seen: (prev?.seen ?? 0) + 1,
    wrong: (prev?.wrong ?? 0) + (correct ? 0 : 1),
    lastCorrect: correct,
    lastAt: today,
  };
  const box = prev ? boxOf(prev) : null;
  const lapses = prev?.lapses ?? 0;
  const at = (b: number, extra: Partial<QuestionStat> = {}): QuestionStat => {
    let dueAt = addDays(today, BOX_DAYS[b]!);
    if (examDate && b > 0) {
      const cap = addDays(examDate, -1);
      if (cap > today && dueAt > cap) dueAt = cap;
    }
    return { ...counts, box: b, streak: 0, lapses, dueAt, ...extra };
  };

  if (!correct) return at(0, { lapses: box !== null && box > 0 ? lapses + 1 : lapses });
  if (box === null) return at(1);
  if (box === 0) {
    const streak = (prev?.streak ?? 0) + 1;
    return streak >= RELEARN_STREAK ? at(1) : at(0, { streak });
  }
  // Right before it was due: counts, but the box and schedule stay.
  if (!isDue(prev, now)) return { ...counts, box, streak: 0, lapses, dueAt: prev!.dueAt };
  return at(Math.min(box + 1, LAST_BOX));
}

/** Learned: right on enough spaced days to leave the forced queue. */
export function isMastered(s: QuestionStat | undefined): boolean {
  return !!s && boxOf(s) >= LEARNED_BOX;
}

export function isProblem(s: QuestionStat | undefined): boolean {
  return !!s && (s.lapses ?? 0) >= PROBLEM_LAPSES;
}

/** Seen before and due today or earlier; box 0 is always due. Unseen questions are "new". */
export function isDue(s: QuestionStat | undefined, now: Date = new Date()): boolean {
  if (!s) return false;
  return boxOf(s) === 0 || !s.dueAt || s.dueAt <= isoDate(now);
}

export interface Coverage {
  total: number;
  seen: number;
  /** Learned (box ≥ 4). */
  mastered: number;
  /** In box 0 — latest answer wrong, not yet relearned. */
  shaky: number;
  due: number;
  /** Seen questions per box, index = box. */
  boxes: number[];
  problems: number;
}

export function coverage(poolIds: readonly string[], stats: Record<string, QuestionStat>, now: Date = new Date()): Coverage {
  const c: Coverage = { total: poolIds.length, seen: 0, mastered: 0, shaky: 0, due: 0, boxes: BOX_DAYS.map(() => 0), problems: 0 };
  for (const id of poolIds) {
    const s = stats[id];
    if (!s) continue;
    const box = boxOf(s);
    c.seen++;
    c.boxes[box]!++;
    if (box >= LEARNED_BOX) c.mastered++;
    if (box === 0) c.shaky++;
    if (isDue(s, now)) c.due++;
    if (isProblem(s)) c.problems++;
  }
  return c;
}

/**
 * The Karteikasten queue: due questions, lowest box first, then most overdue. Ties
 * are shuffled so the order can't be memorised as a sequence.
 */
export function dueIds(
  poolIds: readonly string[],
  stats: Record<string, QuestionStat>,
  now: Date = new Date(),
  rng: () => number = Math.random,
): string[] {
  const due = poolIds.filter(id => isDue(stats[id], now)).map(id => ({ id, tie: rng() }));
  return due
    .sort((a, b) => {
      const sa = stats[a.id]!, sb = stats[b.id]!;
      const ba = boxOf(sa), bb = boxOf(sb);
      if (ba !== bb) return ba - bb;
      const da = sa.dueAt ?? '', db = sb.dueAt ?? '';
      if (da !== db) return da < db ? -1 : 1;
      return a.tie - b.tie;
    })
    .map(d => d.id);
}

export function unseenIds(poolIds: readonly string[], stats: Record<string, QuestionStat>): string[] {
  return poolIds.filter(id => !stats[id]);
}

/**
 * Hard cap on the share of a test (or of the endless stream) spent on reviews: due
 * and Lernfach questions. However many answers went wrong, the rest stays free for
 * questions not seen yet, so the whole catalogue gets covered.
 */
export const REVIEW_SHARE = 0.25;

/** Seen, not due yet: least recently answered first. */
function notDueOrder(ids: readonly string[], stats: Record<string, QuestionStat>, now: Date, rng: () => number): string[] {
  return ids
    .filter(id => stats[id] && !isDue(stats[id], now))
    .map(id => ({ id, at: stats[id]!.lastAt ?? '', tie: rng() }))
    .sort((a, b) => (a.at !== b.at ? (a.at < b.at ? -1 : 1) : a.tie - b.tie))
    .map(d => d.id);
}

/**
 * `n` questions of `ids` for a test: at most `REVIEW_SHARE` of them reviews (Lernfach
 * first, then most overdue), the rest unseen ones. Only when no unseen ones are
 * left do further reviews fill the test, then the least recently answered. A plain
 * random draw keeps repeating questions: after 10 tests of 30 out of 300, a third
 * would still be unseen.
 */
export function selectForTest(
  ids: readonly string[],
  stats: Record<string, QuestionStat>,
  n: number,
  rng: () => number = Math.random,
  now: Date = new Date(),
): string[] {
  const reviews = dueIds(ids, stats, now, rng);
  const cap = Math.min(n, Math.round(n * REVIEW_SHARE));
  const picked = reviews.slice(0, cap);
  const unseen = shuffle(unseenIds(ids, stats), rng);
  for (const more of [unseen, reviews.slice(cap), notDueOrder(ids, stats, now, rng)]) {
    picked.push(...more.slice(0, n - picked.length));
  }
  return shuffle(picked, rng);
}

/** How many of the latest questions the endless mode keeps out of the next draw. */
export const ENDLESS_GAP = 20;

/**
 * Next question for the endless (free-for-all) mode. Every `1 / REVIEW_SHARE`-th
 * draw is a review slot (Lernfach first, then most overdue); the others go to
 * unseen questions. A slot with nothing to offer falls back to the other kind,
 * then to the least recently answered question. The last `ENDLESS_GAP` questions
 * are skipped so nothing repeats straight away (unless the pool is that small).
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
  const every = Math.round(1 / REVIEW_SHARE);
  const reviewSlot = recent.length % every === every - 1;
  const reviews = dueIds(candidates, stats, now, rng);
  const unseen = shuffle(unseenIds(candidates, stats), rng);
  const [first, second] = reviewSlot ? [reviews, unseen] : [unseen, reviews];
  return first[0] ?? second[0] ?? notDueOrder(candidates, stats, now, rng)[0] ?? null;
}

// ── readiness ────────────────────────────────────────────────────────────────

/** Assumed chance for a never-seen question: better than a blind guess (25 %), since many are common sense. */
export const P_UNSEEN = 0.4;
/** Recall chance by box (index = box). */
const BOX_RECALL = [0.3, 0.88, 0.92, 0.95, 0.97, 0.98] as const;

/** Estimated chance of answering this question right next time. */
export function recallChance(s: QuestionStat | undefined): number {
  if (!s || s.seen === 0) return P_UNSEEN;
  // Lifetime accuracy (Laplace-smoothed) blended with the box, which says more about
  // today's memory: the higher the box, the more spaced days it was right on.
  const accuracy = (rightCount(s) + 1) / (s.seen + 2);
  return 0.4 * accuracy + 0.6 * BOX_RECALL[boxOf(s)]!;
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
