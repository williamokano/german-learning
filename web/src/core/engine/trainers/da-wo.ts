// worauf & darauf — da-/wo-Komposita. Parser for TRAINER/da-wo/muster.txt (format: README there)
// and the steps of a card: Person oder Sache → Präposition → Form. Every compound, pronoun,
// wrong option and explanation is computed; the data only names verb, preposition and referent.

import { shuffle } from '@core/content/flashcards';
import { slug } from '@core/content/praepositionen';
import { KASUS_NAME, PRONOUNS, type Genus, type PronounCase } from '@core/engine/deklination';
import { normalize } from '@core/engine/grading';
import {
  TRAINER_LEVELS, rotate, withDistractors,
  type TrainerCard, type TrainerLevel, type TrainerPattern, type TrainerStep,
} from '@core/engine/trainer';

// ── forms ────────────────────────────────────────────────────────────────────

type ObjectCase = Exclude<PronounCase, 'nom'>;

/** worauf, darüber — but wofür, damit: the r only stands before a vowel. */
const needsR = (prep: string) => /^[aeiouäöü]/.test(prep);
export const wo = (prep: string) => `wo${needsR(prep) ? 'r' : ''}${prep}`;
export const da = (prep: string) => `da${needsR(prep) ? 'r' : ''}${prep}`;
/** The compound with the r in the wrong place: "woauf", "darmit". */
const wrongR = (stem: 'wo' | 'da', prep: string) => `${stem}${needsR(prep) ? '' : 'r'}${prep}`;

export const WER: Record<PronounCase, string> = { nom: 'wer', akk: 'wen', dat: 'wem' };

const ES: Record<PronounCase, string> = { nom: 'es', akk: 'es', dat: 'ihm' };
const SIE_PLURAL: Record<PronounCase, string> = { nom: 'sie', akk: 'sie', dat: 'ihnen' };
/** Personal pronoun that stands for a noun of this gender. */
export function pronounFor(g: Genus): Record<PronounCase, string> {
  return { m: PRONOUNS.er!, f: PRONOUNS.sie!, n: ES, p: SIE_PLURAL }[g];
}

/** Prepositions without da-/wo- forms, and the word that takes their place where there is one. */
export const ERSATZ: Record<string, string> = { seit: 'seitdem', wegen: 'deswegen', trotz: 'trotzdem', statt: 'stattdessen' };
export const OHNE_FORM = ['ohne', 'außer', 'gegenüber', ...Object.keys(ERSATZ)];

// ── content ──────────────────────────────────────────────────────────────────

/** Line letter in muster.txt → what the sentence trains (also the prefix of the pattern id). */
const GROUPS = {
  F: 'frage', A: 'antwort', S: 'satz', O: 'ohne', E: 'ersatz', L: 'lage', R: 'wendung', W: 'dort', D: 'damit',
} as const;
export type Group = (typeof GROUPS)[keyof typeof GROUPS];

export interface Referent {
  text: string;
  /** null = a whole statement. */
  genus: Genus | null;
  person: boolean;
}

export interface DaWoSentence {
  before: string;
  after: string;
  en: string;
  referent: Referent | null;
  /** satz: "dass"/"ob" that follows the gap, asked as an extra step. */
  konnektor: string | null;
  /** dort: the word in the gap; damit: right and wrong continuation. */
  gap: string[];
}

export interface DaWoPattern extends TrainerPattern {
  group: Group;
  word: string;
  prep: string;
  kasus: ObjectCase | 'gen' | null;
  en: string;
  wrong: string[];
  note: string | null;
  sentences: DaWoSentence[];
}

const REFERENT = /\{([mfnpMFPi]):([^}]+)\}/;
const KONNEKTOREN = ['dass', 'ob', 'was'];
const DORT = ['dort', 'dorthin', 'darin', 'daraus'];

