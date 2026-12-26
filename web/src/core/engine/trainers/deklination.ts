// Deklination trainer — parser for TRAINER/deklination/muster.txt (format: README there) and
// the steps of a card: Kasus → Genus → (adjectives: who shows the case?) → Form.

import { shuffle } from '@core/content/flashcards';
import { slug } from '@core/content/praepositionen';
import {
  GENUS_NAME, KASUS_NAME, PRONOUNS, adjectiveEnding, declineDeterminer, parseDeterminer,
  type Genus, type Kasus,
} from '@core/engine/deklination';
import { normalize } from '@core/engine/grading';
import { NUR_AKKUSATIV, NUR_DATIV } from '@core/engine/praepositionen';
import { TRAINER_LEVELS, rotate, withDistractors, type TrainerCard, type TrainerLevel, type TrainerPattern, type TrainerStep } from '@core/engine/trainer';

export const KINDS = ['satz', 'akk', 'dativ', 'beide', 'det', 'adj', 'gen', 'ndekl', 'pers', 'refl', 'indef'] as const;
export type DeklKind = (typeof KINDS)[number];

interface Base { before: string; after: string; en: string; kasus: Kasus; /** Verb/preposition that asks for the case. */ reason: string | null }
export interface NounGap extends Base {
  type: 'noun';
  genus: Genus;
  /** Article word in the nominative, or null. */
  det: string | null;
  /** `word` = dictionary form, `stem` = what the ending is added to ("teuer"/"teur"). */
  adjs: { word: string; stem: string }[];
  noun: string;
  nounForm: string;
}
/** The last adjective is itself the noun: "ein Bekannter". */
export interface AdjNounGap extends Omit<NounGap, 'type'> { type: 'adjnoun' }
/** einer/keiner/meiner: `noun` is only what the pronoun stands for. */
export interface IndefGap extends Omit<NounGap, 'type'> { type: 'indef'; det: string }
export interface PersGap extends Base { type: 'pers'; person: string }
export interface ReflGap extends Base { type: 'refl'; person: string }
export type DeklSentence = NounGap | AdjNounGap | IndefGap | PersGap | ReflGap;

export interface DeklPattern extends TrainerPattern {
  name: string;
  kind: DeklKind;
  /** Verb kinds: English. Others: German summary (it names the answer, so only shown at the end). */
  text: string;
  rules: Partial<Record<Kasus, string>>;
  note: string | null;
  sentences: DeklSentence[];
}

// ── article words, on top of the shared tables ───────────────────────────────

/** der = weak adjective after it, ein = mixed, menge = counts as an adjective itself, zahl = no ending. */
type DetType = 'der' | 'ein' | 'menge' | 'zahl';
const STEMS: Record<string, DetType> = {
  dies: 'der', jed: 'der', welch: 'der', all: 'der', beid: 'der',
  viel: 'menge', einig: 'menge', mehrer: 'menge', wenig: 'menge',
};
const ZAHLEN = ['zwei', 'drei', 'vier', 'fünf'];

function detInfo(word: string): { type: DetType; stem: string } | null {
  if (ZAHLEN.includes(word)) return { type: 'zahl', stem: word };
  const own = word.match(/^(.+?)(er|es|e)$/);
  if (own && Object.hasOwn(STEMS, own[1]!)) return { type: STEMS[own[1]!]!, stem: own[1]! };
  const shared = parseDeterminer(word);
  if (!shared) return null;
  return shared.type === 'definite' ? { type: 'der', stem: 'd' } : { type: shared.type, stem: shared.stem };
}

/** Endings of der/die/das on any stem: dies + em. */
const strong = (stem: string, g: Genus, k: Kasus) => declineDeterminer('dieser', g, k).replace(/^dies/, stem);

export function declineDet(word: string, g: Genus, k: Kasus): string {
  const d = detInfo(word);
  if (!d) throw new Error(`Unbekanntes Artikelwort: ${word}`);
  if (d.type === 'zahl') return word;
  return Object.hasOwn(STEMS, d.stem) ? strong(d.stem, g, k) : declineDeterminer(word, g, k);
}

/** Adjective ending after an article word (null = none). */
export function adjEnding(det: string | null, g: Genus, k: Kasus): string {
  const type = det && detInfo(det)!.type;
  return adjectiveEnding(type === 'der' ? 'der' : type === 'ein' ? 'mein' : null, g, k);
}

