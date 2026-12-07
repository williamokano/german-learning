// Einbürgerungstest engine — pure exam composition, option shuffling and scoring.
// The Svelte component owns UI state; everything decidable lives here so it is
// unit-testable with an injected RNG.

import { shuffle } from '@core/content/flashcards';
import type { EbtQuestion, StateCode } from '@core/content/einbuergerung';

/** The real test: 33 questions (30 general + 3 from the Bundesland), 60 minutes, pass at 17. */
export const OFFICIAL = { total: 33, general: 30, state: 3, passMark: 17, minutes: 60 } as const;

export const GENERAL_COUNT = 300;
export const STATE_COUNT = 10;
/** Largest possible exam: every general question plus every question of one state. */
export const MAX_QUESTIONS = GENERAL_COUNT + STATE_COUNT;

/** One question as shown in an exam: `order[pos]` = official option index displayed at `pos`. */
export interface ExamItem {
  id: string;
  order: number[];
}

/**
 * How many general vs. state questions an exam of `count` gets: the official 30:3
 * ratio, scaled. 33 → 30 + 3; 10 → 9 + 1; 310 → 300 + 10.
 */
export function composition(count: number): { general: number; state: number } {
  const total = Math.max(1, Math.min(MAX_QUESTIONS, Math.floor(count)));
  let state = Math.min(STATE_COUNT, Math.round((total * OFFICIAL.state) / OFFICIAL.total));
  let general = total - state;
  if (general > GENERAL_COUNT) {
    general = GENERAL_COUNT;
    state = total - general;
  }
  return { general, state };
}

/** Correct answers needed to pass: 17 of 33, the same share for any other length. */
export function passMark(total: number): number {
  return total === OFFICIAL.total ? OFFICIAL.passMark : Math.ceil((total * OFFICIAL.passMark) / OFFICIAL.total);
}

function toItems(questions: EbtQuestion[], rng: () => number): ExamItem[] {
  return questions.map(q => ({ id: q.id, order: shuffle([0, 1, 2, 3], rng) }));
}

/** Picks `n` of `ids` for an exam. */
export type Select = (ids: string[], n: number) => string[];

/**
 * Draws a fresh exam: general + state questions (see `composition`), mixed
 * together, each with its options in a new random order — the same question seen
 * twice will usually (not always) show its options differently. `select` chooses
 * the questions of each part; by default a plain random draw.
 */
export function buildExam(
  catalogue: EbtQuestion[],
  state: StateCode,
  count: number,
  rng: () => number = Math.random,
  select: Select = (ids, n) => shuffle(ids, rng).slice(0, n),
): ExamItem[] {
  const { general, state: nState } = composition(count);
  const byId = new Map(catalogue.map(q => [q.id, q]));
  const ids = (keep: (q: EbtQuestion) => boolean) => catalogue.filter(keep).map(q => q.id);
  const picked = [
    ...select(ids(q => q.part === 'general'), general),
    ...select(ids(q => q.part === 'state' && q.state === state), nState),
  ].map(id => byId.get(id)!);
  return toItems(shuffle(picked, rng), rng);
}

/** Re-asks exactly these questions (e.g. the ones answered wrong), reshuffled. */
export function buildRetry(catalogue: EbtQuestion[], ids: string[], rng: () => number = Math.random): ExamItem[] {
  const wanted = new Set(ids);
  return toItems(shuffle(catalogue.filter(q => wanted.has(q.id)), rng), rng);
}

export interface ExamResult {
  total: number;
  correct: number;
  passMark: number;
  passed: boolean;
  /** Ids of questions answered wrong or left unanswered, in exam order. */
  wrongIds: string[];
}

/**
 * Scores an exam. `answers[i]` is the official option index chosen for `items[i]`
 * (not the displayed position), or null when skipped — a skipped question counts as wrong.
 */
export function scoreExam(
  items: ExamItem[],
  answers: (number | null)[],
  byId: ReadonlyMap<string, EbtQuestion>,
): ExamResult {
  const wrongIds: string[] = [];
  items.forEach((item, i) => {
    const q = byId.get(item.id);
    if (!q || answers[i] !== q.answer) wrongIds.push(item.id);
  });
  const total = items.length;
  const correct = total - wrongIds.length;
  const mark = passMark(total);
  return { total, correct, passMark: mark, passed: correct >= mark, wrongIds };
}
