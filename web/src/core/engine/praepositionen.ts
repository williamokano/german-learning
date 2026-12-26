// Präpositionen trainer — turns a pattern + sentence into its steps (preposition or
// Wo/Wohin → Kasus → Form). Sessions, storage and UI come from the shared step trainer.

import { shuffle } from '@core/content/flashcards';
import type { Frage, PatternKind, PraepPattern, PraepSentence } from '@core/content/praepositionen';
import {
  GENUS_NAME, KASUS_NAME, PRONOUNS, adjectiveEnding, contract, declineDeterminer, declinePhrase,
  type Genus, type Kasus, type PronounCase,
} from '@core/engine/deklination';
import { normalize } from '@core/engine/grading';
import { rotate, type TrainerCard, type TrainerStep } from '@core/engine/trainer';

export type StepKind = 'prep' | 'frage' | 'kasus' | 'form';
export const STEP_NAME: Record<StepKind, string> = { prep: 'Präposition', frage: 'Wo / Wohin / Wann', kasus: 'Kasus', form: 'Deklination' };

type Step = TrainerStep & { kind: StepKind };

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
  const wrong = [...new Set(pool)].filter(o => o.toLowerCase() !== answer.toLowerCase()); // Ihnen/ihnen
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
    kind: 'form', question: 'Welche Form?', hint: `${baseForm(s)} → ${KASUS_NAME[p.kasus]}`, options: formOptions(s, p.kasus, rng), answer: formOf(s, p.kasus), why: formWhy(s, p.kasus),
    accept: given => checkTypedForm(s, p.kasus, given),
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

// ── cards for the shared trainer shell ───────────────────────────────────────

export type Track = 'verben' | 'wechsel' | 'fest';
const TRACK_KINDS: Record<Track, readonly PatternKind[]> = {
  verben: ['verb', 'nomen', 'adjektiv'],
  wechsel: ['wechsel'],
  fest: ['fest'],
};
export const inTrack = (track: Track) => (p: PraepPattern) => TRACK_KINDS[track].includes(p.kind);

/** The card for a pattern's next sentence. `formOnly` = declension practice. */
export function buildCard(p: PraepPattern, seen: number, opts: { formOnly?: boolean; rng?: () => number } = {}): TrainerCard {
  const s = rotate(p.sentences, seen);
  const steps = buildSteps(p, s, opts);
  const noun = nounAfterGap(s);
  const tail = `${noun && ` ${noun}`}${s.after}`;
  const fixedCombo = p.kind !== 'fest' && p.kind !== 'wechsel';
  return {
    patternId: p.id,
    level: p.level,
    ...(fixedCombo ? { label: p.word, labelEn: p.en } : {}),
    prompts: steps.map(st => `${s.before} ${st.kind === 'prep' ? '___' : `**${s.prep}**`} _____${tail}`),
    solved: `${s.before} **${solvedPhrase(s, p.kasus)}**${s.after}`,
    en: s.en,
    // Only the meaning tells "mit" from "ohne".
    enAlways: p.kind === 'fest',
    ...(p.note ? { note: p.note } : {}),
    summary: `${fixedCombo ? `${p.word} ${p.prep}` : p.word} + ${KASUS_NAME[p.kasus]}`,
    steps,
  };
}

// ── Spickzettel ──────────────────────────────────────────────────────────────

export const WECHSEL = ['in', 'an', 'auf', 'über', 'unter', 'vor', 'hinter', 'neben', 'zwischen'];
export const NUR_DATIV = ['aus', 'außer', 'bei', 'mit', 'nach', 'seit', 'von', 'zu', 'gegenüber', 'ab'];
export const NUR_AKKUSATIV = ['für', 'um', 'durch', 'gegen', 'ohne', 'bis'];
export const NUR_GENITIV = ['wegen', 'trotz', 'während', 'statt', 'innerhalb', 'außerhalb'];