/** ein/kein/mein … without a noun: einer, eine, eins. */
export function declineIndef(det: string, g: Genus, k: Kasus): string {
  const { stem } = detInfo(det)!;
  const form = strong(stem === 'euer' ? 'eur' : stem, g, k);
  return g === 'n' && k !== 'dat' && k !== 'gen' && /ein$/.test(stem) ? `${stem}s` : form;
}

/** m/n without ending ("ein", "mein"): the adjective has to show the case. */
const isBare = (det: string, g: Genus, k: Kasus) => detInfo(det)!.type === 'ein' && (g === 'n' ? k === 'nom' || k === 'akk' : g === 'm' && k === 'nom');

/** Personal pronouns in every case but the Genitiv; the Akkusativ/Dativ forms of ich–ihr are also the reflexive ones. */
export const PERS: Record<string, Partial<Record<Kasus, string>>> = {
  ...PRONOUNS,
  es: { nom: 'es', akk: 'es', dat: 'ihm' },
  ihr: { nom: 'ihr', akk: 'euch', dat: 'euch' },
  sie_pl: { nom: 'sie', akk: 'sie', dat: 'ihnen' },
};

// ── parser ───────────────────────────────────────────────────────────────────

function parseSentence(line: string, verb: string | null): DeklSentence {
  const m = line.match(/^(.*?)\s*\[([^\]]+)\](.*?)\s+=\s+(.+)$/);
  if (!m) throw new Error(`Satz ohne [Lücke] oder „= English“: ${line}`);
  const [head = '', g = '', ...tokens] = m[2]!.split(' ');
  const [kasus, why] = head.split(':');
  if (!kasus || !Object.hasOwn(KASUS_NAME, kasus)) throw new Error(`Unbekannter Kasus: ${line}`);
  const base: Base = {
    before: m[1]!, after: m[3]!, en: m[4]!, kasus: kasus as Kasus,
    reason: why?.replace(/_/g, ' ') ?? (kasus === 'nom' ? null : verb),
  };
  if (g === 'x' || g === 'r') {
    const person = tokens.join(' ');
    if (!PERS[person]?.[base.kasus]) throw new Error(`Unbekanntes Pronomen: ${line}`);
    return { ...base, type: g === 'x' ? 'pers' : 'refl', person };
  }
  if (!Object.hasOwn(GENUS_NAME, g)) throw new Error(`Unbekanntes Genus: ${line}`);
  const genus = g as Genus;
  const indef = tokens[0]?.startsWith('*') ?? false;
  if (indef) tokens[0] = tokens[0]!.slice(1);
  const det = tokens[0] && detInfo(tokens[0]) ? tokens.shift()! : null;
  // The nominative article is redundant with the gender on purpose: it catches typos in either.
  if (det && declineDet(det, genus, 'nom') !== det) throw new Error(`„${det}“ passt nicht zum Genus ${genus}: ${line}`);
  const adjs: NounGap['adjs'] = [];
  while (/^[a-zäöü]/.test(tokens[0] ?? '')) {
    const [word = '', stem = word] = tokens.shift()!.split('/');
    adjs.push({ word, stem });
  }
  const last = tokens.join(' ');
  if (last.startsWith('~')) {
    const word = last.slice(1);
    return { ...base, type: 'adjnoun', genus, det, adjs: [...adjs, { word, stem: word }], noun: '', nounForm: '' };
  }
  if (!/^[A-ZÄÖÜ]/.test(last)) throw new Error(`Nomen fehlt: ${line}`);
  if (!det && adjs.length === 0) throw new Error(`Nichts zu deklinieren: ${line}`);
  const [noun = '', nounForm = noun] = last.split('/');
  if (indef) {
    if (!det || detInfo(det)!.type !== 'ein') throw new Error(`Nach * steht ein, kein oder mein: ${line}`);
    return { ...base, type: 'indef', genus, det, adjs, noun, nounForm };
  }
  return { ...base, type: 'noun', genus, det, adjs, noun, nounForm };
}

const isVerbKind = (k: DeklKind) => k === 'akk' || k === 'dativ' || k === 'beide';

