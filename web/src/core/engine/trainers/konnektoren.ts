// Konnektoren trainer — parser for TRAINER/konnektoren/muster.txt and the cards built from it.
// Two clauses are joined in steps: relation → connector → word order. Every word-order variant is
// generated from the clause's parts. Why the steps come in this order: README next to the content.

import { shuffle } from '@core/content/flashcards';
import { slug } from '@core/content/praepositionen';
import { normalize } from '@core/engine/grading';
import { TRAINER_LEVELS, rotate, type TrainerCard, type TrainerLevel, type TrainerPattern, type TrainerStep } from '@core/engine/trainer';

/** Where the verb goes after the connector. */
export type Klasse = 'neben' | 'haupt' | 'adverb' | 'infinitiv';
export const KLASSEN: Record<Klasse, { title: string; rule: string; words: string[] }> = {
  neben: {
    title: 'Nebensatz: Verb am Ende',
    rule: 'Das konjugierte Verb steht ganz am Ende.',
    words: ['weil', 'da', 'obwohl', 'dass', 'ob', 'wenn', 'falls', 'als', 'wann', 'während', 'bevor', 'nachdem', 'sobald', 'seit', 'bis', 'damit', 'sodass', 'indem', 'das'],
  },
  haupt: {
    title: 'Position 0: normaler Hauptsatz',
    rule: 'Der Konnektor zählt nicht mit. Erst Subjekt, dann Verb.',
    words: ['und', 'oder', 'aber', 'denn', 'sondern'],
  },
  adverb: {
    title: 'Position 1: Verb direkt danach',
    rule: 'Der Konnektor belegt Position 1. Erst Verb, dann Subjekt.',
    words: ['deshalb', 'deswegen', 'darum', 'trotzdem', 'dennoch', 'dann', 'danach', 'sonst', 'außerdem', 'inzwischen'],
  },
  infinitiv: {
    title: 'zu + Infinitiv: kein Subjekt',
    rule: 'Kein Subjekt und kein konjugiertes Verb. Am Ende steht zu + Infinitiv.',
    words: ['um…zu', 'ohne…zu', 'statt…zu'],
  },
};

/** What the second clause is for the first one: option text + explanation. */
export const RELATIONEN = {
  grund: ['Grund', 'Er sagt, **warum** Satz 1 so ist.'],
  folge: ['Folge', 'Er ist das normale Ergebnis von Satz 1.'],
  sonstfolge: ['Folge, wenn man es nicht tut', 'Das passiert, wenn man Satz 1 **nicht** macht.'],
  zweck: ['Ziel (wozu?)', 'Er sagt, **wozu** man Satz 1 macht.'],
  gegengrund: ['Gegengrund', 'Er spricht eigentlich gegen Satz 1, ändert aber nichts daran.'],
  unerwartet: ['überraschendes Ergebnis', 'Nach Satz 1 erwartet man eigentlich etwas anderes.'],
  gegensatz: ['Gegensatz', 'Er steht im Kontrast zu Satz 1.'],
  korrektur: ['Korrektur nach „nicht“', 'Satz 1 sagt, was **nicht** stimmt. Satz 2 sagt, was stimmt.'],
  zusatz: ['Zusatz', 'Es kommt einfach noch etwas dazu.'],
  alternative: ['andere Möglichkeit', 'Es gilt das eine oder das andere.'],
  bedingung: ['Bedingung', 'Nur in diesem Fall gilt Satz 1.'],
  mittel: ['Methode (wie?)', 'Er sagt, **wie** man Satz 1 erreicht.'],
  fehlt: ['etwas, was dabei fehlt', 'Man erwartet es, aber es passiert nicht.'],
  ersatz: ['etwas, was man nicht wählt', 'Man macht Satz 1 und **nicht** das andere.'],
  einmal: ['Zeit: einmal früher', 'Es war ein einziges Mal oder eine einzige Zeit in der Vergangenheit.'],
  wiederholt: ['Zeit: immer wieder', 'Es passiert nicht nur einmal, sondern jedes Mal.'],
  gleichzeitig: ['Zeit: gleichzeitig', 'Beides passiert zur selben Zeit.'],
  vorher: ['Zeit: passiert vor Satz 1', 'Das passiert zuerst, Satz 1 kommt später.'],
  spaeter: ['Zeit: passiert nach Satz 1', 'Zuerst passiert Satz 1, dieser Satz kommt später.'],
  start: ['Zeit: Anfang', 'Ab diesem Moment gilt Satz 1, und er gilt noch heute.'],
  ende: ['Zeit: Ende', 'So lange dauert Satz 1.'],
  inhalt: ['Inhalt (was?)', 'Er sagt, **was** man glaubt, sagt, hofft oder weiß.'],
  janein: ['offene Ja/Nein-Frage', 'Die Antwort wäre **ja** oder **nein**.'],
  zeitfrage: ['Frage nach dem Zeitpunkt', 'Die Antwort wäre eine Uhrzeit oder ein Tag.'],
  nomen: ['Information zu einem Nomen', 'Er beschreibt das Nomen aus Satz 1 genauer.'],
} satisfies Record<string, [label: string, why: string]>;
export type Relation = keyof typeof RELATIONEN;