function parseSentence(line: string, group: Group): DaWoSentence {
  const m = line.match(/^[A-Z] (.*?)\[([^\]]*)\](.*?)\s+=\s+(.+)$/);
  if (!m) throw new Error(`Satz ohne [Lücke] oder „= English“: ${line}`);
  const [, before, gap, after, en] = m as unknown as [string, string, string, string, string];
  const ref = `${before}${after}`.match(REFERENT);
  if (!ref && ['frage', 'antwort', 'ohne'].includes(group)) throw new Error(`Bezugswort {m:…} fehlt: ${line}`);
  const parts = gap.split('|').map(s => s.trim()).filter(Boolean);
  if (parts.length !== (group === 'damit' ? 2 : group === 'dort' ? 1 : 0)) throw new Error(`Falscher Inhalt der Lücke: ${line}`);
  if (group === 'dort' && !['dort', 'dorthin'].includes(parts[0]!)) throw new Error(`dort oder dorthin: ${line}`);
  const konnektor = after.match(/<(\w+)>/)?.[1] ?? null;
  if (konnektor && (group !== 'satz' || !['dass', 'ob'].includes(konnektor))) throw new Error(`Unbekannter Konnektor: ${line}`);
  return {
    before, after, en, konnektor, gap: parts,
    referent: ref && {
      text: ref[2]!,
      genus: ref[1] === 'i' ? null : (ref[1]!.toLowerCase() as Genus),
      person: /[MFP]/.test(ref[1]!),
    },
  };
}

/** muster.txt → one pattern per headword and kind of sentence. Throws on anything malformed. */
export function parseDaWo(text: string): DaWoPattern[] {
  const out: DaWoPattern[] = [];
  let head: Omit<DaWoPattern, 'id' | 'group' | 'sentences'> | null = null;
  let mine: DaWoPattern[] = [];
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('//')) continue;
    if (line.startsWith('# ')) {
      const f = line.slice(2).split('|').map(s => s.trim());
      if (f.length !== 6) throw new Error(`Kopfzeile braucht 6 Felder: ${line}`);
      const [word, prep, kasus, level, en, wrong] = f as [string, string, string, string, string, string];
      if (!TRAINER_LEVELS.includes(level as TrainerLevel)) throw new Error(`Unbekanntes Niveau: ${line}`);
      if (!['akk', 'dat', 'gen', '-'].includes(kasus)) throw new Error(`Unbekannter Kasus: ${line}`);
      head = { word, prep, kasus: kasus === '-' ? null : (kasus as ObjectCase), level: level as TrainerLevel, en, wrong: wrong.split(/\s+/).filter(Boolean), note: null };
      mine = [];
    } else if (!head) {
      throw new Error(`Zeile vor der ersten Kopfzeile: ${line}`);
    } else if (line.startsWith('! ')) {
      head.note = line.slice(2);
      for (const p of mine) p.note = head.note;
    } else {
      const group = GROUPS[line[0] as keyof typeof GROUPS];
      if (!group || line[1] !== ' ') throw new Error(`Zeile beginnt mit unbekanntem Zeichen: ${line}`);
      let p = mine.find(x => x.group === group);
      if (!p) {
        const { word, prep, level } = head;
        // "damit (Ziel)" needs its bracket to stay apart from "damit (Sache)".
        const name = slug(group === 'damit' ? word : word.replace(/\(.*?\)/g, ''));
        const verb = ['frage', 'antwort', 'satz'].includes(group);
        const id = verb ? `${group}-${name}-${slug(prep)}` : name.startsWith(group) ? name : `${group}-${name}`;
        // Subordinate clauses after darauf are B1, whatever the verb.
        p = { ...head, id, group, sentences: [], level: group === 'satz' && level < 'B1' ? 'B1' : level };
        mine.push(p);
        out.push(p);
      }
      p.sentences.push(parseSentence(line, group));
    }
  }
  return out;
}

// ── card ─────────────────────────────────────────────────────────────────────

export const STEP_NAME = {
  bezug: 'Person oder Sache', prep: 'Präposition', form: 'Form', satz: 'dass oder ob', ort: 'Wo oder wohin', damit: 'Bedeutung von damit', verb: 'Verbposition',
};
type Step = TrainerStep & { kind: keyof typeof STEP_NAME };

const PERSON = 'eine Person';
const SACHE = 'eine Sache oder Idee';
const ZIEL = 'ein Ziel (Wozu?)';
const MIT_SACHE = 'mit einer Sache (Womit?)';

const plainWord = (p: DaWoPattern) => p.word.replace(/\s*\(.*?\)/g, '');
const capital = (s: string) => s[0]!.toUpperCase() + s.slice(1);
/** Is the gap the first word of a sentence? */
const startsSentence = (before: string) => /(^|[.?!]\s+(–\s+)?)$/.test(before.replace(REFERENT, '$2'));