/** muster.txt → patterns. Throws on anything malformed, so a typo fails the build. */
export function parseDeklination(text: string): DeklPattern[] {
  const out: DeklPattern[] = [];
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('//')) continue;
    const current = out.at(-1);
    if (line.startsWith('# ')) {
      const f = line.slice(2).split('|').map(s => s.trim());
      if (f.length !== 4 || f.some(s => !s)) throw new Error(`Kopfzeile braucht 4 Felder: ${line}`);
      const [name, level, kind, label] = f as [string, string, string, string];
      if (!(TRAINER_LEVELS as readonly string[]).includes(level)) throw new Error(`Unbekanntes Niveau: ${line}`);
      if (!(KINDS as readonly string[]).includes(kind)) throw new Error(`Unbekannte Art: ${line}`);
      out.push({ id: slug(name.replace(/\(.*?\)/g, '')), name, level: level as TrainerLevel, kind: kind as DeklKind, text: label, rules: {}, note: null, sentences: [] });
    } else if (!current) {
      throw new Error(`Zeile vor der ersten Kopfzeile: ${line}`);
    } else if (line.startsWith('! ')) {
      current.note = line.slice(2);
    } else if (line.startsWith('> ')) {
      const r = line.match(/^> (nom|akk|dat|gen) (.+)$/);
      if (!r) throw new Error(`Regel braucht einen Kasus: ${line}`);
      current.rules[r[1] as Kasus] = r[2]!;
    } else {
      current.sentences.push(parseSentence(line, isVerbKind(current.kind) ? plainName(current) : null));
    }
  }
  return out;
}

/** "stehen (Kleidung)" → "stehen". */
const plainName = (p: Pick<DeklPattern, 'name'>) => p.name.replace(/\s*\(.*?\)/g, '');

// ── forms ────────────────────────────────────────────────────────────────────

const join = (...parts: (string | null)[]) => parts.filter(Boolean).join(' ');

/** Article + adjectives + noun; the parts can be overridden to build wrong options. */
function phrase(s: NounGap | AdjNounGap, g: Genus, k: Kasus, o: { ending?: string; noun?: string } = {}): string {
  const ending = o.ending ?? adjEnding(s.det, g, k);
  return join(s.det && declineDet(s.det, g, k), ...s.adjs.map(a => a.stem + ending), o.noun ?? s.nounForm);
}

export function answerOf(s: DeklSentence): string {
  if (s.type === 'pers' || s.type === 'refl') return PERS[s.person]![s.kasus]!;
  if (s.type === 'indef') return declineIndef(s.det, s.genus, s.kasus);
  return phrase(s, s.genus, s.kasus);
}

export const PERSON_LABEL: Record<string, string> = { sie: 'sie, Singular', sie_pl: 'sie, Plural', Sie: 'Sie, höflich' };

/** What to decline, without endings, textbook style: "mein- alt- Nachbar", "sich", "ich". */
export function lemma(s: DeklSentence): string {
  if (s.type === 'refl') return 'sich';
  if (s.type === 'pers') return PERSON_LABEL[s.person] ?? s.person;
  const d = s.det && detInfo(s.det)!;
  const det = d && (d.type === 'zahl' ? d.stem : `${d.stem}-`);
  return s.type === 'indef' ? det! : join(det, ...s.adjs.map(a => `${a.word}-`), s.noun);
}

const capital = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
/** The gap starts a sentence. */
const atStart = (s: DeklSentence) => !s.before || /[.!?]$/.test(s.before);
const spaced = (s: DeklSentence, middle: string) => `${s.before && `${s.before} `}${middle}${s.after}`;

export const solvedSentence = (s: DeklSentence) => spaced(s, `**${atStart(s) ? capital(answerOf(s)) : answerOf(s)}**`);

const PERS_FILL: Record<string, string[]> = {
  ich: ['mein'], du: ['dein'], er: ['sein'], es: ['ihn', 'sein'], sie: ['ihn', 'ihm'], wir: ['unser', 'unsere'],
  ihr: ['euer', 'eure'], sie_pl: ['ihr', 'ihre'], Sie: ['Ihr', 'Ihre'],
};

