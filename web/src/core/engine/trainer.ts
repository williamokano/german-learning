// Step trainers — shared core of /praepositionen/ and every /trainer/<slug>/ page.
//
// A trainer has *patterns* (what the Karteikasten schedules: "warten auf + Akk", "obwohl")
// with several sentences each. One sentence is shown as a *card* and asked in small steps,
// so accuracy is known per skill. The trainer supplies patterns + `buildCard`; choosing,
// scheduling, storage and UI are shared (services/trainer-service.ts, components/trainer/).

import { shuffle } from '@core/content/flashcards';
import { PRAEP_LEVELS as TRAINER_LEVELS, type PraepLevel as TrainerLevel } from '@core/content/praepositionen';
import { dueIds, unseenIds, type QuestionStat } from '@core/engine/einbuergerung-learn';

export { TRAINER_LEVELS, type TrainerLevel };

export interface TrainerPattern {
  /** Storage key of the progress — never change it once shipped. */
  id: string;
  level: TrainerLevel;
}

/** Sentence building: the learner puts tiles in order instead of picking an option. */
export interface TrainerBuild {
  /** 3–9 different tiles in display order (shuffled), written as in the middle of a sentence. */
  tiles: string[];
  /** Words already in place before the first tile ("weil", "Am Samstag"). */
  before?: string;
  /** Punctuation after the last tile. */
  after: string;
  /** The tiles start the sentence: show the first one with a capital letter. */
  capital?: boolean;
  /** Tile indices of the model answer; `buildText` of it is the step's `answer`. */
  solution: number[];
  /** null = an acceptable order, otherwise which rule is broken (`**x**` = bold). Gets every tile once. */
  check: (order: readonly number[]) => string | null;
}

export interface TrainerStep {
  /** Skill this step tests; key into the trainer's `stepNames`. */
  kind: string;
  question: string;
  /** Extra information next to the question ("ihr neuer Freund → Akkusativ"). */
  hint?: string;
  /** Distinct options including the answer, in display order; empty for a `build` step. */
  options: string[];
  answer: string;
  /** Why the answer is right, shown after every answer; `**x**` = bold. */
  why: string;
  /** Present = the learner may type this step (setting "tippen"); decides if the input is right. */
  accept?: (given: string) => boolean;
  /** Present = the learner builds the sentence from tiles. */
  build?: TrainerBuild;
}

export interface TrainerCard {
  patternId: string;
  level: TrainerLevel;
  /** Headword above the sentence, if showing it gives nothing away. */
  label?: string;
  labelEn?: string;
  /** Sentence while step i is asked: `___` = gap (more underscores = wider), `**x**` = bold. */
  prompts: string[];
  /** Finished sentence, the trained part in `**x**`. */
  solved: string;
  en: string;
  /** Show the English even when English help is off, because the answer depends on the meaning. */
  enAlways?: boolean;
  /** "Merke" line after the last step. */
  note?: string;
  /** What to remember, for the list of mistakes after a round ("warten auf + Akkusativ"). */
  summary: string;
  steps: TrainerStep[];
}

export interface TrainerMode<P extends TrainerPattern = TrainerPattern> {
  id: string;
  title: string;
  desc: string;
  /** Patterns this mode draws from (default: all). */
  filter?: (p: P) => boolean;
  /** Runs until the learner stops. */
  endless?: boolean;
  /** false = side practice of a single skill that leaves the Karteikasten alone (default true). */
  schedule?: boolean;
}

/** Card metadata for the /trainer/ overview — one file per trainer in src/trainers/. */
export interface TrainerMeta {
  title: string;
  desc: string;
  /** Path below the site base, with trailing slash: "trainer/konnektoren/". */
  href: string;
  /** Position in the overview. */
  order: number;
}

/** Text without the `**` markers, e.g. for read-aloud. */
export const plain = (text: string) => text.replace(/\*\*/g, '');

/** What the learner has built so far, e.g. "Am Samstag besuchen wir". */
export function buildText(b: TrainerBuild, order: readonly number[]): string {
  const text = [b.before, ...order.map(i => b.tiles[i])].filter(Boolean).join(' ');
  return b.capital ? text.charAt(0).toUpperCase() + text.slice(1) : text;
}

export function upToLevel<P extends TrainerPattern>(patterns: readonly P[], max: TrainerLevel): P[] {
  const m = TRAINER_LEVELS.indexOf(max);
  return patterns.filter(p => TRAINER_LEVELS.indexOf(p.level) <= m);
}

/** The sentence to show next: each review takes the pattern's following one. */
export function rotate<T>(sentences: readonly T[], seen: number): T {
  return sentences[seen % sentences.length]!;
}

