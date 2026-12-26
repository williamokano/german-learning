// Präpositionen trainer — turns a pattern + sentence into its steps (preposition or
// Wo/Wohin → Kasus → Form) and picks what to practise. Pure functions; scheduling is the
// Karteikasten from the Einbürgerungstest, keyed by pattern id instead of question id.

import { shuffle } from '@core/content/flashcards';
import { PRAEP_LEVELS, type Frage, type PatternKind, type PraepLevel, type PraepPattern, type PraepSentence } from '@core/content/praepositionen';
import {
  GENUS_NAME, KASUS_NAME, PRONOUNS, adjectiveEnding, contract, declineDeterminer, declinePhrase,
  type Genus, type Kasus, type PronounCase,
} from '@core/engine/deklination';
import { dueIds, unseenIds, type QuestionStat } from '@core/engine/einbuergerung-learn';
import { normalize } from '@core/engine/grading';

export type StepKind = 'prep' | 'frage' | 'kasus' | 'form';
export const STEP_NAME: Record<StepKind, string> = { prep: 'Präposition', frage: 'Wo / Wohin / Wann', kasus: 'Kasus', form: 'Deklination' };

export interface Step {
  kind: StepKind;
  question: string;
  options: string[];
  answer: string;
  /** Why the answer is right; `**x**` marks emphasis. */
  why: string;
}

const FRAGE_LABEL: Record<Frage, string> = { wo: 'Wo?', wohin: 'Wohin?', wann: 'Wann?' };
const FRAGE_WHY: Record<Frage, string> = {
  wo: '**Wo?** Ort: Es gibt kein neues Ziel, auch wenn sich dort etwas bewegt.',
  wohin: '**Wohin?** Bewegung zu einem Ziel.',
  wann: '**Wann?** Es geht um die Zeit, nicht um einen Ort.',
};

/** Declined words for the gap (without preposition and noun): "meinen neuen" / "mich". */
export function formOf(s: PraepSentence, k: Kasus): string {
  if (s.genus === 'x') return PRONOUNS[s.noun]![k as PronounCase];
  return declinePhrase(s.det, s.adj, s.genus, k);
}

/** The dictionary form shown as a hint: "mein neuer Chef" / "ich". */
export function baseForm(s: PraepSentence): string {
  return s.genus === 'x' ? s.noun : `${formOf(s, 'nom')} ${s.noun}`;
}

/** Noun that follows the gap (none for pronouns). */
export const nounAfterGap = (s: PraepSentence) => (s.genus === 'x' ? '' : s.nounForm);

/** Preposition + declined phrase + noun the way people write it: "am großen Fenster". */
export function solvedPhrase(s: PraepSentence, k: Kasus): string {
  return [contract(s.prep, formOf(s, k)), nounAfterGap(s)].filter(Boolean).join(' ');
}

export function solvedSentence(s: PraepSentence, k: Kasus): string {
  return `${s.before} ${solvedPhrase(s, k)}${s.after}`;
}

function formOptions(s: PraepSentence, k: Kasus, rng: () => number): string[] {
  const answer = formOf(s, k);
  const pool: string[] = [];
  if (s.genus === 'x') {
    pool.push(...(['nom', 'akk', 'dat'] as const).map(c => PRONOUNS[s.noun]![c]));
    // sie/sie/ihr and wir/uns/uns have too few forms of their own.
    pool.push(...shuffle(['ihn', 'ihm', 'mich', 'mir', 'ihnen'], rng));
  } else {
    const g = s.genus;
    pool.push(...(['nom', 'akk', 'dat', 'gen'] as const).map(c => declinePhrase(s.det, s.adj, g, c)));
    // Fill up with the same case in another gender. jede/ein- have no plural.
    pool.push(...shuffle(['m', 'f', 'n'] as Genus[], rng).flatMap(o => (['akk', 'dat'] as const).map(c => declinePhrase(s.det, s.adj, o, c))));
  }
  const wrong = [...new Set(pool)].filter(o => o !== answer);
  return shuffle([answer, ...wrong.slice(0, 3)], rng);
}

function formWhy(s: PraepSentence, k: Kasus): string {
  if (s.genus === 'x') return `**${s.noun}** wird im ${KASUS_NAME[k]} zu **${formOf(s, k)}**.`;
  const parts = [`${GENUS_NAME[s.genus]} + ${KASUS_NAME[k]}:`];
  if (s.det) {
    const det = declineDeterminer(s.det, s.genus, k);
    parts.push(det === s.det ? `**${det}** bleibt gleich` : `${s.det} → **${det}**`);
  }
  if (s.adj) parts.push(`${s.det ? ', ' : ''}Adjektiv${s.det ? '' : ' ohne Artikel'} mit **-${adjectiveEnding(s.det, s.genus, k)}**`);
  let text = parts.join(' ').replace(' , ', ', ');
  if (s.nounForm !== s.noun) text += `; Nomen: ${s.noun} → **${s.nounForm}**`;
  const short = contract(s.prep, formOf(s, k));
  if (short !== `${s.prep} ${formOf(s, k)}`) text += `. Kurzform: **${short}**`;
  return text.endsWith('.') ? text : `${text}.`;
}

/** "leiden (Situation)" → "leiden". */
const plainWord = (p: PraepPattern) => p.word.replace(/\s*\(.*?\)/g, '');