export interface KonnSentence {
  /** First clause without its final punctuation. */
  main: string;
  end: '.' | '?';
  subj: string;
  verb: string;
  /** Separable prefix of the finite verb ("an"), or ''. */
  prefix: string;
  /** Everything between verb and second verb part; may be ''. */
  rest: string;
  /** Participle or infinitive, or ''. `an~rufen` marks a separable infinitive. */
  part: string;
  /** Second clause as shown before joining, where it isn't simply the main clause. */
  raw: string | null;
  en: string;
}

export interface KonnPattern extends TrainerPattern {
  /** Connector as in KLASSEN: "wenn", "um…zu". */
  word: string;
  /** Remark that tells two meanings apart: "Bedingung". */
  sense: string | null;
  relation: Relation;
  gloss: string;
  rule: string;
  note: string | null;
  wrong: string[];
  wrongRelations: Relation[];
  sentences: KonnSentence[];
}

const CLASS_OF = new Map((Object.keys(KLASSEN) as Klasse[]).flatMap(k => KLASSEN[k].words.map(w => [w, k] as const)));
export function klasseOf(word: string): Klasse {
  const k = CLASS_OF.get(word);
  if (!k) throw new Error(`Unbekannter Konnektor: ${word}`);
  return k;
}

const MODAL = /^(will|willst|wollen|wollt|wollte|wollten)$/;
/** Also adverbs or pronouns that take the verb right after them ("damit verstehst du mich",
 *  "da fährt kein Zug", "das habe ich gekauft"), so that order can't be offered as wrong. */
const HOMONYMS = ['da', 'damit', 'das'];

// ── word order ───────────────────────────────────────────────────────────────

const join = (...parts: string[]) => parts.filter(Boolean).join(' ');
const upper = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const infinitive = (s: KonnSentence) => s.part.replace('~', '');
const zuInfinitive = (s: KonnSentence) => (s.part.includes('~') ? s.part.replace('~', 'zu') : `zu ${s.part}`);

export type Order = 'normal' | 'inversion' | 'ende' | 'zuFrueh' | 'zu' | 'ohneZu' | 'zuFalsch' | 'mitSubjekt';
/** The second clause in the given (right or wrong) order. */
export function clause(s: KonnSentence, order: Order): string {
  const part = infinitive(s);
  const joined = s.prefix + s.verb;
  switch (order) {
    case 'normal': return join(s.subj, s.verb, s.rest, part, s.prefix);
    case 'inversion': return join(s.verb, s.subj, s.rest, part, s.prefix);
    case 'ende': return join(s.subj, s.rest, part, joined);
    case 'zuFrueh': return join(s.subj, s.rest, joined, part);
    case 'zu': return join(s.rest, zuInfinitive(s));
    case 'ohneZu': return join(s.rest, part);
    case 'zuFalsch': return s.part.includes('~') ? join(s.rest, 'zu', part) : join('zu', s.rest, part);
    case 'mitSubjekt': return MODAL.test(s.verb) ? join(s.subj, s.rest, part, s.verb) : join(s.subj, s.rest, joined);
  }
}

