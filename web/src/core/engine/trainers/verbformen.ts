// Konjunktiv II & Passiv trainer — parser for TRAINER/verbformen/muster.txt (format: README
// there) and buildCard. All verb forms, wrong options and explanations are computed from the
// verb table in verbformen-verben.ts.

import { shuffle } from '@core/content/flashcards';
import { KASUS_NAME, PRONOUNS, contract, declinePhrase, parseDeterminer, type Genus, type Kasus, type PronounCase } from '@core/engine/deklination';
import { normalize } from '@core/engine/grading';
import { TRAINER_LEVELS, rotate, withDistractors, type TrainerCard, type TrainerLevel, type TrainerPattern, type TrainerStep } from '@core/engine/trainer';
import {
  MODALS, PERSONS, PERSON_NAME, konjunktiv2, konjunktivForms, praesens, praeteritum, verb, wrongParticiples,
  type Person, type Verb,
} from './verbformen-verben';

const KONJ = ['bitte', 'wunsch', 'rat', 'irreal', 'real', 'gleichzeitig', 'vorher', 'damals'] as const;
const PASSIV = ['zeit', 'modal', 'wahl', 'kein', 'umform', 'man', 'agens'] as const;
export type Art = (typeof KONJ)[number] | (typeof PASSIV)[number];
type KonjArt = (typeof KONJ)[number];

const TENSES = ['präs', 'prät', 'perf', 'zust', 'zustprät'] as const;
export type Tense = (typeof TENSES)[number];

/** Noun phrase that changes its case: <m der Wagen>, <dat x ich>, <von f meine Oma>. */
export interface Phrase {
  /** "dat", a preposition, or null (nominative in the passive, accusative after "man"). */
  mark: string | null;
  genus: Genus | 'x';
  det: string | null;
  adj: string | null;
  noun: string;
  nounForm: string;
}

export interface VfSentence {
  /** Sentence with {F} = finite verb, {R} = rest of the verb group, {S} = noun phrase. */
  text: string;
  en: string;
  verb: string | null;
  modal: string | null;
  tense: Tense | null;
  person: Person;
  /** Passive without a subject: always 3rd person singular. */
  noSubject: boolean;
  phrase: Phrase | null;
  /** Word in the sentence that decides the first step ("seit gestern"). */
  signal: string | null;
}

export interface VfPattern extends TrainerPattern {
  title: string;
  art: Art;
  note: string | null;
  sentences: VfSentence[];
}

export const isKonjunktiv = (p: VfPattern) => (KONJ as readonly string[]).includes(p.art);

// ── parser ───────────────────────────────────────────────────────────────────

function parsePhrase(token: string, line: string): Phrase {
  const w = token.split(' ');
  const mark = /^[mfnpx]$/.test(w[0]!) ? null : w.shift()!;
  if (mark && !['dat', 'von', 'durch'].includes(mark)) throw new Error(`Unbekannte Markierung „${mark}“: ${line}`);
  const genus = w.shift() as Phrase['genus'];
  if (!/^[mfnpx]$/.test(genus ?? '')) throw new Error(`Genus fehlt: ${line}`);
  if (genus === 'x') {
    const noun = w.join(' ');
    if (!PRONOUNS[noun]) throw new Error(`Unbekanntes Pronomen: ${line}`);
    return { mark, genus, det: null, adj: null, noun, nounForm: noun };
  }
  const det = w[0] && parseDeterminer(w[0]) ? w.shift()! : null;
  const adj = /^[a-zäöü]/.test(w[0] ?? '') ? w.shift()! : null;
  if (!det && !adj) throw new Error(`Nichts zu deklinieren: ${line}`);
  // The nominative article is redundant with the gender on purpose: it catches typos.
  if (det && declinePhrase(det, null, genus, 'nom') !== det) throw new Error(`„${det}“ passt nicht zum Genus ${genus}: ${line}`);
  if (w.length !== 1 || !/^[A-ZÄÖÜ]/.test(w[0]!)) throw new Error(`Nomen fehlt: ${line}`);
  const [noun, nounForm = noun] = w[0]!.split('/');
  return { mark, genus, det, adj, noun: noun!, nounForm: nounForm! };
}

