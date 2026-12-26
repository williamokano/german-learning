// Perfekt & Vergangenheit trainer — parser for TRAINER/perfekt/*.txt (format: README there)
// and the steps: haben/sein → type of participle → Partizip II, or type → form of the Präteritum.
// Participle type, wrong forms and explanations are computed from the three principal parts.

import { shuffle } from '@core/content/flashcards';
import { slug } from '@core/content/praepositionen';
import { normalize } from '@core/engine/grading';
import { TRAINER_LEVELS, rotate, withDistractors, type TrainerCard, type TrainerLevel, type TrainerPattern, type TrainerStep } from '@core/engine/trainer';

type Rng = () => number;

export type StepKind = 'aux' | 'typ' | 'part' | 'ptyp' | 'pform';
export const STEP_NAME: Record<StepKind, string> = {
  aux: 'haben / sein', typ: 'Partizip-Typ', part: 'Partizip II', ptyp: 'Präteritum-Typ', pform: 'Präteritum-Form',
};
type Step = TrainerStep & { kind: StepKind };

/** Why a verb takes its auxiliary. */
export const GRUENDE = ['ort', 'wandel', 'fest', 'geschehen', 'akk', 'sich', 'sonst', 'lage'] as const;
export type Grund = (typeof GRUENDE)[number];
export type Aux = 'haben' | 'sein';
const SEIN: readonly Grund[] = ['ort', 'wandel', 'fest', 'geschehen'];

/** How a participle is built. `mitte` = -ge- after a separable prefix. */
export type Typ = 'ge-t' | 'ge-en' | 'gemischt' | 'mitte' | 'ohne';
export const TYP_LABEL: Record<Typ, string> = {
  'ge-t': 'ge- + Stamm + -t',
  'ge-en': 'ge- … -(e)n',
  gemischt: 'ge- + neuer Stamm + -t',
  mitte: 'Vorsilbe + -ge- + …',
  ohne: 'ohne ge-',
};

export type PraetTyp = 'schwach' | 'stark' | 'gemischt';
export const PRAET_LABEL: Record<PraetTyp, string> = {
  schwach: 'gleicher Stamm + -te',
  stark: 'neuer Stamm ohne -te',
  gemischt: 'neuer Stamm + -te',
};

/** ich = also er/sie/es, wir = also sie/Sie. */
export const PERSONEN = ['ich', 'du', 'wir', 'ihr'] as const;
export type Person = (typeof PERSONEN)[number];

interface Base extends TrainerPattern {
  /** Infinitive as shown, remarks in brackets included: "fahren (Auto)". */
  word: string;
  en: string;
  /** ich-form: "kaufte ein". */
  praet: string;
  note: string | null;
  /** Hand-picked wrong forms where the rules give none that work. */
  wrong: string[];
}
export interface PerfektPattern extends Base {
  tense: 'perfekt';
  part: string;
  grund: Grund;
  auxWhy: string | null;
  /** `text` contains `{a}` (auxiliary) and `{p}` (participle). */
  sentences: { text: string; aux: string; en: string }[];
}
export interface PraetPattern extends Base {
  tense: 'praet';
  /** `text` contains `{v}`. */
  sentences: { text: string; person: Person; en: string }[];
}
export type VergPattern = PerfektPattern | PraetPattern;

// ── morphology ───────────────────────────────────────────────────────────────

const AUX_FORMS: Record<string, string> = { habe: 'bin', hast: 'bist', hat: 'ist', haben: 'sind', habt: 'seid' };
export const auxOf = (p: PerfektPattern): Aux => (SEIN.includes(p.grund) ? 'sein' : 'haben');