const RIGHT: Record<Klasse, Order> = { neben: 'ende', haupt: 'normal', adverb: 'inversion', infinitiv: 'zu' };
function wrongOrders(word: string): Order[] {
  const k = klasseOf(word);
  if (k === 'infinitiv') return ['ohneZu', 'zuFalsch', 'mitSubjekt'];
  if (HOMONYMS.includes(word)) return ['normal', 'zuFrueh'];
  return (['normal', 'inversion', 'ende'] as const).filter(o => o !== RIGHT[k]);
}

/** The joined second clause in its correct order. */
export const rightClause = (word: string, s: KonnSentence) => clause(s, RIGHT[klasseOf(word)]);

/** Connector as an option: "um … zu". */
export const showWord = (word: string) => word.replace('…', ' … ');
/** Connector as it opens the clause: "um". */
const head = (word: string) => word.split('…')[0]!;
/** "und"/"oder" join main clauses without a comma. */
const comma = (word: string) => (word === 'und' || word === 'oder' ? '' : ',');

/** The second clause before joining: a sentence of its own. */
export function rawClause(p: KonnPattern, s: KonnSentence): string {
  if (s.raw) return s.raw;
  return p.relation === 'janein' ? `${upper(clause(s, 'inversion'))}?` : `${upper(clause(s, 'normal'))}.`;
}

/** Finished sentence with connector and verb in bold. */
export function solvedSentence(p: KonnPattern, s: KonnSentence): string {
  const k = klasseOf(p.word);
  const w = head(p.word);
  const verb = `**${s.verb}**`;
  const part = infinitive(s);
  const second = {
    neben: join(`**${w}**`, s.subj, s.rest, part, `**${s.prefix}${s.verb}**`),
    haupt: join(`**${w}**`, s.subj, verb, s.rest, part, s.prefix),
    adverb: join(`**${w} ${s.verb}**`, s.subj, s.rest, part, s.prefix),
    infinitiv: join(`**${w}**`, s.rest, `**${zuInfinitive(s)}**`),
  }[k];
  return `${s.main}${comma(p.word)} ${second}${s.end}`;
}

// ── parser ───────────────────────────────────────────────────────────────────

function parseSentence(line: string): KonnSentence {
  const m = line.match(/^(.+?)(\?)? \+ (.+?)(?: \{(.+)\})? = (.+)$/);
  if (!m) throw new Error(`Satz braucht „Satz 1 + Satz 2 = English“: ${line}`);
  const f = m[3]!.split(' / ').map(x => x.trim());
  if (f.length < 3 || f.length > 4 || f.some(x => !x)) throw new Error(`Satz 2 braucht Subjekt / Verb / Rest [/ Partizip oder Infinitiv]: ${line}`);
  const [verb, prefix = ''] = f[1]!.split('~');
  return { main: m[1]!, end: m[2] ? '?' : '.', subj: f[0]!, verb: verb!, prefix, rest: f[2]!, part: f[3] ?? '', raw: m[4] ?? null, en: m[5]! };
}

function checkSentence(p: KonnPattern, s: KonnSentence): void {
  const at = `${p.id}: ${s.main}`;
  const k = klasseOf(p.word);
  if (k === 'infinitiv' && !s.part) throw new Error(`Infinitiv fehlt: ${at}`);
  if (HOMONYMS.includes(p.word) && !s.part) throw new Error(`„${p.word}“ braucht ein zweiteiliges Verb: ${at}`);
  if (k === 'infinitiv' && !MODAL.test(s.verb) && !s.raw) throw new Error(`{Satz 2 allein} fehlt: ${at}`);
  if (p.word === 'nachdem' && !s.raw) throw new Error(`{Satz 2 im Präsens} fehlt: ${at}`);
}