function parseSentence(line: string, art: Art): VfSentence {
  const eq = line.indexOf(' = ');
  if (eq < 0) throw new Error(`Satz ohne „= English“: ${line}`);
  const en = line.slice(eq + 3).trim();
  let text = line.slice(0, eq).trim();
  const out: VfSentence = { text, en, verb: null, modal: null, tense: null, person: 'er', noSubject: false, phrase: null, signal: null };

  const signal = text.match(/~([^~]+)~/);
  if (signal) out.signal = signal[1]!;
  text = text.replace(/~/g, '');

  const phrase = text.match(/<([^>]+)>/);
  if (phrase) {
    out.phrase = parsePhrase(phrase[1]!, line);
    text = text.replace(phrase[0], '{S}');
  }
  if ((art === 'agens') !== ['von', 'durch'].includes(out.phrase?.mark ?? '')) throw new Error(`von/durch gehört zu „agens“ (und nur dazu): ${line}`);

  const token = text.match(/\[([^\]]+)\]/);
  if (art === 'agens') {
    if (token) throw new Error(`„agens“ hat keine Verblücke: ${line}`);
    return { ...out, text };
  }
  if (!token) throw new Error(`Satz ohne [Verb]: ${line}`);
  const w = token[1]!.split(' ');
  const [inf, mod] = w.shift()!.split('+') as [string, string?];
  out.verb = verb(inf).inf;
  if (mod) out.modal = mod;
  if (!(KONJ as readonly string[]).includes(art)) {
    if (MODALS.includes(w[0]!)) out.modal = w.shift()!;
    out.tense = w.shift() as Tense;
    if (!TENSES.includes(out.tense)) throw new Error(`Unbekannte Zeit: ${line}`);
  }
  if (out.modal && !MODALS.includes(out.modal)) throw new Error(`Unbekanntes Modalverb: ${line}`);
  if (w[0] === '-') out.noSubject = true;
  else out.person = w[0] as Person;
  if (w.length !== 1 || !PERSONS.includes(out.person)) throw new Error(`Person fehlt oder ist unbekannt: ${line}`);

  const split = text.includes('{}');
  text = text.replace(token[0], split ? '{F}' : '{R} {F}').replace('{}', '{R}');
  const needsRest = groupOf(art, { ...out, text }).rest !== '';
  if (!needsRest && split) throw new Error(`{} ohne zweiten Verbteil: ${line}`);
  if (!needsRest) text = text.replace('{R} ', '');
  // A verb group in one gap is only possible at the end of a clause.
  else if (!split && !/\{F\}[,.!?]/.test(text)) throw new Error(`{} für den zweiten Verbteil fehlt: ${line}`);
  return { ...out, text };
}

/** muster.txt → patterns. Throws on anything malformed, so a typo fails the build. */
export function parseVerbformen(source: string): VfPattern[] {
  const out: VfPattern[] = [];
  for (const raw of source.split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('//')) continue;
    const current = out.at(-1);
    if (line.startsWith('# ')) {
      const f = line.slice(2).split('|').map(s => s.trim());
      const [id, title, level, art] = f as [string, string, TrainerLevel, Art];
      if (f.length !== 4 || !/^[a-z0-9-]+$/.test(id) || !TRAINER_LEVELS.includes(level) || !([...KONJ, ...PASSIV] as string[]).includes(art)) {
        throw new Error(`Kopfzeile: # id | Titel | Niveau | Art, nicht: ${line}`);
      }
      out.push({ id, title, level, art, note: null, sentences: [] });
    } else if (!current) {
      throw new Error(`Zeile vor der ersten Kopfzeile: ${line}`);
    } else if (line.startsWith('! ')) {
      current.note = line.slice(2);
    } else {
      current.sentences.push(parseSentence(line, current.art));
    }
  }
  return out;
}

// ── verb groups ──────────────────────────────────────────────────────────────

/** Finite verb + the part at the end of the clause: { fin: 'ist', rest: 'repariert worden' }. */
export interface Group {
  fin: string;
  rest: string;
}
const group = (fin: string, rest = ''): Group => ({ fin, rest });

const WERDEN = verb('werden');
const SEIN = verb('sein');
const HABEN = verb('haben');

export type Bau = 'eigen' | 'wuerde' | 'haette' | 'waere' | 'inf2' | 'indikativ';
const BAU_LABEL: Record<Exclude<Bau, 'indikativ'>, string> = {
  eigen: 'eigene Form (1 Wort)', wuerde: 'würde + Infinitiv', haette: 'hätte + Partizip II', waere: 'wäre + Partizip II', inf2: 'hätte + 2 Infinitive',
};

const isPast = (art: Art) => art === 'damals' || art === 'vorher';

/** Which building a sentence needs — follows from situation and verb, so it's never in the data. */
export function bauOf(art: KonjArt, v: Verb, modal: string | null): Bau {
  if (modal) return 'inf2';
  if (isPast(art)) return v.aux === 'sein' ? 'waere' : 'haette';
  if (art === 'real') return 'indikativ';
  return v.own === 'nie' ? 'wuerde' : 'eigen';
}

export function konjGroup(bau: Bau, v: Verb, p: Person, modal: string | null = null): Group {
  switch (bau) {
    case 'eigen': return group(konjunktiv2(v, p));
    case 'wuerde': return group(konjunktiv2(WERDEN, p), v.inf);
    case 'haette': return group(konjunktiv2(HABEN, p), v.part);
    case 'waere': return group(konjunktiv2(SEIN, p), v.part);
    case 'inf2': return group(konjunktiv2(HABEN, p), `${v.inf} ${modal}`);
    case 'indikativ': return group(praesens(v, p));
  }
}