/** Without remark and "sich": "sich freuen" → "freuen". */
const infinitive = (word: string) => word.replace(/\s*\(.*?\)/g, '').replace(/^sich /, '');
/** "kaufen" → "kauf", "wandern" → "wander". */
export const stemOf = (inf: string) => inf.replace(/(?<=e[lr])n$|en$|n$/, '');
/** arbeit-et, öffn-et, but wohn-t, lern-t. */
export const needsE = (stem: string) => /[td]$|(?:[bcdfgkptsz]|ch)[mn]$/.test(stem);
const withT = (stem: string) => stem + (needsE(stem) ? 'et' : 't');
/** kauf-en, but wander-n. */
const withEn = (stem: string) => stem + (/e[lr]$/.test(stem) ? 'n' : 'en');
const withTe = (stem: string) => `${withT(stem)}e`;

const isIeren = (p: { word: string; part: string }) => /ieren$/.test(infinitive(p.word)) && p.part.endsWith('iert'); // not verlieren
const UNTRENNBAR = /^(über|unter|wieder|be|emp|ent|er|ge|ver|zer)(?=.{3})/;

/** Separable prefix ("kaufte ein" → "ein"), or "". */
const prefixOf = (praet: string) => praet.split(' ')[1] ?? '';

interface Parts { inf: string; prefix: string; base: string; stem: string; praet: string }
function partsOf(p: Pick<Base, 'word' | 'praet'>): Parts {
  const inf = infinitive(p.word);
  const prefix = prefixOf(p.praet);
  const base = inf.slice(prefix.length);
  return { inf, prefix, base, stem: stemOf(base), praet: p.praet.split(' ')[0]! };
}

export function typOf(p: Pick<PerfektPattern, 'word' | 'praet' | 'part'>): Typ {
  const { prefix, base, stem } = partsOf(p);
  const rest = p.part.slice(prefix.length);
  // gefallen, gewinnen … have a ge- of their own; gehen and geben double it (ge-gangen).
  if (!rest.startsWith('ge') || (base.startsWith('ge') && !rest.startsWith('geg'))) return 'ohne';
  if (prefix) return 'mitte';
  if (!rest.endsWith('t')) return 'ge-en';
  return rest === `ge${withT(stem)}` ? 'ge-t' : 'gemischt';
}

/** Wrong participles learners really produce. First entries matter most; never the answer. */
export function wrongParticiples(p: PerfektPattern, rng: Rng = Math.random): string[] {
  if (p.wrong.length > 0) return shuffle(p.wrong, rng);
  const { inf, prefix, stem, praet } = partsOf(p);
  const typ = typOf(p);
  const rest = p.part.slice(prefix.length);
  const past = praet.replace(/e$/, '');
  let out: string[];
  if (typ === 'ohne') {
    const own = isIeren(p) ? '' : (rest.match(UNTRENNBAR)?.[0] ?? '');
    out = prefix
      ? [`${prefix}ge${rest}`, `ge${p.part}`, inf]
      : [`ge${p.part}`, own ? `${own}ge${rest.slice(own.length)}` : `ge${inf}`,
        ...(rest.endsWith('en') ? shuffle([withT(stem), inf, `${past}en`], rng) : shuffle([inf, withT(stem), praet], rng))];
  } else {
    const bare = rest.slice(2);
    // Right frame, wrong stem or ending.
    const same = bare.endsWith('en')
      ? [withT(stem), withEn(stem), withT(bare.slice(0, -2)), `${past}en`, withT(past)]
      : bare === withT(stem)
        ? [withEn(stem), ...(needsE(stem) ? [`${stem}t`] : [])]
        : [withT(stem), withEn(stem), `${bare.slice(0, -1)}en`];
    const inFrame = shuffle(same.slice(0, 4).filter(f => f !== bare), rng).map(f => `${prefix}ge${f}`);
    out = prefix
      ? [inFrame[0]!, `ge${prefix}${bare}`, ...shuffle([...inFrame.slice(1), `${prefix}${bare}`], rng)]
      : [...inFrame, ...(typ === 'ge-t' ? shuffle([praet, `ge${withTe(stem)}`, bare], rng) : [`ge${same.at(-1)}`])];
  }
  return [...new Set(out)].filter(f => f !== p.part);
}