/** Up to `n` distinct options: the answer plus the first distractors that differ from it, shuffled. */
export function withDistractors(answer: string, distractors: readonly string[], n = 4, rng: () => number = Math.random): string[] {
  const wrong = [...new Set(distractors)].filter(d => d !== answer);
  return shuffle([answer, ...wrong.slice(0, n - 1)], rng);
}

export const SESSION_SIZE = 12;
/** New patterns every session reserves room for, so a pile of reviews never blocks progress. */
export const MIN_NEW = 3;

/**
 * One session: due patterns first (lowest box, most overdue), topped up with new ones,
 * mostly the easiest. Mixed at the end so the types alternate.
 */
export function buildSession(
  pool: readonly TrainerPattern[],
  stats: Record<string, QuestionStat>,
  rng: () => number = Math.random,
  now: Date = new Date(),
): string[] {
  const ids = pool.map(p => p.id);
  const levelOf = new Map(pool.map(p => [p.id, TRAINER_LEVELS.indexOf(p.level)]));
  const fresh = shuffle(unseenIds(ids, stats), rng).sort((a, b) => levelOf.get(a)! - levelOf.get(b)!);
  const due = dueIds(ids, stats, now, rng);
  const reviews = due.slice(0, SESSION_SIZE - Math.min(MIN_NEW, fresh.length));
  // Two thirds easiest first, the rest from any level: otherwise a trainer with many A1
  // patterns (der/die/das) would show its B1 rules only after weeks.
  const room = SESSION_SIZE - reviews.length;
  const easy = fresh.slice(0, Math.ceil((room * 2) / 3));
  const others = shuffle(fresh.slice(easy.length), rng).slice(0, room - easy.length);
  return shuffle([...reviews, ...easy, ...others], rng);
}

function buildProblems(s: TrainerStep, b: TrainerBuild): string[] {
  const out: string[] = [];
  const n = b.tiles.length;
  if (n < 3 || n > 9) out.push(`${s.kind}: 3–9 tiles, has ${n}`); // number keys go up to 9
  if (new Set(b.tiles).size !== n) out.push(`${s.kind}: duplicate tiles`);
  if (s.options.length > 0 || s.accept) out.push(`${s.kind}: a build step has no options and can't be typed`);
  if ([...b.solution].sort((x, y) => x - y).join() !== b.tiles.map((_, i) => i).join()) out.push(`${s.kind}: solution must use every tile once`);
  else if (b.check(b.solution) !== null) out.push(`${s.kind}: solution rejected`);
  if (b.check(b.tiles.map((_, i) => i)) === null) out.push(`${s.kind}: tiles are already in order`);
  if (buildText(b, b.solution) !== s.answer) out.push(`${s.kind}: answer differs from the solution`);
  if (!s.why.trim()) out.push(`${s.kind}: no explanation`);
  return out;
}

/** Problems of a card that would confuse a learner; every trainer's test runs this on all its cards. */
export function cardProblems(c: TrainerCard): string[] {
  const out: string[] = [];
  if (c.steps.length === 0) out.push('no steps');
  if (c.prompts.length !== c.steps.length) out.push('needs one prompt per step');
  if (!/\*\*.+?\*\*/.test(c.solved)) out.push('solved sentence marks nothing');
  if (/_{3}/.test(c.solved)) out.push('solved sentence still has a gap');
  if (!c.en.trim() || !c.summary.trim()) out.push('en/summary missing');
  for (const s of c.steps) {
    if (s.build) { out.push(...buildProblems(s, s.build)); continue; }
    if (new Set(s.options).size !== s.options.length) out.push(`${s.kind}: duplicate options`);
    if (s.options.length < 2 || s.options.length > 6) out.push(`${s.kind}: 2–6 options, has ${s.options.length}`);
    if (!s.options.includes(s.answer)) out.push(`${s.kind}: answer missing from options`);
    if (!s.why.trim()) out.push(`${s.kind}: no explanation`);
    if (s.accept && !s.accept(s.answer)) out.push(`${s.kind}: typed answer rejected`);
    if (s.accept && s.options.some(o => o !== s.answer && s.accept!(o))) out.push(`${s.kind}: a wrong option is accepted when typed`);
  }
  for (const t of [c.solved, ...c.prompts, ...c.steps.map(s => s.why)]) {
    if ((t.match(/\*\*/g) ?? []).length % 2) out.push(`unbalanced **: ${t}`);
    if (/undefined|\bNaN\b|\s{2,}|\s[.,!?]/.test(t)) out.push(`odd text: ${t}`);
  }
  return out.map(p => `${c.patternId}: ${p}`);
}