export function passivGroup(v: Verb, t: Tense, p: Person, modal: string | null = null): Group {
  if (modal) return group(t === 'prät' ? praeteritum(verb(modal), p) : praesens(verb(modal), p), `${v.part} werden`);
  switch (t) {
    case 'präs': return group(praesens(WERDEN, p), v.part);
    case 'prät': return group(praeteritum(WERDEN, p), v.part);
    case 'perf': return group(praesens(SEIN, p), `${v.part} worden`);
    case 'zust': return group(praesens(SEIN, p), v.part);
    case 'zustprät': return group(praeteritum(SEIN, p), v.part);
  }
}

export function aktivGroup(v: Verb, t: Tense, p: Person, modal: string | null = null): Group {
  if (modal) return group(t === 'prät' ? praeteritum(verb(modal), p) : praesens(verb(modal), p), v.inf);
  if (t === 'perf') return group(praesens(v.aux === 'sein' ? SEIN : HABEN, p), v.part);
  return group(t === 'prät' ? praeteritum(v, p) : praesens(v, p), v.prefix);
}

/** The right verb group of a sentence. */
export function groupOf(art: Art, s: VfSentence): Group {
  const v = verb(s.verb!);
  if ((KONJ as readonly string[]).includes(art)) return konjGroup(bauOf(art as KonjArt, v, s.modal), v, s.person, s.modal);
  if (art === 'kein' || art === 'man') return aktivGroup(v, s.tense!, s.person, s.modal);
  return passivGroup(v, s.tense!, s.person, s.modal);
}

// ── rendering ────────────────────────────────────────────────────────────────

const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
/** Is the slot the first word of a sentence? */
const startsSentence = (text: string, slot: string) => /(^|[.!?→])\s*$/.test(text.slice(0, text.indexOf(slot)));

type Slots = Partial<Record<'F' | 'R' | 'S', string | null>>;

/** Puts forms (bold), gaps (null) or nothing (missing) into the slots. */
function render(art: Art, text: string, slots: Slots): string {
  let out = text;
  for (const k of ['F', 'R', 'S'] as const) {
    const slot = `{${k}}`;
    if (!out.includes(slot)) continue;
    const val = slots[k];
    if (val === undefined) out = out.replace(new RegExp(` ?\\{${k}\\}`), '').trimStart();
    else if (val === null) out = out.replace(slot, k === 'F' ? '___' : '_____');
    else out = out.replace(slot, /_/.test(val) ? val : `**${startsSentence(text, slot) ? cap(val) : val}**`);
  }
  // "→" would be read aloud, so the finished line names the second sentence instead.
  return out.replace(' → ', art === 'man' ? ' Mit „man“: ' : ' Passiv: ');
}

const isFinal = (s: VfSentence) => s.text.includes('{R} {F}');

/** A verb group as an option: "würde … helfen", at the end of a clause "helfen würde". */
function showGroup(s: VfSentence, g: Group): string {
  const text = !g.rest ? g.fin : isFinal(s) || /\{F\}[,.!?]/.test(s.text) ? `${g.rest} ${g.fin}` : `${g.fin} … ${g.rest}`;
  return startsSentence(s.text, '{F}') ? cap(text) : text;
}

/** Typed verb group: either order, with or without "…". */
const matches = (given: string, groups: readonly Group[]) =>
  groups.flatMap(g => [`${g.fin} ${g.rest}`, `${g.rest} ${g.fin}`]).some(a => normalize(a) === normalize(given));

export function phraseForm(p: Phrase, k: Kasus): string {
  if (p.genus === 'x') return PRONOUNS[p.noun]![k as PronounCase];
  const changed = p.genus === 'p' ? k === 'dat' : k !== 'nom';
  return `${declinePhrase(p.det, p.adj, p.genus, k)} ${changed ? p.nounForm : p.noun}`;
}

// ── steps: Konjunktiv II ─────────────────────────────────────────────────────

export const STEP_NAME: Record<string, string> = {
  sit: 'Bedeutung',
  bau: 'Bauart (würde …)',
  konj: 'Verbform',
  wahl: 'Aktiv oder Passiv',
  zeit: 'Zeit und Art',
  kasus: 'Kasus',
  hilf: 'werden / sein',
  verb: 'Partizip & Co.',
  agens: 'von oder durch',
};