export function praetTypOf(p: Pick<Base, 'word' | 'praet'>): PraetTyp | null {
  const { stem, praet } = partsOf(p);
  if (praet === 'wurde') return null; // neither: new stem + -e
  if (praet === withTe(stem)) return 'schwach';
  return praet.endsWith('te') ? 'gemischt' : 'stark';
}

/** "ging" + wir → "gingen", "hatte" + du → "hattest". */
export function conjugate(ich: string, person: Person): string {
  const weak = ich.endsWith('e');
  return ich + { ich: '', du: 'st', wir: weak ? 'n' : 'en', ihr: 't' }[person];
}

/** Wrong Präteritum forms for a person. Never another person's form: "sie ging / gingen" may both fit. */
export function wrongPraet(p: PraetPattern, person: Person): string[] {
  return p.wrong.map(f => (f.endsWith('te') ? conjugate(f, person) : f)); // the participle has no person
}

// ── parser ───────────────────────────────────────────────────────────────────

/** Splits a file into its patterns; `line` handles everything that isn't a header. */
function blocks(text: string, fields: number): { head: string[]; lines: string[] }[] {
  const out: { head: string[]; lines: string[] }[] = [];
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('//')) continue;
    if (line.startsWith('# ')) {
      const head = line.slice(2).split('|').map(s => s.trim());
      if (head.length !== fields || head.some(h => !h)) throw new Error(`Kopfzeile braucht ${fields} Felder: ${line}`);
      out.push({ head, lines: [] });
    } else if (out.length === 0) throw new Error(`Zeile vor der ersten Kopfzeile: ${line}`);
    else out.at(-1)!.lines.push(line);
  }
  return out;
}

function levelOf(s: string, word: string): TrainerLevel {
  if (!(TRAINER_LEVELS as readonly string[]).includes(s)) throw new Error(`Unbekanntes Niveau „${s}“: ${word}`);
  return s as TrainerLevel;
}

function extras(lines: string[]) {
  const get = (mark: string) => lines.find(l => l.startsWith(`${mark} `))?.slice(2) ?? null;
  return { note: get('!'), auxWhy: get('>'), wrong: get('~')?.split(/\s+/) ?? [], sentences: lines.filter(l => !/^[!>~] /.test(l)) };
}

function sentence(line: string): { text: string; en: string } {
  const m = line.match(/^(.+?)\s+=\s+(.+)$/);
  if (!m) throw new Error(`Satz ohne „= English“: ${line}`);
  return { text: m[1]!, en: m[2]! };
}

export function parseVerben(text: string): PerfektPattern[] {
  return blocks(text, 6).map(({ head, lines }) => {
    const [word, praet, part, grund, level, en] = head as [string, string, string, string, string, string];
    if (!(GRUENDE as readonly string[]).includes(grund)) throw new Error(`Unbekannter Grund „${grund}“: ${word}`);
    if (!part.startsWith(prefixOf(praet))) throw new Error(`Partizip ohne Vorsilbe: ${word}`);
    const x = extras(lines);
    const p: PerfektPattern = {
      tense: 'perfekt', id: slug(word), word, praet, part, en, grund: grund as Grund, level: levelOf(level, word), note: x.note, auxWhy: x.auxWhy, wrong: x.wrong, sentences: [],
    };
    if ((grund === 'sich') !== word.startsWith('sich ')) throw new Error(`„sich“ im Infinitiv und als Grund gehören zusammen: ${word}`);
    p.sentences = x.sentences.map(line => {
      const { text: t, en: english } = sentence(line);
      const aux = t.match(/\[(\p{L}+)\]/u)?.[1];
      if (!aux || t.split('[').length !== 3 || !/(^|\s)\[\*\]/.test(t)) throw new Error(`Satz braucht [Hilfsverb] und [*]: ${line}`);
      const forms = auxOf(p) === 'haben' ? Object.keys(AUX_FORMS) : Object.values(AUX_FORMS);
      if (!forms.includes(aux.toLowerCase())) throw new Error(`[${aux}] passt nicht zu ${auxOf(p)}: ${line}`);
      return { text: t.replace(`[${aux}]`, '{a}').replace('[*]', '{p}'), aux, en: english };
    });
    return p;
  });
}