/** The word(s) that belong in the gap, in lower case. */
export function formOf(p: DaWoPattern, s: DaWoSentence): string {
  const k = p.kasus as ObjectCase;
  switch (p.group) {
    case 'frage': return s.referent!.person ? `${p.prep} ${WER[k]}` : wo(p.prep);
    case 'antwort': return s.referent!.person ? `${p.prep} ${pronounFor(s.referent!.genus!)[k]}` : da(p.prep);
    case 'ohne': {
      const pron = pronounFor(s.referent!.genus!)[k];
      return p.prep === 'gegenüber' ? `${pron} ${p.prep}` : `${p.prep} ${pron}`;
    }
    case 'ersatz': return ERSATZ[p.prep]!;
    case 'dort': return s.gap[0]!;
    case 'damit': return 'damit';
    default: return da(p.prep);
  }
}

function wrongForms(p: DaWoPattern, s: DaWoSentence): string[] {
  const { prep } = p;
  const k = p.kasus as ObjectCase;
  const other: ObjectCase = k === 'akk' ? 'dat' : 'akk';
  const ref = s.referent;
  if (p.group === 'frage') {
    return [`${prep} ${WER[k]}`, `${prep} ${WER[other]}`, wo(prep), ref!.person ? `${prep} wer` : wrongR('wo', prep)];
  }
  if (p.group === 'antwort' || p.group === 'ohne') {
    const pron = pronounFor(ref?.genus ?? 'n');
    if (p.group === 'antwort' && !ref!.person) {
      // "um sie kümmern" is also heard for drinks, so the pronoun offered for a thing is one that
      // can't be right: "es", or the wrong case.
      const it = !ref!.genus || ref!.genus === 'n' ? 'es' : pron[other];
      return [`${prep} ${it}`, wo(prep), wrongR('da', prep)];
    }
    const join = (w: string) => (prep === 'gegenüber' ? `${w} ${prep}` : `${prep} ${w}`);
    // sie = sie in Nominativ and Akkusativ, so feminine and plural fall back on another gender.
    const rest = [pron.nom, pronounFor(ref!.genus === 'm' ? 'f' : 'm')[k]].map(join);
    return [join(pron[other]), da(prep), ...rest];
  }
  if (p.group === 'ersatz') return [`da${prep}`, `wo${prep}`, `${prep} es`];
  if (p.group === 'dort') return DORT;
  // "es" is impossible after these prepositions when it means a thing or a clause.
  return [wo(prep), `${prep} es`, wrongR('da', prep)];
}

const rule = (stem: 'wo' | 'da', prep: string) =>
  needsR(prep)
    ? `**${stem}** + **r** + **${prep}** → **${stem}r${prep}** (mit r, weil „${prep}“ mit einem Vokal beginnt).`
    : `**${stem}** + **${prep}** → **${stem}${prep}** (kein r, weil „${prep}“ mit einem Konsonanten beginnt).`;

function formWhy(p: DaWoPattern, s: DaWoSentence): string {
  const answer = formOf(p, s);
  const k = p.kasus as ObjectCase;
  switch (p.group) {
    case 'frage':
      return s.referent!.person
        ? `Frage nach einer Person: Präposition + Fragewort. **${p.prep}** + ${KASUS_NAME[k]}: wer → **${WER[k]}**.`
        : `Frage nach einer Sache: ${rule('wo', p.prep)}`;
    case 'antwort':
      return s.referent!.person
        ? `Person: Präposition + Pronomen. **${pronounFor(s.referent!.genus!).nom}** im ${KASUS_NAME[k]} → **${answer}**.`
        : `Sache oder Idee: ${rule('da', p.prep)}`;
    case 'satz': return `Das Wort zeigt auf den Nebensatz oder Infinitiv danach: ${rule('da', p.prep)}`;
    case 'ohne': {
      const place = p.prep === 'gegenüber' ? ' Das Pronomen steht davor.' : '';
      return `**${p.prep}** bildet kein Wort mit da-, auch nicht bei Sachen: Präposition + Pronomen im ${KASUS_NAME[k]}.${place}`;
    }
    case 'ersatz': return `**${p.prep}** bildet kein Wort mit da(r)-. Dafür gibt es ein eigenes Wort: **${answer}**.`;
    case 'dort': return answer === 'dort'
      ? '**dort** = an diesem Ort (Wo?). **darin** passt nur, wenn etwas in einem Gegenstand ist, zum Beispiel in einer Kiste.'
      : '**dorthin** = zu diesem Ort (Wohin?).';
    default: return rule('da', p.prep);
  }
}