const SIT_LABEL: Record<KonjArt, string> = {
  bitte: 'höfliche Bitte', wunsch: 'Wunsch für jetzt', rat: 'Rat', irreal: 'irreal, jetzt', real: 'real möglich',
  damals: 'irreal, früher', gleichzeitig: 'gleichzeitig', vorher: 'vorher',
};
/** Never offers two that overlap (a wish is irreal too, "hätte gern" is a request and a wish). */
const SIT_OPTIONS: Record<KonjArt, KonjArt[]> = {
  bitte: ['bitte', 'rat', 'damals'],
  wunsch: ['wunsch', 'rat', 'damals'],
  rat: ['rat', 'bitte', 'damals'],
  irreal: ['irreal', 'damals', 'real'],
  real: ['irreal', 'damals', 'real'],
  damals: ['irreal', 'damals', 'real'],
  gleichzeitig: ['gleichzeitig', 'vorher'],
  vorher: ['gleichzeitig', 'vorher'],
};
const SIT_WHY: Record<KonjArt, string> = {
  bitte: 'Du möchtest etwas von jemandem. Mit **Konjunktiv II** klingt die Bitte höflich.',
  wunsch: 'So ist es **jetzt nicht**, aber man hätte es gern: Wunsch → **Konjunktiv II**.',
  rat: 'Du sagst, was du für richtig hältst: ein **Rat** → **Konjunktiv II**.',
  irreal: 'Das ist nur gedacht, **jetzt** ist es anders → **Konjunktiv II der Gegenwart**.',
  real: 'Das kann wirklich so kommen, der andere Satzteil steht im **Indikativ** → auch hier **Indikativ**.',
  damals: 'Es geht um **früher**, und in Wirklichkeit war es anders → **Konjunktiv II der Vergangenheit**.',
  gleichzeitig: 'Der Vergleich gilt **im selben Moment** → **Konjunktiv II der Gegenwart**.',
  vorher: 'Es wäre schon **vorher** passiert → **Konjunktiv II der Vergangenheit**.',
};

const withSignal = (s: VfSentence, why: string) => (s.signal ? `${why} Signal: **${s.signal}**.` : why);

function bauOptions(bau: Bau, v: Verb, s: VfSentence): Bau[] {
  switch (bau) {
    case 'eigen':
      // "käme" and "würde kommen" are both right, and "würde gern … haben" is common: never offer them.
      return v.own === 'beide' || (!MODALS.includes(v.inf) && /\b(gern|lieber|vielleicht)\b/.test(s.text)) ? ['eigen', 'haette', 'waere'] : ['eigen', 'wuerde', 'haette'];
    case 'wuerde': return ['wuerde', 'eigen', 'haette', 'waere'];
    case 'inf2': return ['inf2', 'haette', 'waere', 'wuerde'];
    default: return ['haette', 'waere', 'wuerde', 'eigen'];
  }
}

function bauWhy(bau: Bau, v: Verb, modal: string | null): string {
  switch (bau) {
    case 'eigen':
      return v.own === 'immer'
        ? `**sein**, **haben** und die **Modalverben** haben eine eigene Form. „würde ${v.inf}“ vermeidet man.`
        : `**${v.inf}** hat eine eigene Form, die man noch oft benutzt. „würde ${v.inf}“ ist auch richtig.`;
    case 'wuerde': return `Bei **${v.inf}** sagt man heute **würde + Infinitiv**. Eigene Formen benutzt man vor allem bei sein, haben, Modalverben und wenigen anderen (wüsste, käme, gäbe).`;
    case 'inf2': return `Vergangenheit mit Modalverb: immer **hätte** + Infinitiv + **${modal}** (Infinitiv statt Partizip).`;
    case 'indikativ': return '';
    default:
      return v.aux === 'sein'
        ? `**${v.inf}** bildet das Perfekt mit **sein** (ist ${v.part}) → **wäre + Partizip II**.`
        : `**${v.inf}** bildet das Perfekt mit **haben** (hat ${v.part}) → **hätte + Partizip II**.`;
  }
}

/** A clearly different person for wrong agreement (singular ↔ plural). */
const OTHER: Record<Person, Person> = { ich: 'wir', du: 'er', er: 'sie', wir: 'er', ihr: 'er', sie: 'er', Sie: 'er' };

function konjWrong(bau: Bau, v: Verb, p: Person, modal: string | null): Group[] {
  const o = OTHER[p];
  const own = konjGroup(bau, v, p, modal);
  const right = konjGroup(bau, v, o, modal).fin;
  switch (bau) {
    case 'eigen': return [group(praeteritum(v, p)), group(praesens(v, p)), group(right), group(praeteritum(v, o)), group(praesens(v, o))];
    case 'wuerde': return [group(praeteritum(WERDEN, p), v.inf), group(own.fin, v.part), group(right, v.inf), group(praesens(WERDEN, p), v.inf)];
    case 'inf2': {
      const part = verb(modal!).part;
      return [group(own.fin, `${v.inf} ${part}`), group(own.fin, `${v.part} ${modal}`), group(praeteritum(HABEN, p), own.rest), group(right, own.rest)];
    }
    case 'indikativ': return [
      group(v.k2 ? konjunktiv2(v, p) : praeteritum(v, p)),
      v.k2 && praeteritum(v, p) !== konjunktiv2(v, p) ? group(praeteritum(v, p)) : group(konjunktiv2(WERDEN, p), v.inf),
      group(praesens(v, o)),
    ];
    default: {
      const aux = v.aux === 'sein' ? SEIN : HABEN;
      const swapped = v.aux === 'sein' ? HABEN : SEIN;
      return [group(konjunktiv2(swapped, p), v.part), group(praeteritum(aux, p), v.part), v.part === v.inf ? group(right, v.part) : group(own.fin, v.inf), group(right, v.part)];
    }
  }
}

