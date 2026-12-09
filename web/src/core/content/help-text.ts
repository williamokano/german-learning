// "So funktioniert's" text for an exercise page, built from the exercise types the
// set actually contains — a HOEREN set is all multiple choice, so it must not say
// "Fülle die Lücken aus" (#483).

import type { ExerciseUnion } from './types';

type ExerciseType = ExerciseUnion['type'];

/** What the learner does, per exercise type (du-form imperative). */
const ACTIONS: Record<ExerciseType, string> = {
  'gap-text': 'Fülle die Lücken aus',
  'table-fill': 'Fülle die Lücken aus',
  'gap-bank': 'Setze die Wörter aus dem Kasten ein',
  'single-choice': 'Wähle die richtige Antwort',
  'true-false': 'Entscheide, ob die Aussage richtig oder falsch ist',
  matching: 'Ordne zu',
  categorize: 'Sortiere die Wörter in Gruppen',
  'odd-one-out': 'Finde das Wort, das nicht passt',
  order: 'Bring die Teile in die richtige Reihenfolge',
  'free-write': 'Schreib einen eigenen Text',
  'speaking-prompt': 'Sprich laut',
};

/** More distinct actions than this and the list stops helping. */
const MAX_ACTIONS = 3;

function joinGerman(parts: string[]): string {
  if (parts.length <= 1) return parts[0] ?? '';
  return `${parts.slice(0, -1).join(', ')} und ${parts[parts.length - 1]}`;
}

/** Later clauses of the sentence start lower-case ("…, wähle die richtige Antwort"). */
function lowerFirst(s: string): string {
  return s.charAt(0).toLowerCase() + s.slice(1);
}

export interface HelpText {
  /** What to do with the exercises. */
  task: string;
  /** How checking works on this page. */
  check: string;
  /** How the audio behaves; null when the set has no audio. */
  audio: string | null;
}

function hasAudio(e: ExerciseUnion): boolean {
  if (e.audio) return true;
  return (e.type === 'single-choice' || e.type === 'true-false') && e.items.some(i => Boolean(i.audio));
}

export function exerciseHelpText(exercises: ExerciseUnion[], exam: boolean): HelpText {
  const actions = [...new Set(exercises.map(e => ACTIONS[e.type]))];
  const audio = exercises.some(hasAudio);

  let task = actions.length > MAX_ACTIONS || actions.length === 0
    ? 'Bearbeite die Aufgaben der Reihe nach.'
    : `${joinGerman(actions.map((a, i) => (i === 0 ? a : lowerFirst(a))))}.`;
  // listening sets (every exercise has a clip): say so up front
  if (exercises.length > 0 && exercises.every(hasAudio)) task = `Hör dir zuerst den Text an. ${task}`;

  const check = exam
    ? 'Die Zeit läuft wie in der Prüfung. Klicke am Ende auf „Auswerten“ – dann siehst du dein Ergebnis pro Prüfungsteil.'
    : 'Klicke bei jeder Übung auf „Prüfen“. Du bekommst sofort pro Aufgabe eine Rückmeldung und am Ende eine Prozentzahl.';

  const audioHint = !audio
    ? null
    : exam
      ? 'Wie in der Prüfung: Jedes Audio kannst du höchstens zweimal wiederholen, ohne Vor- und Zurückspulen.'
      : 'Du kannst jedes Audio beliebig oft hören, vor- und zurückspulen und langsamer (0,75×) oder schneller (1,25×) abspielen.';

  return { task, check, audio: audioHint };
}