function kasusWhy(p: PraepPattern): string {
  const name = KASUS_NAME[p.kasus];
  if (p.frage) return `Wechselpräposition + ${FRAGE_LABEL[p.frage]} → immer **${name}**.`;
  if (p.kind === 'fest') return `**${p.prep}** steht immer mit **${name}**.`;
  if (WECHSEL.includes(p.prep!)) return `**${plainWord(p)} ${p.prep}** braucht den **${name}**. Das ist fest: Hier hilft keine Wo/Wohin-Frage, nur auswendig lernen.`;
  return `**${p.prep}** steht immer mit **${name}**, auch bei „${plainWord(p)}“.`;
}

/** The steps for one sentence. `formOnly` = declension practice (Kasus is given). */
export function buildSteps(p: PraepPattern, s: PraepSentence, opts: { formOnly?: boolean; rng?: () => number } = {}): Step[] {
  const rng = opts.rng ?? Math.random;
  const form: Step = {
    kind: 'form', question: 'Welche Form?', options: formOptions(s, p.kasus, rng), answer: formOf(s, p.kasus), why: formWhy(s, p.kasus),
  };
  if (opts.formOnly) return [form];
  const first: Step = p.frage
    ? { kind: 'frage', question: 'Wo, wohin oder wann?', options: Object.values(FRAGE_LABEL), answer: FRAGE_LABEL[p.frage], why: FRAGE_WHY[p.frage] }
    : { kind: 'prep', question: 'Welche Präposition?', options: shuffle([p.prep!, ...p.wrong], rng), answer: p.prep!, why: p.kind === 'fest' ? `**${p.prep}** = ${p.en}.` : `**${plainWord(p)} ${p.prep}** = ${p.en}.` };
  const kasus: Step = {
    kind: 'kasus', question: 'Welcher Kasus?', options: ['Akkusativ', 'Dativ', 'Genitiv'], answer: KASUS_NAME[p.kasus], why: kasusWhy(p),
  };
  return [first, kasus, form];
}

/** Typed form: with or without the preposition/noun, contracted or not ("dem", "in dem", "im Park"). */
export function checkTypedForm(s: PraepSentence, k: Kasus, given: string): boolean {
  const form = formOf(s, k);
  const short = contract(s.prep, form);
  const starts = [form, `${s.prep} ${form}`, short];
  const noun = nounAfterGap(s);
  const accepted = noun ? starts.flatMap(f => [f, `${f} ${noun}`]) : starts;
  return accepted.some(a => normalize(a) === normalize(given));
}

// ── choosing what to practise ────────────────────────────────────────────────

export const TRACKS = ['alle', 'verben', 'wechsel', 'fest'] as const;
export type Track = (typeof TRACKS)[number];
const TRACK_KINDS: Record<Track, readonly PatternKind[]> = {
  alle: ['verb', 'nomen', 'adjektiv', 'fest', 'wechsel'],
  verben: ['verb', 'nomen', 'adjektiv'],
  wechsel: ['wechsel'],
  fest: ['fest'],
};

export function poolFor(patterns: readonly PraepPattern[], track: Track, maxLevel: PraepLevel): PraepPattern[] {
  const max = PRAEP_LEVELS.indexOf(maxLevel);
  return patterns.filter(p => TRACK_KINDS[track].includes(p.kind) && PRAEP_LEVELS.indexOf(p.level) <= max);
}

export const SESSION_SIZE = 12;
/** New patterns every session reserves room for, so a pile of reviews never blocks progress. */
export const MIN_NEW = 3;

/**
 * One session: due patterns first (lowest box, most overdue), topped up with new ones,
 * easiest level first. Mixed at the end so the types alternate.
 */
export function buildSession(
  pool: readonly PraepPattern[],
  stats: Record<string, QuestionStat>,
  rng: () => number = Math.random,
  now: Date = new Date(),
): string[] {
  const ids = pool.map(p => p.id);
  const levelOf = new Map(pool.map(p => [p.id, PRAEP_LEVELS.indexOf(p.level)]));
  const fresh = shuffle(unseenIds(ids, stats), rng).sort((a, b) => levelOf.get(a)! - levelOf.get(b)!);
  const due = dueIds(ids, stats, now, rng);
  const reviews = due.slice(0, SESSION_SIZE - Math.min(MIN_NEW, fresh.length));
  return shuffle([...reviews, ...fresh.slice(0, SESSION_SIZE - reviews.length)], rng);
}

/** Every review shows the pattern's next sentence, so the combination is learned, not the line. */
export function sentenceFor(p: PraepPattern, stat: QuestionStat | undefined): PraepSentence {
  return p.sentences[(stat?.seen ?? 0) % p.sentences.length]!;
}

// ── Spickzettel ──────────────────────────────────────────────────────────────

export const WECHSEL = ['in', 'an', 'auf', 'über', 'unter', 'vor', 'hinter', 'neben', 'zwischen'];
export const NUR_DATIV = ['aus', 'außer', 'bei', 'mit', 'nach', 'seit', 'von', 'zu', 'gegenüber', 'ab'];
export const NUR_AKKUSATIV = ['für', 'um', 'durch', 'gegen', 'ohne', 'bis'];
export const NUR_GENITIV = ['wegen', 'trotz', 'während', 'statt', 'innerhalb', 'außerhalb'];