/** All groups counted as right when typed. */
function konjAccepted(bau: Bau, v: Verb, p: Person, modal: string | null): Group[] {
  const out = [konjGroup(bau, v, p, modal)];
  if (bau === 'eigen') out.push(...konjunktivForms(v, p).map(f => group(f)));
  if (bau === 'eigen' && v.own === 'beide') out.push(konjGroup('wuerde', v, p));
  if (bau === 'waere' || bau === 'haette') out.push(...konjunktivForms(bau === 'waere' ? SEIN : HABEN, p).map(f => group(f, v.part)));
  return out;
}

function konjWhy(bau: Bau, v: Verb, p: Person, modal: string | null): string {
  const g = konjGroup(bau, v, p, modal);
  const who = PERSON_NAME[p];
  switch (bau) {
    case 'eigen': {
      if (v.inf === 'brauchen') return `brauchen → ${who} **${g.fin}**, mit Umlaut wie bei den Modalverben. „brauchte“ ist auch richtig, klingt aber wie das Präteritum.`;
      const how = v.k2 === v.pret ? 'ohne Umlaut, wie das Präteritum'
        : /[äöü]/.test(v.k2!) ? (v.pret.endsWith('e') ? 'mit Umlaut' : 'mit Umlaut und -e') : 'mit -e';
      return `Präteritum **${v.pret}** → Konjunktiv II **${v.k2}** (${how}); ${who} **${g.fin}**.`;
    }
    case 'wuerde': return `${who} **${g.fin}** + Infinitiv **${v.inf}**. Mit ü: „wurde“ ist Präteritum.`;
    case 'inf2': return `${who} **${g.fin}** + zwei Infinitive am Ende: **${g.rest}**, das Modalverb zuletzt.`;
    case 'indikativ': return `Indikativ Präsens: ${who} **${g.fin}**.`;
    default: return `${who} **${g.fin}** + Partizip II **${v.part}**. Mit Umlaut: „${praeteritum(v.aux === 'sein' ? SEIN : HABEN, p)}“ ist kein Konjunktiv.`;
  }
}

type AskedStep = TrainerStep & { prompt: string };

/** Options for a verb group; anything that would be accepted when typed is dropped. */
function groupStep(s: VfSentence, right: Group, wrong: readonly Group[], accepted: readonly Group[], rng: () => number) {
  const answer = showGroup(s, right);
  const options = withDistractors(answer, wrong.filter(g => !matches(`${g.fin} ${g.rest}`, accepted)).map(g => showGroup(s, g)), 4, rng);
  return { answer, options, accept: (given: string) => matches(given, accepted) };
}

function konjSteps(p: VfPattern, s: VfSentence, rng: () => number): AskedStep[] {
  const art = p.art as KonjArt;
  const v = verb(s.verb!);
  const bau = bauOf(art, v, s.modal);
  // One gap until the building is known: two gaps would give it away.
  const early = render(art, s.text, { F: isFinal(s) ? '_____' : null });
  const steps: AskedStep[] = [{
    kind: 'sit',
    question: art === 'gleichzeitig' || art === 'vorher' ? 'Wann passiert der „als ob“-Teil?' : 'Was drückt der Satz aus?',
    options: SIT_OPTIONS[art].map(a => SIT_LABEL[a]), answer: SIT_LABEL[art], why: withSignal(s, SIT_WHY[art]), prompt: early,
  }];
  if (bau !== 'indikativ') {
    steps.push({
      kind: 'bau', question: 'Welche Bauart ist heute üblich?', options: shuffle(bauOptions(bau, v, s).map(b => BAU_LABEL[b as keyof typeof BAU_LABEL]), rng),
      answer: BAU_LABEL[bau], why: bauWhy(bau, v, s.modal), prompt: early,
    });
  }
  const g = konjGroup(bau, v, s.person, s.modal);
  const label = s.modal ? `${v.inf} + ${s.modal}` : v.inf;
  steps.push({
    kind: 'konj', question: 'Welche Form?', hint: `${label} → ${bau === 'indikativ' ? 'Indikativ Präsens' : `Konjunktiv II, ${BAU_LABEL[bau]}`}`,
    ...groupStep(s, g, konjWrong(bau, v, s.person, s.modal), konjAccepted(bau, v, s.person, s.modal), rng),
    why: konjWhy(bau, v, s.person, s.modal),
    prompt: isFinal(s) || !g.rest ? early : render(art, s.text, { F: null, R: null }),
  });
  return steps;
}

// ── steps: Passiv ────────────────────────────────────────────────────────────

const ZEIT_LABEL: Record<Tense, string> = {
  präs: 'Vorgang, Präsens', prät: 'Vorgang, Präteritum', perf: 'Vorgang, Perfekt', zust: 'Zustand', zustprät: 'Zustand',
};
const TENSE_NAME: Record<Tense, string> = {
  präs: 'Präsens', prät: 'Präteritum', perf: 'Perfekt', zust: 'Zustand jetzt', zustprät: 'Zustand in der Vergangenheit',
};
const ZEIT_WHY: Record<Tense, string> = {
  präs: 'Es passiert jetzt, regelmäßig oder bald: **Vorgangspassiv im Präsens**.',
  prät: 'Es ist früher passiert, und „worden“ fehlt: **Vorgangspassiv im Präteritum**.',
  perf: '„**worden**“ steht nur im **Perfekt** des Vorgangspassivs.',
  zust: 'Es passiert nichts mehr, man sieht nur das Ergebnis: **Zustandspassiv**.',
  zustprät: 'Damals war das Ergebnis schon da, es passierte nichts mehr: **Zustandspassiv**.',
};