function relation(name: string): Relation {
  if (!Object.hasOwn(RELATIONEN, name)) throw new Error(`Unbekannte Beziehung: ${name}`);
  return name as Relation;
}

/** muster.txt → patterns. Throws on anything malformed, so a typo fails the build. */
export function parseKonnektoren(text: string): KonnPattern[] {
  const out: KonnPattern[] = [];
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('//')) continue;
    const current = out.at(-1);
    if (line.startsWith('# ')) {
      const f = line.slice(2).split('|').map(x => x.trim());
      if (f.length !== 6) throw new Error(`Kopfzeile braucht 6 Felder: ${line}`);
      const [title, rel, level, gloss, wrong, wrongRel] = f as [string, string, string, string, string, string];
      const [, word, sense] = title.match(/^(\S+)(?: \((.+)\))?$/) ?? [];
      if (!word) throw new Error(`Konnektor nicht lesbar: ${line}`);
      klasseOf(word);
      if (!TRAINER_LEVELS.includes(level as TrainerLevel)) throw new Error(`Unbekanntes Niveau: ${line}`);
      out.push({
        id: slug(title), word, sense: sense ?? null, relation: relation(rel), level: level as TrainerLevel, gloss, rule: '', note: null,
        wrong: wrong.split(/\s+/), wrongRelations: wrongRel.split(/\s+/).map(relation), sentences: [],
      });
    } else if (!current) throw new Error(`Zeile vor der ersten Kopfzeile: ${line}`);
    else if (line.startsWith('> ')) current.rule = line.slice(2);
    else if (line.startsWith('! ')) current.note = line.slice(2);
    else {
      const s = parseSentence(line);
      checkSentence(current, s);
      current.sentences.push(s);
    }
  }
  return out;
}

// ── cards ────────────────────────────────────────────────────────────────────

export type StepKind = 'beziehung' | 'konnektor' | 'zeitform' | 'wortstellung' | 'verb';
export const STEP_NAME: Record<StepKind, string> = {
  beziehung: 'Bedeutung', konnektor: 'Konnektor', zeitform: 'Zeitform', wortstellung: 'Wortstellung', verb: 'Verb erkennen',
};
type Step = TrainerStep & { kind: StepKind };

/** verbinden = relation → connector → word order · satzbau = word order only ·
 *  erkennen = the finished clause is shown and its word order decides the connector. */
export type View = 'verbinden' | 'satzbau' | 'erkennen';

function orderWhy(p: KonnPattern, s: KonnSentence): string {
  const w = head(p.word);
  switch (klasseOf(p.word)) {
    case 'neben':
      return `**${w}** leitet einen Nebensatz ein: Das konjugierte Verb **${s.prefix}${s.verb}** steht ganz am Ende${s.prefix ? ' und wird nicht getrennt' : ''}.`;
    case 'haupt':
      return `**${w}** steht auf Position 0 und zählt nicht mit. Danach kommt ein normaler Hauptsatz: erst **${s.subj}**, dann **${s.verb}**.`;
    case 'adverb':
      return `**${w}** steht auf Position 1. Das Verb **${s.verb}** kommt direkt danach, erst dann **${s.subj}**.`;
    case 'infinitiv':
      return `Nach **${w}** gibt es kein Subjekt und kein konjugiertes Verb. Am Ende steht **${zuInfinitive(s)}**${s.part.includes('~') ? ': Bei trennbaren Verben steht „zu“ in der Mitte' : ''}.`;
  }
}