/** Could the noun as written also be the other number? "der/die Lehrer", "dem/den Kollegen". */
const maybeBothNumbers = (s: NounGap | AdjNounGap) =>
  s.type === 'adjnoun' || ((s.genus === 'p' ? /(er|el|rn|Kollegen|Experten|Menschen)$/ : /(er|el|en|rn)$/).test(s.nounForm) && (s.kasus !== 'dat' || /n$/.test(s.nounForm)) && !/eltern$/i.test(s.noun));

/** Endings that some speakers and the Duden also allow: "einiger alten Häuser", "beide kleine Kinder". */
function toleratedEnding(s: NounGap | AdjNounGap): string | null {
  if (!s.det) return null;
  const { type, stem } = detInfo(s.det)!;
  if (type === 'menge' && s.kasus === 'gen') return 'en';
  return stem === 'beid' && s.kasus !== 'dat' ? 'e' : null;
}

function wrongForms(s: DeklSentence, rng: () => number): string[] {
  if (s.type === 'pers' || s.type === 'refl') {
    const own = Object.values(PERS[s.person]!) as string[];
    return s.type === 'pers' ? [...own, ...PERS_FILL[s.person]!] : [...own.slice(1), 'sich', s.person];
  }
  if (s.type === 'indef') {
    const { stem } = detInfo(s.det)!;
    return [stem, ...shuffle([`${stem}er`, `${stem}en`, `${stem}e`, `${stem}s`], rng)].filter(o => o !== answerOf(s));
  }
  const { genus: g, kasus: k } = s;
  const nDekl = isNDekl(s);
  const nounIn = (c: Kasus) => (c === k || (nDekl && c !== 'nom') ? s.nounForm : s.noun);
  const cases = shuffle((['nom', 'akk', 'dat', 'gen'] as Kasus[]).filter(c => c !== k), rng).map(c => phrase(s, g, c, { noun: nounIn(c) }));
  const right = adjEnding(s.det, g, k);
  const endings = s.adjs.length === 0 ? [] : shuffle(['e', 'en', 'er', 'es', ...(s.det ? [] : ['em'])].filter(e => e !== right && e !== toleratedEnding(s)), rng).map(ending => phrase(s, g, k, { ending }));
  const unchangedNoun = s.nounForm !== s.noun ? [phrase(s, g, k, { noun: s.noun })] : [];
  // "ein hocher Berg" is the mistake this pattern is about.
  const unchangedStem = s.adjs.some(a => a.word === 'hoch') ? [phrase({ ...s, adjs: s.adjs.map(a => ({ ...a, stem: a.word })) }, g, k)] : [];
  const genders = shuffle((['m', 'f', 'n'] as Genus[]).filter(o => o !== g), rng).map(o => phrase(s, o, k));
  // "die Kinder", "meine Schwester" have few forms of their own.
  const rest = shuffle((['m', 'f', 'n'] as Genus[]).flatMap(o => (['akk', 'dat'] as Kasus[]).map(c => phrase(s, o, c))), rng);
  const wrong = [...unchangedStem, ...unchangedNoun, ...endings.slice(0, 1), ...cases.slice(0, 1), ...endings.slice(1, 2), ...cases.slice(1), ...genders, ...endings.slice(2), ...(s.adjs.length === 0 ? rest : [])];
  // Never offer the correct form of the other number: "die Lehrer" next to "den Lehrer".
  const otherNumber = (g === 'p' ? ['m', 'n'] : g === 'f' ? [] : ['p']) as Genus[];
  const alsoRight = maybeBothNumbers(s) ? otherNumber.map(o => phrase(s, o, k)) : [];
  return wrong.filter(o => !alsoRight.includes(o));
}

export function checkTyped(s: DeklSentence, given: string): boolean {
  const right = answerOf(s);
  const ok = [right];
  if (s.type === 'indef' && /eins$/.test(right)) ok.push(right.replace(/s$/, 'es'));
  if (s.type === 'noun') {
    if (s.nounForm === s.noun) ok.push(phrase(s, s.genus, s.kasus, { noun: '' }));
    // des Films / des Filmes, des Kindes / des Kinds
    else if (s.kasus === 'gen' && !/(e|el|en|er|s|ß|x|z)$/.test(s.noun)) ok.push(...['s', 'es'].map(e => phrase(s, s.genus, 'gen', { noun: s.noun + e })));
  }
  return ok.some(o => normalize(o) === normalize(given));
}

// ── explanations ─────────────────────────────────────────────────────────────