const hilfRule = (t: Tense, modal: string | null): string => {
  if (modal) return `Das Modalverb **${modal}** wird konjugiert (${t === 'prät' ? 'Präteritum' : 'Präsens'}), „werden“ bleibt im Infinitiv am Ende`;
  return {
    präs: 'Vorgang im Präsens = Präsens von **werden**',
    prät: 'Vorgang im Präteritum = **wurde**',
    perf: 'Perfekt mit „worden“ = Präsens von **sein**',
    zust: 'Zustand = Präsens von **sein**',
    zustprät: 'Zustand in der Vergangenheit = **war**',
  }[t];
};

function hilfStep(p: VfPattern, s: VfSentence, prompt: string, rng: () => number): AskedStep {
  const { person, modal } = s;
  const t = s.tense!;
  const o = OTHER[person];
  const fin = passivGroup(verb(s.verb!), t, person, modal).fin;
  const other = passivGroup(verb(s.verb!), t, o, modal).fin;
  const w = {
    werden: praesens(WERDEN, person), wurde: praeteritum(WERDEN, person), würde: konjunktiv2(WERDEN, person),
    ist: praesens(SEIN, person), war: praeteritum(SEIN, person), hat: praesens(HABEN, person), hatte: praeteritum(HABEN, person),
  };
  const pool = modal ? [other, passivGroup(verb(s.verb!), t === 'prät' ? 'präs' : 'prät', person, modal).fin, w.werden]
    : { präs: [other, w.ist, w.hat, w.wurde], prät: [other, w.würde, w.war, w.hat], perf: [other, w.hat, w.werden, w.wurde], zust: [other, w.werden, w.hat, w.wurde], zustprät: [other, w.wurde, w.hatte, w.ist] }[t];
  // "Ich werde geholfen" is the classic mistake: offer the form that agrees with the dative.
  if (s.noSubject && s.phrase?.noun === 'ich') pool.unshift('werde');
  const up = (f: string) => (startsSentence(s.text, '{F}') ? cap(f) : f);
  const subject = s.noSubject ? 'Kein Nominativ im Satz → immer 3. Person Singular'
    : p.art === 'umform' && s.phrase?.mark === 'dat' ? `Das frühere Akkusativ-Objekt ist jetzt Subjekt (${person === 'sie' ? 'Plural' : 'Singular'})`
      : person === 'er' ? 'Subjekt im Singular' : person === 'sie' ? 'Subjekt im Plural' : `Subjekt: ${PERSON_NAME[person]}`;
  return {
    kind: 'hilf', question: modal ? 'Welche Form des Modalverbs?' : 'Welche Form von werden oder sein?',
    hint: p.art === 'umform' ? 'Gleiche Zeit wie im Aktivsatz' : modal ? `${modal}, ${TENSE_NAME[t]}` : t === 'zust' || t === 'zustprät' ? TENSE_NAME[t] : `Vorgang, ${TENSE_NAME[t]}`,
    options: withDistractors(up(fin), pool.map(up), 4, rng), answer: up(fin), why: `${hilfRule(t, modal)}. ${subject}: **${fin}**.`, prompt,
  };
}

/** Participle, or participle + werden/worden when that part is asked too. */
function partStep(s: VfSentence, full: boolean, prompt: string, rng: () => number): AskedStep {
  const v = verb(s.verb!);
  const g = passivGroup(v, s.tense!, s.person, s.modal);
  const wrong = wrongParticiples(v);
  const tail = s.modal ? 'werden' : 'worden';
  const answer = full ? g.rest : v.part;
  const pool = !full ? wrong
    : s.modal ? [`${v.inf} werden`, `${v.part} worden`, `${wrong[0]!} werden`]
      : [`${v.part} geworden`, `${v.inf} worden`, `${v.part} werden`];
  const accepted = [answer, `${g.fin} ${g.rest}`, `${g.rest} ${g.fin}`, g.rest];
  const why = `${v.inf} → Partizip II **${v.part}**`;
  return {
    kind: 'verb', question: full ? 'Was steht am Ende?' : 'Welches Partizip II?',
    options: withDistractors(answer, pool, 4, rng), answer,
    why: !full ? `${why}.` : s.modal ? `${why} + **${tail}** im Infinitiv.` : `${why} + **${tail}**. Im Passiv ohne ge-: nie „geworden“.`,
    accept: given => accepted.some(a => normalize(a) === normalize(given)), prompt,
  };
}