function formStep(p: DaWoPattern, s: DaWoSentence, hint: string | undefined, rng: () => number): Step {
  const answer = formOf(p, s);
  const accepted = [answer, ...(answer === 'dort' ? ['da'] : answer === 'dorthin' ? ['dahin', 'hin'] : [])];
  return {
    kind: 'form', question: 'Welche Form?', ...(hint ? { hint } : {}),
    options: withDistractors(answer, wrongForms(p, s), 4, rng), answer, why: formWhy(p, s),
    accept: given => accepted.some(a => normalize(a) === normalize(given)),
  };
}

function prepStep(p: DaWoPattern, rng: () => number): Step {
  const verb = ['frage', 'antwort', 'satz'].includes(p.group);
  return {
    kind: 'prep',
    question: verb ? `Welche Präposition gehört zu „${plainWord(p)}“?` : 'Welche Präposition steckt in der Lücke?',
    options: shuffle([p.prep, ...p.wrong], rng), answer: p.prep,
    why: verb ? `**${plainWord(p)} ${p.prep}** + ${KASUS_NAME[p.kasus!]} = ${p.en}.`
      : p.group === 'wendung' ? `Feste Wendung: **${p.word}** = ${p.en}.`
      : p.group === 'ohne' ? `**${p.prep}** = ${p.en}.`
      : `Vom Sinn her passt nur **${p.prep}** (${p.en}).`,
  };
}

function bezugStep(p: DaWoPattern, r: Referent): Step {
  const stem = p.group === 'frage' ? 'wo(r)-' : 'da(r)-';
  const what = r.genus ? `**${r.text}**` : `**${r.text.replace(/[.!?]$/, '')}**: Das ist eine ganze Aussage. Sie`;
  return {
    kind: 'bezug', question: p.group === 'frage' ? 'Wonach fragt man hier?' : 'Wofür steht die Lücke?',
    options: [PERSON, SACHE], answer: r.person ? PERSON : SACHE,
    why: r.person
      ? `${what}: Das ${r.genus === 'p' ? 'sind Personen' : 'ist eine Person'}. Dann bleibt die Präposition ein eigenes Wort.`
      : r.genus ? `${what}: Das ${r.genus === 'p' ? 'sind Sachen' : 'ist eine Sache'}. Dann nimmt man ein Wort mit **${stem}**.`
      : `${what} zählt wie eine Sache. Dann nimmt man ein Wort mit **${stem}**.`,
  };
}

function satzStep(s: DaWoSentence): Step {
  return {
    kind: 'satz', question: 'Wie geht es nach dem Komma weiter?', options: KONNEKTOREN, answer: s.konnektor!,
    why: s.konnektor === 'dass'
      ? '**dass** leitet eine Aussage ein. **ob** steht nur bei einer offenen Ja/Nein-Frage, **was** nur, wenn im Nebensatz etwas fehlt.'
      : '**ob** leitet eine offene Frage ein: Die Antwort ist noch nicht klar. **dass** steht bei einer Aussage.',
  };
}

function damitSteps(p: DaWoPattern, s: DaWoSentence, rng: () => number): Step[] {
  const ziel = p.id === 'damit-ziel';
  return [
    {
      kind: 'damit', question: 'Was bedeutet „damit“ hier?', options: [ZIEL, MIT_SACHE], answer: ziel ? ZIEL : MIT_SACHE,
      why: ziel ? 'Nach dem Komma ist **damit** hier ein Konnektor: Es nennt das Ziel. Englisch: so that.' : 'Am Anfang eines neuen Satzes ist **damit** hier = mit + Sache aus dem Satz davor. Englisch: with it.',
    },
    {
      kind: 'verb', question: 'Wie geht der Satz weiter?', options: shuffle(s.gap, rng), answer: s.gap[0]!,
      why: ziel ? 'Der Konnektor **damit** leitet einen Nebensatz ein: Das Verb steht am Ende.' : '**damit** steht hier auf Position 1 im Hauptsatz: Das Verb kommt direkt danach auf Position 2.',
    },
  ];
}