/** `verben` supplies the participles that serve as wrong options. */
export function parsePraeteritum(text: string, verben: readonly PerfektPattern[]): PraetPattern[] {
  return blocks(text, 4).map(({ head, lines }) => {
    const [word, praet, level, en] = head as [string, string, string, string];
    const x = extras(lines);
    const { stem, praet: verb } = partsOf({ word, praet });
    const part = verben.find(v => infinitive(v.word) === word)?.part;
    if (x.wrong.length === 0 && !part) throw new Error(`Falsche Formen (~) fehlen: ${word}`);
    const wrong = x.wrong.length > 0 ? x.wrong : verb === withTe(stem) ? [`${stem}ete`, `${verb}te`, part!] : [withTe(stem), withTe(verb.replace(/te$/, 't')), part!];
    return {
      tense: 'praet', id: `pt-${slug(word)}`, word, praet, en, level: levelOf(level, word), note: x.note, wrong,
      sentences: x.sentences.map(line => {
        const { text: t, en: english } = sentence(line);
        const person = t.match(/\[(ich|du|wir|ihr)\]/)?.[1];
        if (!person || t.split('[').length !== 2) throw new Error(`Satz braucht genau eine Lücke [ich|du|wir|ihr]: ${line}`);
        return { text: t.replace(`[${person}]`, '{v}'), person: person as Person, en: english };
      }),
    };
  });
}

// ── explanations ─────────────────────────────────────────────────────────────

function auxWhy(p: PerfektPattern): string {
  if (p.auxWhy) return p.auxWhy;
  const v = infinitive(p.word);
  return {
    ort: `**${v}**: Bewegung von A nach B (neuer Ort) → **sein**.`,
    wandel: `**${v}**: Der Zustand ändert sich (vorher anders als nachher) → **sein**.`,
    fest: `**${v}** ist eine Ausnahme: keine Bewegung, aber immer mit **sein**.`,
    geschehen: '**passieren, geschehen, gelingen** stehen immer mit **sein**. Das musst du dir merken.',
    akk: `Bei **${v}** kann ein Akkusativobjekt stehen (wen oder was?) → **haben**.`,
    sich: `**sich ${v}** ist reflexiv → immer **haben**.`,
    sonst: `**${v}**: kein neuer Ort und kein neuer Zustand → **haben**.`,
    lage: `**${v}** ist eine Position, keine Bewegung → im Standarddeutschen **haben**. In Süddeutschland, Österreich und der Schweiz steht hier **sein**; das ist dort richtig.`,
  }[p.grund];
}

/** Rule for the type. Shown before the participle is asked, so it must not contain it. */
function typWhy(p: PerfektPattern): string {
  const { prefix, base } = partsOf(p);
  switch (typOf(p)) {
    case 'ge-t': return 'Regelmäßiges Verb: **ge-** + Stamm + **-t**.';
    case 'ge-en': return `Starkes Verb: **ge-** vorne, **-${p.part.endsWith('en') ? 'en' : 'n'}** am Ende. Der Vokal kann sich ändern, das musst du mitlernen.`;
    case 'gemischt': return 'Gemischtes Verb: Der Stamm ändert sich wie bei starken Verben, die Endung ist **-t** wie bei regelmäßigen.';
    case 'mitte': return `**${prefix}-** ist trennbar: **-ge-** steht zwischen **${prefix}-** und dem Verb.`;
    case 'ohne': {
      if (isIeren(p)) return `Verben auf **-ieren** bekommen kein ge-${prefix ? `, auch nicht mit **${prefix}-**` : ''}. Endung: **-t**.`;
      const own = base.match(UNTRENNBAR)![0];
      return prefix
        ? `**${prefix}-** ist trennbar, aber danach kommt das untrennbare **${own}-** → kein ge-.`
        : `**${own}-** ist ${/^(über|unter|wieder)$/.test(own) ? 'hier' : 'immer'} untrennbar (nicht betont) → kein ${own === 'ge' ? 'zweites ' : ''}ge-.`;
    }
  }
}