function orderStep(p: KonnPattern, s: KonnSentence, rng: () => number): Step {
  const answer = rightClause(p.word, s);
  // After the tense step the clause is shown in its new tense, no longer in the present.
  const from = p.word === 'nachdem' ? `${upper(clause(s, 'normal'))}.` : rawClause(p, s);
  return {
    kind: 'wortstellung', question: 'Wie geht der Satz weiter?', hint: from,
    options: shuffle([answer, ...wrongOrders(p.word).map(o => clause(s, o))], rng), answer, why: orderWhy(p, s),
    accept: given => [answer, `${head(p.word)} ${answer}`].some(a => normalize(a) === normalize(given)),
  };
}

const PLUSQUAMPERFEKT = /^(hatte|war)/;
function tenseStep(s: KonnSentence): Step {
  const past = PLUSQUAMPERFEKT.test(s.verb);
  return {
    kind: 'zeitform', question: 'Welche Zeitform braucht der Satz mit „nachdem“?',
    options: ['Präsens', 'Perfekt', 'Plusquamperfekt'], answer: past ? 'Plusquamperfekt' : 'Perfekt',
    why: `Der Satz mit „nachdem“ liegt eine Stufe weiter zurück. Satz 1 ist ${past ? 'in der Vergangenheit → **Plusquamperfekt**' : 'im Präsens → **Perfekt**'}: **${s.verb} … ${s.part}**.`,
  };
}

/** For "erkennen": one connector from each *other* class, so that word order alone decides.
 *  Left out: dass, ob, wann, das, indem (nothing to confuse them with) and und/oder (no comma). */
export const KONTRAST: Record<string, [string, string, string]> = {
  weil: ['denn', 'deshalb', 'um…zu'], da: ['denn', 'deshalb', 'um…zu'], sodass: ['denn', 'deshalb', 'um…zu'], damit: ['denn', 'deshalb', 'um…zu'],
  obwohl: ['aber', 'trotzdem', 'ohne…zu'], während: ['aber', 'inzwischen', 'ohne…zu'],
  als: ['und', 'dann', 'um…zu'], wenn: ['oder', 'sonst', 'um…zu'], falls: ['oder', 'sonst', 'um…zu'],
  bevor: ['und', 'danach', 'um…zu'], nachdem: ['und', 'danach', 'um…zu'], sobald: ['und', 'dann', 'um…zu'], seit: ['und', 'dann', 'um…zu'], bis: ['und', 'dann', 'um…zu'],
  denn: ['weil', 'deshalb', 'um…zu'], aber: ['obwohl', 'trotzdem', 'ohne…zu'], sondern: ['obwohl', 'trotzdem', 'statt…zu'],
  deshalb: ['weil', 'denn', 'um…zu'], deswegen: ['weil', 'denn', 'um…zu'], darum: ['weil', 'denn', 'um…zu'],
  trotzdem: ['obwohl', 'aber', 'ohne…zu'], dennoch: ['obwohl', 'aber', 'ohne…zu'],
  dann: ['nachdem', 'und', 'um…zu'], danach: ['nachdem', 'und', 'um…zu'], sonst: ['wenn', 'oder', 'um…zu'],
  außerdem: ['weil', 'und', 'um…zu'], inzwischen: ['während', 'und', 'um…zu'],
  'um…zu': ['damit', 'denn', 'deshalb'], 'ohne…zu': ['obwohl', 'aber', 'trotzdem'], 'statt…zu': ['obwohl', 'sondern', 'trotzdem'],
};
export const canRecognise = (p: KonnPattern) => p.word in KONTRAST;

const VERB_PLACE: Record<Klasse, string> = {
  neben: 'ganz am Ende', haupt: 'direkt nach dem Subjekt', adverb: 'direkt nach der Lücke', infinitiv: 'gar nicht: nur zu + Infinitiv',
};