/** Verbs with two objects, also when they are only the reason in another pattern. */
export const BEIDE = ['geben', 'schenken', 'zeigen', 'erklären', 'bringen', 'schicken', 'erzählen', 'wünschen', 'leihen', 'empfehlen', 'anbieten', 'erlauben', 'versprechen', 'stehlen', 'schreiben', 'mitbringen'];
const KOPULA = ['sein', 'werden', 'bleiben'];

function kasusWhy(p: DeklPattern, s: DeklSentence): string {
  const own = p.rules[s.kasus];
  if (own) return own;
  const r = s.reason;
  const name = `**${KASUS_NAME[s.kasus]}**`;
  if (s.type === 'refl') {
    return s.kasus === 'akk'
      ? `Es gibt kein anderes Objekt ohne Präposition. Dann steht das Reflexivpronomen im ${name}.`
      : `Es gibt schon ein Akkusativobjekt (Was?). Dann steht das Reflexivpronomen im ${name}.`;
  }
  if (r && KOPULA.includes(r)) return `Nach **${r}** steht der ${name}, kein Akkusativ: Beide Seiten meinen dasselbe.`;
  if (r === 'es gibt') return `Nach **es gibt** steht immer der ${name}.`;
  if (r && (NUR_DATIV.includes(r) || NUR_AKKUSATIV.includes(r))) return `**${r}** steht immer mit ${name}.`;
  switch (s.kasus) {
    case 'nom':
      return p.kind === 'dativ'
        ? `Wer oder was? Das ist hier das Subjekt: ${name}. Die Person steht bei **${plainName(p)}** im Dativ.`
        : `Wer oder was? Das ist das Subjekt: ${name}.`;
    case 'akk':
      if (r && BEIDE.includes(r) && p.kind === 'beide') return `**${r}** hat zwei Objekte: Die Sache (Was?) steht im ${name}, die Person (Wem?) im Dativ.`;
      return r ? `Wen oder was? Das direkte Objekt von **${r}** steht im ${name}.` : `Wen oder was? Das direkte Objekt steht im ${name}.`;
    case 'dat':
      if (r && BEIDE.includes(r)) return `**${r}** hat zwei Objekte: Die Person (Wem?) steht im ${name}, die Sache (Was?) im Akkusativ.`;
      return `Wem? **${r}** braucht den ${name}.`;
    case 'gen':
      return `Wessen? Das zweite Nomen sagt, wozu das erste gehört: ${name}.`;
  }
}

const GENUS_ART: Record<string, string> = { m: 'der', f: 'die', n: 'das' };
const SUFFIX_RULES: [RegExp, Genus, string][] = [
  [/.(ung|heit|keit|schaft|ion|tät|ik)$/, 'f', 'Nomen auf -ung, -heit, -keit, -schaft, -ion, -tät und -ik sind feminin'],
  [/(chen|lein)$/, 'n', 'Nomen auf -chen und -lein sind neutral'],
  [/.e$/, 'f', 'Die meisten Nomen auf -e sind feminin'],
];

function genusWhy(s: NounGap | IndefGap): string {
  const rule = SUFFIX_RULES.find(([re, g]) => g === s.genus && re.test(s.noun));
  const fact = `**${GENUS_ART[s.genus]} ${s.noun}** ist ${GENUS_NAME[s.genus]}.`;
  return rule ? `${fact} ${rule[2]}.` : `${fact} Lern das Nomen immer mit Artikel.`;
}

/** People whose grammatical gender is no question. Feminine forms on -in need no entry. */
const PERSONEN = new Set(('Mann Frau Bruder Schwester Vater Mutter Sohn Tochter Opa Oma Tante Großmutter Freund Ex-Freund Chef Lehrer Arzt Verkäufer '
  + 'Vermieter Nachbar Kunde Kollege Koch Schüler Spanier Professor Zeuge Politiker Patient Fahrer Präsident Direktor Trainer Herr Dame Bewerber '
  + 'Handwerker Tourist Schauspieler Gast Mitarbeiter Neffe Junge Student').split(' '));
const asksGenus = (p: DeklPattern, s: DeklSentence): s is NounGap | IndefGap =>
  (s.type === 'noun' || s.type === 'indef') && s.genus !== 'p' && p.kind !== 'ndekl' && !PERSONEN.has(s.noun) && !(s.genus === 'f' && /[a-zäöü]in$/.test(s.noun));