function kasusStep(s: VfSentence, k: Kasus, question: string, why: string, prompt: string, rng: () => number): AskedStep {
  const p = s.phrase!;
  const prep = p.mark === 'von' || p.mark === 'durch';
  const up = (f: string) => (startsSentence(s.text, '{S}') ? cap(f) : f);
  const pool = (['nom', 'akk', 'dat'] as Kasus[]).map(c => phraseForm(p, c));
  if (!prep) pool.push(contract('von', phraseForm(p, 'dat')));
  // Feminine and plural have only two forms: add the dative of another gender.
  else if (new Set(pool).size < 3) pool.push(...(['m', 'f'] as Genus[]).map(g => `${declinePhrase(p.det, p.adj, g, 'dat')} ${p.nounForm}`));
  const answer = phraseForm(p, k);
  return {
    kind: 'kasus', question, options: withDistractors(up(answer), pool.map(up), 4, rng), answer: up(answer), why, prompt,
    ...(prep ? { accept: (g: string) => [answer, `${p.mark} ${answer}`].some(a => normalize(a) === normalize(g)) } : {}),
  };
}

/** The noun phrase as it stands in the sentence before the change ("den Wagen"). */
const phraseKasus = (art: Art, p: Phrase): Kasus => (p.mark === 'dat' || p.mark === 'von' ? 'dat' : art === 'man' || p.mark === 'durch' ? 'akk' : 'nom');

function passivSteps(p: VfPattern, s: VfSentence, rng: () => number): AskedStep[] {
  const show = (slots: Slots) => render(p.art, s.text, slots);

  if (p.art === 'agens') {
    const ph = s.phrase!;
    const k = phraseKasus(p.art, ph);
    const base = phraseForm(ph, 'nom');
    return [
      {
        kind: 'agens', question: 'Welche Präposition?', hint: base, options: ['von', 'durch', 'aus'], answer: ph.mark!,
        why: ph.mark === 'von' ? 'Eine Person macht es selbst (Wer?) → **von**.' : 'Das ist ein Mittel oder eine Ursache, keine handelnde Person (Wodurch?) → **durch**.',
        prompt: show({ S: '___ _____' }),
      },
      { ...kasusStep(s, k, 'Welche Form?', `**${ph.mark}** steht immer mit **${KASUS_NAME[k]}**: ${ph.mark} **${phraseForm(ph, k)}**.`, show({ S: `**${ph.mark}** _____` }), rng), hint: `${base} → ${KASUS_NAME[k]}` },
    ];
  }

  const v = verb(s.verb!);
  const t = s.tense!;
  const g = groupOf(p.art, s);

  if (p.art === 'man') {
    const akk = phraseForm(s.phrase!, 'akk');
    const accepted = [g];
    const pas = passivGroup(v, t, 'er', s.modal);
    const wrong = [aktivGroup(v, t, 'sie', s.modal), pas, aktivGroup(v, t === 'präs' ? 'prät' : 'präs', 'er', s.modal)];
    return [
      kasusStep(s, 'akk', 'Was wird aus dem Subjekt?', `Mit „man“ ist der Satz aktiv. „man“ ist das Subjekt, also wird **${phraseForm(s.phrase!, 'nom')}** zum Akkusativ-Objekt: **${akk}**.`, show({ F: null, R: null, S: null }), rng),
      {
        kind: 'verb', question: 'Welche Verbform?', hint: 'Gleiche Zeit wie im Passivsatz', ...groupStep(s, g, wrong, accepted, rng),
        why: `„man“ + 3. Person Singular, Aktiv ${TENSE_NAME[t]}${s.modal ? ' mit Modalverb' : ''}: **${showGroup(s, g)}**.`,
        prompt: show({ F: null, R: null, S: akk }),
      },
    ];
  }

  if (p.art === 'kein') {
    const o = OTHER[s.person];
    const swapped = v.aux === 'sein' ? HABEN : SEIN;
    const wrong = [
      passivGroup(v, 'prät', s.person),
      ...(t === 'perf' ? [group(praesens(swapped, s.person), v.part), passivGroup(v, 'perf', s.person)] : [passivGroup(v, 'präs', s.person)]),
      aktivGroup(v, t, o),
    ];
    return [
      { kind: 'wahl', question: 'Aktiv oder Passiv?', options: ['Aktiv', 'Passiv'], answer: 'Aktiv', prompt: show({ F: null }),
        why: v.aux === 'sein' ? `Bei **${v.inf}** gibt es niemanden, der es macht: kein Passiv möglich.` : `**${v.inf}** ist keine Handlung, bei der jemand etwas mit einer Sache macht: kein Passiv möglich.` },
      {
        kind: 'verb', question: 'Welche Form?', hint: `${v.inf} → Aktiv, ${TENSE_NAME[t]}`, ...groupStep(s, g, wrong, [g], rng),
        why: t === 'perf' ? `Perfekt mit **${v.aux}**: **${showGroup(s, g)}**. Kein „wurde“, kein „worden“.` : `Aktiv, ${TENSE_NAME[t]}: **${showGroup(s, g)}**.`,
        prompt: show({ F: null, R: null }),
      },
    ];
  }

  // Passive forms. In plain sentences "worden" stays visible: it is what tells Perfekt from Präteritum.
  const umform = p.art === 'umform';
  const restGap = !umform && t === 'perf' && !s.modal ? '_____ **worden**' : null;
  const full = umform ? t === 'perf' || !!s.modal : !!s.modal;
  const steps: AskedStep[] = [];
  let S: string | undefined;

  if (umform && s.phrase) {
    const k = phraseKasus(p.art, s.phrase);
    S = phraseForm(s.phrase, k);
    const why = k === 'dat'
      ? `Dativ bleibt Dativ: **${S}**. Nur ein Akkusativ-Objekt kann Subjekt werden.`
      : `Das Akkusativ-Objekt **${phraseForm(s.phrase, 'akk')}** wird im Passiv zum Subjekt: Nominativ **${S}**.`;
    steps.push(kasusStep(s, k, 'Wie beginnt der Passivsatz?', why, show({ F: null, R: null, S: null }), rng));
  } else if (p.art === 'zeit') {
    // Without "worden" in the sentence Präteritum and Perfekt would both fit, so they never compete.
    const options = t === 'perf' ? ['perf', 'präs', 'zust'] : ['präs', 'prät', 'zust'];
    steps.push({
      kind: 'zeit', question: 'Welches Passiv?', options: options.map(x => ZEIT_LABEL[x as Tense]), answer: ZEIT_LABEL[t], why: withSignal(s, ZEIT_WHY[t]),
      prompt: show({ F: null, R: restGap }),
    });
  } else if (p.art === 'modal') {
    steps.push({
      kind: 'zeit', question: 'Welches Muster?', options: shuffle(['Modalverb + Partizip II + werden', 'Modalverb + Partizip II + worden', 'Modalverb + Infinitiv'], rng),
      answer: 'Modalverb + Partizip II + werden', why: 'Das Subjekt macht nichts selbst, also Passiv. Mit Modalverb: **Partizip II + werden** (Infinitiv) am Ende.', prompt: show({ F: null, R: null }),
    });
  } else if (p.art === 'wahl') {
    steps.push({
      kind: 'wahl', question: 'Aktiv oder Passiv?', options: ['Aktiv', 'Passiv'], answer: 'Passiv',
      why: `Das Subjekt macht es nicht selbst, jemand anders macht es: **Passiv**.`,
      // One gap, as in the active sentences: two would give the answer away.
      prompt: show({ F: null }),
    });
  }
  steps.push(hilfStep(p, s, show({ F: null, R: restGap, S }), rng));
  steps.push(partStep(s, full, show({ F: g.fin, R: restGap, S }), rng));
  return steps;
}