function recogniseSteps(p: KonnPattern, s: KonnSentence, rng: () => number): Step[] {
  const k = klasseOf(p.word);
  const w = head(p.word);
  const seen: Record<Klasse, string> = {
    neben: `**${s.prefix}${s.verb}** steht ganz am Ende.`,
    haupt: `Erst kommt das Subjekt **${s.subj}**, dann das Verb **${s.verb}**.`,
    adverb: `**${s.verb}** kommt sofort, noch vor dem Subjekt **${s.subj}**.`,
    infinitiv: `Es gibt kein Subjekt, am Ende steht **${zuInfinitive(s)}**.`,
  };
  return [
    { kind: 'verb', question: 'Wo steht das konjugierte Verb nach der Lücke?', options: Object.values(VERB_PLACE), answer: VERB_PLACE[k], why: seen[k] },
    {
      kind: 'konnektor', question: 'Welcher Konnektor passt zu dieser Wortstellung?',
      options: shuffle([p.word, ...KONTRAST[p.word]!].map(head), rng), answer: w,
      why: `${orderWhy(p, s)} Die anderen brauchen eine andere Wortstellung.`,
    },
  ];
}

function joinSteps(p: KonnPattern, s: KonnSentence, rng: () => number): Step[] {
  const [label, why] = RELATIONEN[p.relation];
  return [
    {
      kind: 'beziehung', question: 'Welche Rolle hat der Satz in Klammern?',
      options: shuffle([label, ...p.wrongRelations.map(r => RELATIONEN[r][0])], rng), answer: label, why,
    },
    {
      kind: 'konnektor', question: 'Welcher Konnektor passt?',
      options: shuffle([p.word, ...p.wrong].map(showWord), rng), answer: showWord(p.word), why: `**${showWord(p.word)}** = ${p.gloss}. ${p.rule}`,
    },
    ...(p.word === 'nachdem' ? [tenseStep(s)] : []),
    orderStep(p, s, rng),
  ];
}

function promptFor(kind: StepKind, p: KonnPattern, s: KonnSentence): string {
  const raw = `(${rawClause(p, s)})`;
  const joined = `${s.main}${comma(p.word)} **${head(p.word)}** _____`;
  switch (kind) {
    case 'beziehung': return `${s.main} **+** ${raw}`;
    // No comma yet: its absence would give "und" and "oder" away.
    case 'konnektor': return `${s.main} ___ ${raw}`;
    case 'zeitform': return `${joined} ${raw}`;
    default: return `${joined}${s.end}`;
  }
}

export function buildCard(p: KonnPattern, seen: number, opts: { view?: View; rng?: () => number } = {}): TrainerCard {
  const { view = 'verbinden', rng = Math.random } = opts;
  const s = rotate(p.sentences, seen);
  const steps = view === 'satzbau' ? [orderStep(p, s, rng)] : view === 'erkennen' ? recogniseSteps(p, s, rng) : joinSteps(p, s, rng);
  const shown = `${s.main}, ___ ${rightClause(p.word, s)}${s.end}`;
  return {
    patternId: p.id,
    level: p.level,
    prompts: steps.map(st => (view === 'erkennen' ? shown : promptFor(st.kind, p, s))),
    solved: solvedSentence(p, s),
    en: s.en,
    // "…" instead of the connector = the German clauses are clear enough and English would tell.
    enAlways: !s.en.includes('…'),
    ...(p.note ? { note: p.note } : {}),
    summary: `${showWord(p.word)} (${p.sense ?? p.gloss}) → ${KLASSEN[klasseOf(p.word)].title}`,
    steps,
  };
}

// ── modes ────────────────────────────────────────────────────────────────────

export type Thema = 'grund' | 'gegensatz' | 'zeit';
const THEMEN: Record<Thema, Relation[]> = {
  grund: ['grund', 'folge', 'sonstfolge', 'zweck', 'mittel'],
  gegensatz: ['gegengrund', 'unerwartet', 'gegensatz', 'korrektur', 'fehlt', 'ersatz'],
  zeit: ['einmal', 'wiederholt', 'zeitfrage', 'gleichzeitig', 'vorher', 'spaeter', 'start', 'ende'],
};
export const inThema = (t: Thema) => (p: KonnPattern) => THEMEN[t].includes(p.relation);