/** Masculine nouns that take -(e)n outside the nominative singular. */
const isNDekl = (s: NounGap | AdjNounGap) => s.genus === 'm' && s.kasus !== 'nom' && /ns?$/.test(s.nounForm) && s.nounForm !== s.noun && !/ens$/.test(s.noun);

const place = (s: { genus: Genus; kasus: Kasus }) => `${GENUS_NAME[s.genus]} + ${KASUS_NAME[s.kasus]}`;

const SIGNAL = { det: 'das Artikelwort', adj: 'das Adjektiv' } as const;
const showsCase = (s: NounGap | AdjNounGap): keyof typeof SIGNAL =>
  (s.det && ['der', 'ein'].includes(detInfo(s.det)!.type) && !isBare(s.det, s.genus, s.kasus) ? 'det' : 'adj');

function signalWhy(s: NounGap | AdjNounGap): string {
  if (!s.det) return 'Es gibt kein Artikelwort mit Endung. Also bekommt das Adjektiv selbst die Endung von der, die, das.';
  const { type, stem } = detInfo(s.det)!;
  if (type === 'menge' || type === 'zahl') return '**viele, einige, mehrere, wenige** und Zahlen sind keine Artikelwörter. Das Adjektiv bekommt die Endung, als wäre kein Artikel da.';
  const form = declineDet(s.det, s.genus, s.kasus);
  return showsCase(s) === 'adj'
    ? `**${stem}** hat hier keine Endung (${place(s)}). Also muss das Adjektiv den Kasus zeigen.`
    : `**${form}** zeigt den Kasus schon. Das Adjektiv bekommt nur noch **-e** oder **-en**.`;
}

function formWhy(s: DeklSentence): string {
  const right = answerOf(s);
  if (s.type === 'pers') return `**${s.person === 'sie_pl' ? 'sie' : s.person}** ${right === PERS[s.person]!.nom ? 'bleibt' : 'wird'} im ${KASUS_NAME[s.kasus]} ${right === PERS[s.person]!.nom ? 'gleich' : `zu **${right}**`}.`;
  if (s.type === 'refl') return `Das Subjekt ist **${s.person}**, also im ${KASUS_NAME[s.kasus]} **${right}**.`;
  const { genus: g, kasus: k } = s;
  const der = declineDeterminer('der', g, k);
  if (s.type === 'indef') return `Ohne Nomen bekommt **${detInfo(s.det)!.stem}-** immer eine Endung, wie **${der}** (${place(s)}): **${right}**.`;
  const parts: string[] = [];
  if (s.det) {
    const { type, stem } = detInfo(s.det)!;
    const form = declineDet(s.det, g, k);
    if (type === 'zahl') parts.push(`**${form}** bekommt keine Endung.`);
    else if (isBare(s.det, g, k)) parts.push(`${place(s)}: **${form}** hat keine Endung.`);
    else if (stem === 'd') parts.push(`${place(s)}: **${form}**.`);
    else parts.push(`${place(s)}, wie **${der}**: **${form}**.`);
  }
  if (s.adjs.length > 0) {
    const e = `**-${adjEnding(s.det, g, k)}**`;
    if (showsCase(s) === 'det') {
      parts.push(e === '**-e**'
        ? `Adjektiv mit ${e}, denn es ist Singular und der Artikel sieht aus wie im Nominativ.`
        : `Adjektiv mit ${e}, ${g === 'p' ? 'wie immer im Plural nach einem Artikelwort' : g === 'm' && k === 'akk' ? 'wie immer nach „den“, „einen“, „meinen“' : `wie immer im ${KASUS_NAME[k]} nach einem Artikelwort`}.`);
    } else if (k === 'gen' && (g === 'm' || g === 'n')) parts.push(`Ohne Artikel zeigt das Nomen mit -s den Genitiv, das Adjektiv hat ${e}.`);
    else parts.push(`Das Adjektiv zeigt den Kasus wie **${der}** (${place(s)}): ${e}.`);
  }
  if (s.nounForm !== s.noun) {
    const form = `**${s.nounForm}**`;
    parts.push(isNDekl(s) ? `n-Deklination: ${s.noun} → ${form}, wie überall außer im Nominativ Singular.`
      : k === 'gen' ? `Das Nomen bekommt im Genitiv **-(e)s**: ${form}.`
      : `Im Dativ Plural bekommt das Nomen **-n**: ${form}.`);
  }
  return parts.join(' ');
}