function partWhy(p: PerfektPattern): string {
  const { stem, prefix } = partsOf(p);
  const regular = p.part.endsWith(withT(stem));
  if (!regular) return `Stammformen: ${infinitive(p.word)} – ${p.praet} – **${p.part}**. Auswendig lernen.`;
  const end = needsE(stem) ? '-et' : '-t';
  const front = typOf(p) === 'ohne' ? prefix && `${prefix}- + ` : `${prefix && `${prefix}- + `}ge- + `;
  return `${front}${stem} + **${end}** = **${p.part}**.${end === '-et' ? ' Mit -e-, weil man es sonst kaum sprechen kann.' : ''}`;
}

function praetTypWhy(p: PraetPattern, typ: PraetTyp): string {
  if (typ === 'schwach') return `**${p.word}** bildet das Präteritum regelmäßig: Stamm + **-te**.`;
  if (typ === 'stark') return `**${p.word}** ist stark: neuer Stamm, bei ich/er/sie **ohne Endung**.`;
  return /^(können|müssen|dürfen|mögen)$/.test(p.word)
    ? `Modalverb: Der Umlaut fällt weg, dazu kommt **-te**.`
    : `**${p.word}** ist gemischt: neuer Stamm, aber Endung **-te**.`;
}

const PERSON_WHY: Record<Person, string> = { ich: 'ich/er/sie/es', du: 'du', wir: 'wir/sie/Sie', ihr: 'ihr' };

// ── cards ────────────────────────────────────────────────────────────────────

/** Typed answers: capitals don't matter, ae/oe/ue/ss do as replacements, but "gegeßen" is a mistake. */
export function acceptForm(answer: string) {
  const ok = [normalize(answer, { strictUmlaut: true }), normalize(answer)];
  return (given: string) => ok.includes(normalize(given, { strictUmlaut: true }));
}

const capitalLike = (model: string, s: string) => (/^\p{Lu}/u.test(model) ? s.charAt(0).toUpperCase() + s.slice(1) : s);

/** The auxiliary's counterpart: "Hast" ↔ "Bist". */
function auxPair(aux: string): [string, string] {
  const l = aux.toLowerCase();
  const haben = l in AUX_FORMS ? l : Object.keys(AUX_FORMS).find(k => AUX_FORMS[k] === l)!;
  return [capitalLike(aux, haben), capitalLike(aux, AUX_FORMS[haben]!)];
}

/** "einkaufen – kaufte ein – hat eingekauft" */
export const stammformen = (p: PerfektPattern) =>
  `${p.word.replace(/\s*\(.*?\)/g, '')} – ${p.word.startsWith('sich ') ? p.praet.replace(/^\S+/, '$& sich') : p.praet} – ${auxOf(p) === 'sein' ? 'ist' : 'hat'} ${p.word.startsWith('sich ') ? 'sich ' : ''}${p.part}`;

function perfektSteps(p: PerfektPattern, aux: string, rng: Rng): Step[] {
  const inf = infinitive(p.word);
  const typ = typOf(p);
  return [
    { kind: 'aux', question: 'haben oder sein?', ...(p.grund === 'lage' ? { hint: 'Standard, nicht süddeutsch' } : {}), options: auxPair(aux), answer: aux, why: auxWhy(p) },
    { kind: 'typ', question: 'Wie bildet man das Partizip II?', hint: inf, options: Object.values(TYP_LABEL), answer: TYP_LABEL[typ], why: typWhy(p) },
    { kind: 'part', question: 'Wie heißt das Partizip II?', hint: inf, options: withDistractors(p.part, wrongParticiples(p, rng), 4, rng), answer: p.part, why: partWhy(p), accept: acceptForm(p.part) },
  ];
}