// ── cards ────────────────────────────────────────────────────────────────────

/** The card for a pattern's next sentence. `formOnly` = only the last step (the verb form). */
export function buildCard(p: VfPattern, seen: number, opts: { formOnly?: boolean; rng?: () => number } = {}): TrainerCard {
  const s = rotate(p.sentences, seen);
  const rng = opts.rng ?? Math.random;
  const konj = isKonjunktiv(p);
  const all = konj ? konjSteps(p, s, rng) : passivSteps(p, s, rng);
  const asked = opts.formOnly ? all.slice(-1) : all;
  const slots: Slots = {};
  if (s.verb) {
    const g = groupOf(p.art, s);
    slots.F = g.fin;
    if (g.rest) slots.R = g.rest;
  }
  if (s.phrase) {
    const k = phraseKasus(p.art, s.phrase);
    slots.S = p.art === 'agens' ? `${s.phrase.mark} ${phraseForm(s.phrase, k)}` : phraseForm(s.phrase, k);
  }
  const v = s.verb ? verb(s.verb) : null;
  const both = konj && v?.own === 'beide' && bauOf(p.art as KonjArt, v, s.modal) === 'eigen';
  const note = p.note ?? (both ? `${v!.k2} und „würde ${v!.inf}“ sind beide richtig.` : null);
  return {
    patternId: p.id,
    level: p.level,
    // The active sentence already contains the verb in umform/man.
    ...(v && p.art !== 'umform' && p.art !== 'man' ? { label: s.modal ? `${v.inf} + ${s.modal}` : v.inf, labelEn: s.modal ? `${v.en} + ${verb(s.modal).en}` : v.en } : {}),
    prompts: asked.map(a => a.prompt),
    solved: render(p.art, s.text, slots),
    en: s.en,
    ...(note ? { note } : {}),
    summary: p.title,
    steps: asked.map(({ prompt: _prompt, ...step }) => step),
  };
}

// ── modes ────────────────────────────────────────────────────────────────────

const arts = (...list: Art[]) => (p: VfPattern) => list.includes(p.art);
export const FILTER = {
  hoeflich: arts('bitte', 'wunsch', 'rat'),
  bedingung: arts('irreal', 'real', 'gleichzeitig'),
  damals: arts('damals', 'vorher'),
  zeiten: arts('zeit', 'modal', 'wahl', 'kein'),
  umform: arts('umform', 'man', 'agens'),
  /** Declension only, no verb form to practise. */
  formen: (p: VfPattern) => p.art !== 'agens',
};