export function buildSteps(p: DaWoPattern, s: DaWoSentence, opts: { formOnly?: boolean; rng?: () => number } = {}): Step[] {
  const rng = opts.rng ?? Math.random;
  if (p.group === 'damit') return damitSteps(p, s, rng);
  if (p.group === 'dort') {
    const wohin = s.gap[0] === 'dorthin';
    return [
      { kind: 'ort', question: 'Wo oder wohin?', options: ['Wo?', 'Wohin?'], answer: wohin ? 'Wohin?' : 'Wo?', why: wohin ? '**Wohin?** Bewegung zu einem Ziel.' : '**Wo?** Ein Ort, kein neues Ziel.' },
      formStep(p, s, undefined, rng),
    ];
  }
  if (opts.formOnly) return [formStep(p, s, `${plainWord(p)} ${p.prep} + ${KASUS_NAME[p.kasus!]}`, rng)];
  const asksPerson = p.group === 'frage' || p.group === 'antwort';
  return [
    ...(asksPerson ? [bezugStep(p, s.referent!)] : []),
    prepStep(p, rng),
    formStep(p, s, p.prep, rng),
    ...(s.konnektor ? [satzStep(s)] : []),
  ];
}

const MEANING: readonly Group[] = ['ohne', 'ersatz', 'lage', 'wendung'];

/** The card for a pattern's next sentence. `formOnly` = only the last decision. */
export function buildCard(p: DaWoPattern, seen: number, opts: { formOnly?: boolean; rng?: () => number } = {}): TrainerCard {
  const s = rotate(p.sentences, seen);
  const steps = buildSteps(p, s, opts);
  const form = formOf(p, s);
  const word = startsSentence(s.before) ? capital(form) : form;
  const show = (gap: string, konnektor: string, ref: string) =>
    `${s.before}${gap}${s.after}`.replace(REFERENT, ref).replace(/<\w+>/, konnektor);
  const verb = ['frage', 'antwort', 'satz'].includes(p.group);
  const person = s.referent?.person;
  return {
    patternId: p.id,
    level: p.level,
    ...(verb ? { label: plainWord(p), labelEn: p.en } : {}),
    prompts: steps.map(st => (st.kind === 'satz' ? show(word, '___', '$2') : show('_____', '…', '**$2**'))),
    solved: p.group === 'damit' ? show(`**${s.gap[0]}**`, '', '$2') : show(`**${word}**`, `**${s.konnektor}**`, '$2'),
    en: s.en,
    // Only the meaning tells darin from darauf, or seitdem from trotzdem.
    ...(MEANING.includes(p.group) ? { enAlways: true } : {}),
    ...(p.note ? { note: p.note }
      : p.group === 'frage' && !person ? { note: `„${p.prep} was“ hört man oft, es ist aber umgangssprachlich. Standard: ${wo(p.prep)}.` } : {}),
    summary: summary(p, s),
    steps,
  };
}

function summary(p: DaWoPattern, s: DaWoSentence): string {
  const who = s.referent?.person ? 'Person' : 'Sache';
  switch (p.group) {
    case 'frage': return `${plainWord(p)} ${p.prep}: Frage nach ${who} → ${formOf(p, s)}`;
    case 'antwort': return `${plainWord(p)} ${p.prep}: ${who} → ${formOf(p, s)}`;
    case 'satz': return `${plainWord(p)} ${p.prep} + Nebensatz → ${da(p.prep)}`;
    case 'ohne': return `${p.prep} + Pronomen (kein da-)`;
    case 'ersatz': return `${p.prep} → ${ERSATZ[p.prep]}`;
    case 'lage': return `${p.prep} + Sache → ${da(p.prep)}`;
    default: return p.word;
  }
}

/** Patterns of one mode. */
export const inGroups = (...groups: Group[]) => (p: DaWoPattern) => groups.includes(p.group);

// ── Spickzettel ──────────────────────────────────────────────────────────────

export interface FormRow { prep: string; kasus: string; wo: string; da: string; wen: string }

const row = (prep: string, kasus: ObjectCase | 'both'): FormRow => ({
  prep, wo: wo(prep), da: da(prep),
  kasus: kasus === 'both' ? 'Akkusativ / Dativ' : KASUS_NAME[kasus],
  wen: kasus === 'both' ? `${prep} wen / ${prep} wem` : `${prep} ${WER[kasus]}`,
});

/** Every preposition that forms compounds, for the table. */
export const FORM_ROWS: FormRow[] = [
  ...['an', 'auf', 'in', 'über', 'unter', 'vor'].map(p => row(p, 'both')),
  ...['durch', 'für', 'gegen', 'um'].map(p => row(p, 'akk')),
  ...['aus', 'bei', 'mit', 'nach', 'von', 'zu'].map(p => row(p, 'dat')),
];