function perfektCard(p: PerfektPattern, seen: number, mode: string, rng: Rng): TrainerCard {
  const s = rotate(p.sentences, seen);
  const only: Partial<Record<string, StepKind>> = { hilfsverb: 'aux', partizip: 'part' };
  const steps = perfektSteps(p, s.aux, rng).filter(st => !only[mode] || st.kind === only[mode]);
  const south = p.grund === 'lage' ? `Süddeutsch, österreichisch und schweizerisch: ich bin ${p.part}.` : null;
  const note = [p.note, south].filter(Boolean).join(' · ');
  const fill = (a: string, part: string) => s.text.replace('{a}', a).replace('{p}', part);
  return {
    patternId: p.id,
    level: p.level,
    label: p.word.replace(/\s*\(.*?\)/g, ''),
    labelEn: p.en,
    prompts: steps.map(st => (st.kind === 'aux' ? fill('___', mode === 'hilfsverb' ? p.part : '______') : fill(`**${s.aux}**`, '______'))),
    solved: fill(`**${s.aux}**`, `**${p.part}**`),
    en: s.en,
    ...(note ? { note } : {}),
    summary: stammformen(p),
    steps,
  };
}

function praetCard(p: PraetPattern, seen: number, rng: Rng): TrainerCard {
  const s = rotate(p.sentences, seen);
  const typ = praetTypOf(p);
  const ich = p.praet.split(' ')[0]!;
  const cap = (f: string) => (s.text.startsWith('{v}') ? capitalLike('X', f) : f);
  const answer = cap(conjugate(ich, s.person));
  const steps: Step[] = [
    ...(typ ? [{ kind: 'ptyp' as const, question: 'Wie bildet das Verb das Präteritum?', hint: p.word, options: Object.values(PRAET_LABEL), answer: PRAET_LABEL[typ], why: praetTypWhy(p, typ) }] : []),
    {
      kind: 'pform', question: 'Welche Form im Präteritum?', hint: p.word,
      options: withDistractors(answer, wrongPraet(p, s.person).map(cap), 4, rng), answer,
      why: s.person === 'ich' ? `Stammform: ${p.word} – **${p.praet}**. ich und er/sie/es haben dieselbe Form.` : `Stammform: ${p.word} – ${p.praet}. Mit ${PERSON_WHY[s.person]}: ${ich} + -${conjugate(ich, s.person).slice(ich.length)} = **${conjugate(ich, s.person)}**.`,
      accept: acceptForm(answer),
    },
  ];
  return {
    patternId: p.id,
    level: p.level,
    label: `${p.word} (Präteritum)`,
    labelEn: p.en,
    prompts: steps.map(() => s.text.replace('{v}', '_____')),
    solved: s.text.replace('{v}', `**${answer}**`),
    en: s.en,
    ...(p.note ? { note: p.note } : {}),
    summary: `${p.word} – ${p.praet} (Präteritum)`,
    steps,
  };
}

/** The card for a pattern's next sentence. Modes `hilfsverb` and `partizip` ask that one step only. */
export function buildCard(p: VergPattern, seen: number, mode = 'alle', rng: Rng = Math.random): TrainerCard {
  return p.tense === 'perfekt' ? perfektCard(p, seen, mode, rng) : praetCard(p, seen, rng);
}

// ── filters for the modes ────────────────────────────────────────────────────

export const isPerfekt = (p: VergPattern): p is PerfektPattern => p.tense === 'perfekt';
export const isPraet = (p: VergPattern): p is PraetPattern => p.tense === 'praet';
/** Principal parts must be learnt by heart, with or without prefix. */
export const isStark = (p: VergPattern) => isPerfekt(p) && !p.part.endsWith(withT(partsOf(p).stem));
export const hatVorsilbe = (p: VergPattern) => isPerfekt(p) && ['mitte', 'ohne'].includes(typOf(p));