// ── card ─────────────────────────────────────────────────────────────────────

export type StepKind = 'kasus' | 'genus' | 'signal' | 'form';
export const STEP_NAME: Record<StepKind, string> = { kasus: 'Kasus', genus: 'Genus', signal: 'Wer zeigt den Kasus?', form: 'Form' };

export const KASUS_OPTION: Record<Kasus, string> = {
  nom: 'Nominativ (wer? was?)', akk: 'Akkusativ (wen? was?)', dat: 'Dativ (wem?)', gen: 'Genitiv (wessen?)',
};

type Step = TrainerStep & { kind: StepKind };

export function buildSteps(p: DeklPattern, s: DeklSentence, opts: { formOnly?: boolean; rng?: () => number } = {}): Step[] {
  const rng = opts.rng ?? Math.random;
  const answer = answerOf(s);
  const known = s.type === 'pers' || s.type === 'refl' ? KASUS_NAME[s.kasus] : place(s);
  const form: Step = {
    kind: 'form', question: s.type === 'noun' ? 'Welche Form? (alle Wörter)' : 'Welche Form?', hint: known, answer, why: formWhy(s),
    options: withDistractors(answer, wrongForms(s, rng), 4, rng),
    accept: given => checkTyped(s, given),
  };
  if (opts.formOnly) return [form];
  const cases = (s.type === 'refl' ? ['akk', 'dat'] : ['nom', 'akk', 'dat', 'gen']) as Kasus[];
  const steps: Step[] = [{
    kind: 'kasus', question: 'Welcher Kasus?', options: cases.map(c => KASUS_OPTION[c]), answer: KASUS_OPTION[s.kasus], why: kasusWhy(p, s),
  }];
  if (asksGenus(p, s)) {
    steps.push({
      kind: 'genus', question: `Der, die oder das „${s.noun}“?`, hint: 'im Nominativ Singular',
      options: ['der', 'die', 'das'], answer: GENUS_ART[s.genus]!, why: genusWhy(s),
    });
  }
  if (p.kind === 'adj' && (s.type === 'noun' || s.type === 'adjnoun')) {
    steps.push({ kind: 'signal', question: 'Wer zeigt hier den Kasus?', hint: known, options: Object.values(SIGNAL), answer: SIGNAL[showsCase(s)], why: signalWhy(s) });
  }
  return [...steps, form];
}

/** "helfen + Dativ", "geben + Dativ + Akkusativ", or the German summary of the other kinds. */
export function summaryOf(p: DeklPattern): string {
  const cases = { akk: 'Akkusativ', dativ: 'Dativ', beide: 'Dativ (Person) + Akkusativ (Sache)' };
  return isVerbKind(p.kind) ? `${p.name} + ${cases[p.kind as keyof typeof cases]}` : p.text;
}

export function buildCard(p: DeklPattern, seen: number, opts: { formOnly?: boolean; rng?: () => number } = {}): TrainerCard {
  const s = rotate(p.sentences, seen);
  const steps = buildSteps(p, s, opts);
  return {
    patternId: p.id,
    level: p.level,
    ...(isVerbKind(p.kind) ? { label: p.name, labelEn: p.text } : {}),
    prompts: steps.map(() => spaced(s, `_____ (${lemma(s)})`)),
    solved: solvedSentence(s),
    en: s.en,
    ...(p.note ? { note: p.note } : {}),
    summary: summaryOf(p),
    steps,
  };
}

// ── modes ────────────────────────────────────────────────────────────────────

export type Track = 'verben' | 'adjektive' | 'pronomen' | 'genitiv';
const TRACK_KINDS: Record<Track, readonly DeklKind[]> = {
  verben: ['satz', 'akk', 'dativ', 'beide'],
  adjektive: ['adj'],
  pronomen: ['pers', 'refl', 'indef', 'det'],
  genitiv: ['gen', 'ndekl'],
};
export const inTrack = (track: Track) => (p: DeklPattern) => TRACK_KINDS[track].includes(p.kind);
