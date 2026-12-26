// Relativsätze trainer: TRAINER/relativsaetze/saetze.txt (format: README there) → patterns → cards.
// Pronouns, wrong options, explanations and the "join two sentences" exercise are all computed.

import { GENUS_NAME, KASUS_NAME, declineDeterminer, type Genus, type Kasus } from '@core/engine/deklination';
import { normalize } from '@core/engine/grading';
import { NUR_AKKUSATIV, NUR_DATIV, WECHSEL } from '@core/engine/praepositionen';
import {
  TRAINER_LEVELS, rotate, withDistractors,
  type TrainerCard, type TrainerLevel, type TrainerMode, type TrainerPattern, type TrainerStep,
} from '@core/engine/trainer';

/** Kinds with a declined pronoun: Genus → Kasus → Pronomen. */
const CASE_OF = { nom: 'nom', akk: 'akk', dat: 'dat', gen: 'gen', 'praep-akk': 'akk', 'praep-dat': 'dat' } as const satisfies Record<string, Kasus>;
type CaseKind = keyof typeof CASE_OF;
/** was = after alles/das Beste/a whole clause, nomen = the contrast "das Buch, das",
 *  ort = a place that is Subjekt/Objekt, wor = worüber, womit … */
const WORD_KINDS = ['was', 'nomen', 'wo', 'wohin', 'ort', 'wor'] as const;
type WordKind = (typeof WORD_KINDS)[number];
export type RelKind = CaseKind | WordKind;

const FRAGE_KASUS = { wo: 'dat', wohin: 'akk', wann: 'dat' } as const;

export interface RelSentence {
  /** Main clause up to the comma; `{Bezugswort}` and `<other noun>` still marked. */
  before: string;
  /** Rest of the main clause: ", ist nett." or just "." */
  after: string;
  en: string;
  /** Can be shown as two main clauses to join. */
  joinable: boolean;
  genus: Genus;
  /** Nominative without article ("Kollege", "jemand"); empty if the clause has no noun to refer to. */
  noun: string;
  prep: string | null;
  frage: keyof typeof FRAGE_KASUS | null;
  /** Infinitive or fixed combination that explains the case ("helfen", "warten auf"). */
  rule: string;
  /** Kasus of a place that isn't asked with Wo? (kind "ort"). */
  kasus: 'nom' | 'akk' | null;
  /** Relative clause after the pronoun: subject (empty if the pronoun is the subject), middle, verb. */
  subject: string;
  middle: string;
  /** Finite verb, split if separable: ["ab", "hole"]. */
  verb: [prefix: string, stem: string];
  /** Also correct when typed. */
  also: string[];
  /** Wrong wo-word (kind "wor"). */
  wrong: string;
}

export interface RelPattern extends TrainerPattern {
  kind: RelKind;
  note: string | null;
  sentences: RelSentence[];
}

const isCase = (k: RelKind): k is CaseKind => k in CASE_OF;
const join = (...parts: string[]) => parts.filter(Boolean).join(' ');
const upper = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const list = (t: string | undefined) => (t ?? '').split(',').map(x => x.trim()).filter(Boolean);

// ── parser ───────────────────────────────────────────────────────────────────

function parseSentence(raw: string, kind: RelKind): RelSentence {
  const fail = (why: string): never => { throw new Error(`${why}: ${raw}`); };
  const m = raw.match(/^(- )?(.+), \[([^\]]+)\]([.,?!].*?) = (.+)$/) ?? fail('Erwartet „Hauptsatz, [Relativsatz]. = English“');
  const f = m[3]!.split('|').map(x => x.trim());
  const s: RelSentence = {
    before: m[2]!, after: m[4]!, en: m[5]!, joinable: !m[1],
    genus: 'n', noun: '', prep: null, frage: null, rule: '', kasus: null,
    subject: '', middle: '', verb: ['', ''], also: [], wrong: '',
  };

  if (kind !== 'was' && kind !== 'wor') {
    const [, genus, noun] = f.shift()!.match(/^([mfnp]) (\S+)$/) ?? fail('Genus + Bezugswort fehlen');
    s.genus = genus as Genus;
    s.noun = noun!;
    if (!s.before.includes('{')) fail('Bezugswort ist nicht mit {} markiert');
  }

  if (kind === 'was') { if (f.shift() !== 'was') fail('„was |“ erwartet'); }
  else if (kind === 'ort') {
    const [k = '', rule = ''] = f.shift()!.split(' ');
    if (k !== 'nom' && k !== 'akk') return fail('nom oder akk erwartet');
    s.kasus = k;
    s.rule = rule;
  } else if (kind === 'wor') {
    const [, prep, rule, wrong] = f.shift()!.match(/^(\S+) !(.+) \/ (\S+)$/) ?? fail('„an !denken an / womit“ erwartet');
    Object.assign(s, { prep, rule, wrong });
  } else if (isCase(kind)) {
    const field = f.shift() ?? '';
    if (kind === 'akk' || kind === 'dat') s.rule = field || fail('Verb fehlt');
    else if (field && kind !== 'nom') {
      const [, prep, sign, info] = field.match(/^(\S+)(?: ([?!])(.+))?$/) ?? fail('Präposition unklar');
      s.prep = prep!;
      if (sign === '?') s.frage = info! in FRAGE_KASUS ? (info as RelSentence['frage']) : fail('Unbekannte Frage');
      else s.rule = info ?? '';
      if (kind !== 'gen') {
        const kasus = NUR_DATIV.includes(prep!) ? 'dat' : NUR_AKKUSATIV.includes(prep!) ? 'akk' : s.frage ? FRAGE_KASUS[s.frage] : null;
        if (!kasus && !(WECHSEL.includes(prep!) && s.rule)) fail('Wechselpräposition braucht ?wo/?wohin/?wann oder !Verbindung');
        if (kasus && kasus !== CASE_OF[kind]) fail(`„${prep}“ passt nicht zum Kasus`);
      }
    } else if (field) fail('Beim Subjekt steht kein Verb');
    if (kind.startsWith('praep') && !s.prep) fail('Präposition fehlt');
  }

  const clause = f.shift() || fail('Relativsatz fehlt');
  s.also = list(f.shift());
  if (f.length) fail('Zu viele Felder');
  const words = clause.split(' ');
  const last = words.pop()!.split('_');
  s.verb = last.length === 2 ? [last[0]!, last[1]!] : ['', last[0]!];
  let rest = words.join(' ');
  if (kind === 'akk' || kind === 'dat') {
    const cut = rest.indexOf('/');
    s.subject = cut < 0 ? (words[0] ?? fail('Subjekt fehlt')) : rest.slice(0, cut).trim();
    rest = cut < 0 ? words.slice(1).join(' ') : rest.slice(cut + 1).trim();
  }
  if (rest.includes('/')) fail('„/“ nur bei akk und dat');
  s.middle = rest;
  return s;
}

/** saetze.txt → patterns. Throws on anything malformed, so a typo fails the build. */
export function parseRelativsaetze(text: string): RelPattern[] {
  const out: RelPattern[] = [];
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('//')) continue;
    const current = out.at(-1);
    if (line.startsWith('# ')) {
      const [id = '', kind = '', level = '', ...more] = line.slice(2).split('|').map(x => x.trim());
      const known = kind in CASE_OF || (WORD_KINDS as readonly string[]).includes(kind);
      if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id) || !known || !(TRAINER_LEVELS as readonly string[]).includes(level) || more.length) throw new Error(`Kopfzeile unklar: ${line}`);
      if (out.some(p => p.id === id)) throw new Error(`Doppelte id: ${id}`);
      out.push({ id, kind: kind as RelKind, level: level as TrainerLevel, note: null, sentences: [] });
    } else if (!current) throw new Error(`Satz vor der ersten Kopfzeile: ${line}`);
    else if (line.startsWith('! ')) current.note = line.slice(2);
    else current.sentences.push(parseSentence(line, current.kind));
  }
  return out;
}

// ── pronouns ─────────────────────────────────────────────────────────────────

/** Relative pronoun = definite article, except Genitiv and Dativ Plural. */
export function relativePronoun(g: Genus, k: Kasus): string {
  if (k === 'gen') return g === 'm' || g === 'n' ? 'dessen' : 'deren';
  return g === 'p' && k === 'dat' ? 'denen' : declineDeterminer('der', g, k);
}

const WELCH: Record<string, string> = { der: 'welcher', die: 'welche', das: 'welches', den: 'welchen', dem: 'welchem', denen: 'welchen' };
/** "in der" → ["in der", "in welcher"]; dessen/deren have no welch- form. */
function withWelch(form: string): string[] {
  const words = form.split(' ');
  const w = WELCH[words.pop()!];
  return w ? [form, join(...words, w)] : [form];
}

/** wo + an → woran, da + mit → damit. */
export const compound = (first: 'wo' | 'da', prep: string) => first + (/^[aeiouäöü]/.test(prep) ? 'r' : '') + prep;

const PERSONAL: Record<Genus, Record<'nom' | 'akk' | 'dat', string>> = {
  m: { nom: 'er', akk: 'ihn', dat: 'ihm' },
  f: { nom: 'sie', akk: 'sie', dat: 'ihr' },
  n: { nom: 'es', akk: 'es', dat: 'ihm' },
  p: { nom: 'sie', akk: 'sie', dat: 'ihnen' },
};

// ── text pieces ──────────────────────────────────────────────────────────────

const unmarked = (t: string) => t.replace(/[{}<>]/g, '');
const marked = (t: string) => unmarked(t.replace(/\{(.+?)\}/, '**$1**'));
const surface = (s: RelSentence) => s.before.match(/\{(.+?)\}/)?.[1] ?? '';
/** Further nouns the clause could wrongly be linked to. */
const rivals = (s: RelSentence) => [...s.before.matchAll(/<(.+?)>/g)].map(m => m[1]!);
/** Noun phrase as an answer option: no capital that shows it opened the sentence. */
const option = (t: string) => t.replace(/^(Der|Die|Das|Ein|Eine) /, a => a.toLowerCase());
const clauseText = (s: RelSentence) => join(s.subject, s.middle, s.verb.join(''));
/** "der Kollege"; jemand/alle have no article. */
const withArticle = (s: RelSentence) => (/^[a-zäöü]/.test(s.noun) ? s.noun : `${declineDeterminer('der', s.genus, 'nom')} ${s.noun}`);
/** What belongs to somebody in a Genitiv clause: "neues Album". */
const possessed = (s: RelSentence) => `${s.middle} `.match(/^.*?[A-ZÄÖÜ]\S*/)?.[0] ?? '';

/** Bezugsworte after which "das" is also used, so it is never offered as wrong. */
const DAS_TOO = /^(etwas|nichts|vieles|einiges|manches)$/i;

const BEZUG = {
  nomen: 'ein Nomen (das Buch …)',
  pronomen: 'ein Pronomen (alles, das …)',
  adjektiv: 'ein Adjektiv ohne Nomen (das Beste …)',
  satz: 'der ganze Satz davor',
} as const;
type Bezug = keyof typeof BEZUG;

export function bezugOf(p: RelPattern, s: RelSentence): Bezug {
  if (p.kind === 'nomen') return 'nomen';
  const word = surface(s);
  if (!word) return 'satz';
  return word.includes(' ') ? 'adjektiv' : 'pronomen';
}

// ── steps ────────────────────────────────────────────────────────────────────

type Rng = () => number;
interface Opts { mode?: string; rng?: Rng }

export const STEP_NAMES = { bezug: 'Bezugswort', genus: 'Genus', kasus: 'Kasus', rolle: 'Ort oder Objekt', pronomen: 'Relativwort', satz: 'Satzbau' };
type Step = TrainerStep & { kind: keyof typeof STEP_NAMES };

const typed = (...accepted: string[]) => (given: string) => accepted.some(a => normalize(a) === normalize(given));

/** "helfen + Dativ", "Subjekt → Nominativ" … */
function ruleText(s: RelSentence, k: Kasus): string {
  if (k === 'nom') return 'Subjekt (Nominativ)';
  if (k === 'gen') return `wessen ${possessed(s)}? (Genitiv)`;
  if (s.frage) return `${s.prep} (${upper(s.frage)}?) + ${KASUS_NAME[k]}`;
  return `${s.rule || s.prep} + ${KASUS_NAME[k]}`;
}

function kasusWhy(s: RelSentence, k: Kasus): string {
  if (k === 'nom') return 'Im Relativsatz fehlt noch das **Subjekt** (Wer oder was?), also **Nominativ**.';
  if (k === 'gen') {
    const extra = s.prep ? ` Die Präposition **${s.prep}** bestimmt nur den Kasus von **${possessed(s)}**.` : '';
    return `**Wessen ${possessed(s)}?** Es geht um Besitz oder Zugehörigkeit, also **Genitiv**.${extra}`;
  }
  const name = `**${KASUS_NAME[k]}**`;
  if (s.frage) return `Wechselpräposition **${s.prep}**: ${upper(s.frage)}? → ${name}.`;
  if (s.prep) return s.rule ? `**${s.rule}** steht mit ${name}. Das ist fest.` : `**${s.prep}** steht immer mit ${name}.`;
  return `**${s.rule}** + ${name} (${k === 'akk' ? 'Wen oder was?' : 'Wem?'}). Das Subjekt ist schon da: **${s.subject}**.`;
}

function pronounStep(s: RelSentence, k: Kasus, rng: Rng): Step {
  const answer = relativePronoun(s.genus, k);
  const same = (['nom', 'akk', 'dat', 'gen'] as const).map(c => relativePronoun(s.genus, c));
  // f, n and Plural have only three forms of their own; "den" is the classic slip for "denen".
  const fill = s.genus === 'f' ? 'dem' : 'den';
  let why = `Bezugswort: **${withArticle(s)}** (${GENUS_NAME[s.genus]}) · ${ruleText(s, k)} → **${answer}**.`;
  if (answer === 'denen') why += ' Im Dativ Plural heißt das Relativpronomen **denen**, nicht „den“.';
  if (k === 'gen') why += ' Danach steht kein Artikel.';
  return {
    kind: 'pronomen', question: 'Welches Relativpronomen?', hint: `${withArticle(s)} · ${GENUS_NAME[s.genus]} · ${KASUS_NAME[k]}`,
    options: withDistractors(answer, [...same, fill], 4, rng), answer, why,
    accept: typed(...withWelch(answer).flatMap(f => (s.prep ? [f, `${s.prep} ${f}`] : [f]))),
  };
}

function caseSteps(s: RelSentence, k: Kasus, rng: Rng): Step[] {
  const steps: Step[] = [];
  const word = option(surface(s));
  if (rivals(s).length) {
    steps.push({
      kind: 'bezug', question: 'Welches Wort beschreibt der Relativsatz?', options: withDistractors(word, rivals(s).map(option), 4, rng), answer: word,
      why: `Gemeint ist **${withArticle(s)}**: Nur das passt zum Inhalt des Relativsatzes. Das Bezugswort bestimmt das Genus.`,
    });
  }
  const genus = GENUS_NAME[s.genus];
  const base = withArticle(s);
  let why = `**${base}** ist **${genus}**.`;
  if (s.genus === 'p') why = `**${base}** steht im **Plural**. Dann ist das Genus egal.`;
  else if (base === s.noun) why = `Nach **${base}** steht das Relativpronomen im **Maskulinum**.`;
  steps.push(
    { kind: 'genus', question: 'Welches Genus hat das Bezugswort, oder ist es Plural?', options: Object.values(GENUS_NAME), answer: genus, why },
    { kind: 'kasus', question: 'Welcher Kasus im Relativsatz?', options: Object.values(KASUS_NAME), answer: KASUS_NAME[k], why: kasusWhy(s, k) },
    pronounStep(s, k, rng),
  );
  return steps;
}

const ROLLE = { nom: 'Subjekt', akk: 'Akkusativobjekt', wo: 'Ort (Wo?)', wohin: 'Ziel (Wohin?)' } as const;

function placeSteps(kind: 'wo' | 'wohin' | 'ort', s: RelSentence, rng: Rng): Step[] {
  const role = kind === 'ort' ? s.kasus! : kind;
  const answer = kind === 'ort' ? relativePronoun(s.genus, s.kasus!) : kind;
  const why = {
    nom: 'Im Relativsatz fehlt das **Subjekt** (Wer oder was?).',
    akk: `**${s.rule}** + Akkusativ: Wen oder was? Gefragt ist das Objekt, nicht der Ort.`,
    wo: 'Der Relativsatz sagt, was an diesem Ort ist oder passiert: **Wo?**',
    wohin: 'Im Relativsatz gibt es eine Bewegung zu diesem Ziel: **Wohin?**',
  }[role];
  const wordWhy = kind === 'ort'
    ? `Bezugswort: **${withArticle(s)}** (${GENUS_NAME[s.genus]}) · ${ROLLE[role]} → **${answer}**. **wo** steht nur, wenn man „Wo?“ fragen kann.`
    : `${ROLLE[role]} → **${answer}**${s.also.length ? `. Auch richtig: **${s.also.join('** oder **')}**` : ''}.`;
  const wrong = kind === 'ort'
    ? ['wo', 'wohin', `in ${relativePronoun(s.genus, 'dat')}`]
    : ['wo', 'wohin', relativePronoun(s.genus, 'akk'), 'was'];
  return [
    { kind: 'rolle', question: `Welche Rolle hat „${surface(s)}“ im Relativsatz?`, options: Object.values(ROLLE), answer: ROLLE[role], why },
    {
      kind: 'pronomen', question: 'Welches Relativwort?', hint: ROLLE[role], options: withDistractors(answer, wrong, 4, rng), answer, why: wordWhy,
      accept: typed(...withWelch(answer), ...s.also.flatMap(withWelch)),
    },
  ];
}

function wasSteps(p: RelPattern, s: RelSentence, rng: Rng): Step[] {
  const bezug = bezugOf(p, s);
  const word = surface(s);
  const why: Record<Bezug, string> = {
    nomen: `Der Relativsatz beschreibt das Nomen **${s.noun}**.`,
    pronomen: `Der Relativsatz beschreibt **${word.toLowerCase()}**. Das ist kein Nomen, sondern ein Pronomen.`,
    adjektiv: `Nach **${option(word)}** kommt kein Nomen, das Adjektiv steht allein.`,
    satz: 'Kein einzelnes Wort ist gemeint, sondern die ganze Aussage davor.',
  };
  const after: Record<Bezug, string> = {
    nomen: '', pronomen: `Nach **${word.toLowerCase()}**`, adjektiv: 'Nach einem Superlativ (oder das Erste, das Einzige) ohne Nomen', satz: 'Bezieht sich der Relativsatz auf den ganzen Satz,',
  };
  const step = (answer: string, wrong: string[], text: string, accepted: string[], hint?: string): Step => ({
    kind: 'pronomen', question: 'Welches Relativwort?', ...(hint ? { hint } : {}), options: withDistractors(answer, wrong, 4, rng), answer, why: text, accept: typed(...accepted),
  });
  let second: Step;
  if (p.kind === 'nomen') {
    second = step('das', ['was', 'dass', 'wo'], `Nach einem neutralen Nomen steht **das**: ${withArticle(s)}, **das** … Das Wort **was** passt nur ohne Nomen, und **dass** ist eine Konjunktion.`, withWelch('das'));
  } else if (p.kind === 'wor') {
    const answer = compound('wo', s.prep!);
    second = step(answer, [compound('da', s.prep!), 'was', s.wrong], `**${s.rule}**: ${after[bezug]} steht **wo(r)- + ${s.prep}** = **${answer}**. Mit **da(r)-** beginnt kein Relativsatz.`, [answer, ...s.also.flatMap(withWelch)], s.rule);
  } else {
    const dasToo = bezug === 'adjektiv' || DAS_TOO.test(word);
    second = step('was', dasToo ? ['dass', 'wo', 'die'] : ['das', 'dass', 'wo'], `${after[bezug]} steht **was**.${dasToo ? ' Seltener steht hier auch **das**.' : ''}`, dasToo ? ['was', 'das'] : ['was']);
  }
  return [
    { kind: 'bezug', question: 'Worauf bezieht sich der Relativsatz?', options: Object.values(BEZUG), answer: BEZUG[bezug], why: why[bezug] },
    second,
  ];
}

// ── joining two sentences ────────────────────────────────────────────────────

/** Subject clauses only in the middle: at the end "…, der wohnt in Köln" is normal spoken German. */
export const canJoin = (p: RelPattern, s: RelSentence) =>
  s.joinable && (p.kind === 'akk' || p.kind === 'dat' || (p.kind === 'nom' && s.after.startsWith(',')));

/** The relative clause as a sentence of its own: "Ich hole sie morgen vom Bahnhof ab." */
export function mainClause(s: RelSentence, k: 'nom' | 'akk' | 'dat'): string {
  const pron = PERSONAL[s.genus][k];
  const [prefix, verb] = s.verb;
  return `${upper(join(...(k === 'nom' ? [pron, verb] : [s.subject, verb, pron]), s.middle, prefix))}.`;
}

function joinCard(p: RelPattern, s: RelSentence, rng: Rng): TrainerCard {
  const k = CASE_OF[p.kind as CaseKind] as 'nom' | 'akk' | 'dat';
  const rel = relativePronoun(s.genus, k);
  const pron = PERSONAL[s.genus][k];
  const [prefix, verb] = s.verb;
  const end = prefix + verb;
  const answer = join(rel, s.subject, s.middle, end);
  const otherCase = s.genus === 'p' && k === 'dat' ? 'den' : relativePronoun(s.genus, k === 'dat' ? 'akk' : 'dat');
  const wrong = [
    join(rel, s.subject, verb, s.middle, prefix),
    join(rel, s.subject, pron, s.middle, end),
    join(otherCase, s.subject, s.middle, end),
  ];
  const before = unmarked(s.before);
  return {
    ...frame(p, s, k),
    prompts: [`${before}${s.after.replace(/^,/, '')} ${mainClause(s, k)}`],
    solved: `${before}, **${answer}**${s.after}`,
    steps: [{
      kind: 'satz', question: 'Mach daraus einen Relativsatz:', hint: `${before}, …${s.after}`, options: withDistractors(answer, wrong, 4, rng), answer,
      why: `Das konjugierte Verb (**${end}**) steht am Ende. **${rel}** ersetzt **${pron}** (${GENUS_NAME[s.genus]}, ${KASUS_NAME[k]}), also kein zweites Pronomen.`,
    }],
  };
}

// ── cards ────────────────────────────────────────────────────────────────────

function summaryOf(p: RelPattern, s: RelSentence, answer: string): string {
  if (isCase(p.kind)) return `${withArticle(s)} (${GENUS_NAME[s.genus]}) · ${ruleText(s, CASE_OF[p.kind])} → ${answer}`;
  if (p.kind === 'wo' || p.kind === 'wohin' || p.kind === 'ort') return `${surface(s).includes(' ') ? withArticle(s) : s.noun} · ${ROLLE[p.kind === 'ort' ? s.kasus! : p.kind]} → ${answer}`;
  const word = surface(s).replace(/^\S+/, w => w.toLowerCase()) || 'ganzer Satz';
  return p.kind === 'wor' ? `${word} · ${s.rule} → ${answer}` : `${word} → ${answer}`;
}

function frame(p: RelPattern, s: RelSentence, k: Kasus) {
  return { patternId: p.id, level: p.level, en: s.en, summary: summaryOf(p, s, relativePronoun(s.genus, k)) };
}

/** Prompts, solved sentence and steps for the pattern's next sentence. */
export function buildCard(p: RelPattern, seen: number, opts: Opts = {}): TrainerCard {
  const rng = opts.rng ?? Math.random;
  if (opts.mode === 'satzbau') return joinCard(p, rotate(p.sentences.filter(s => canJoin(p, s)), seen), rng);
  const s = rotate(p.sentences, seen);
  let steps: Step[];
  if (isCase(p.kind)) {
    const k = CASE_OF[p.kind];
    steps = opts.mode === 'pronomen' ? [pronounStep(s, k, rng)] : caseSteps(s, k, rng);
  } else if (p.kind === 'wo' || p.kind === 'wohin' || p.kind === 'ort') steps = placeSteps(p.kind, s, rng);
  else steps = wasSteps(p, s, rng);

  const answer = steps.at(-1)!.answer;
  const prep = isCase(p.kind) && s.prep ? `${s.prep} ` : '';
  const tail = ` ${clauseText(s)}${s.after}`;
  return {
    patternId: p.id,
    level: p.level,
    // Only once the Bezugswort has been found may it be marked.
    prompts: steps.map(st => `${st.kind === 'bezug' ? unmarked(s.before) : marked(s.before)}, ${prep}_____${tail}`),
    solved: `${unmarked(s.before)}, **${prep}${answer}**${tail}`,
    en: s.en,
    ...(p.note ? { note: p.note } : {}),
    summary: summaryOf(p, s, answer),
    steps,
  };
}

// ── modes ────────────────────────────────────────────────────────────────────

const ofKind = (...kinds: RelKind[]) => (p: RelPattern) => kinds.includes(p.kind);

export const MODES: TrainerMode<RelPattern>[] = [
  { id: 'subjekt-objekt', title: 'Subjekt oder Objekt?', desc: 'der Mann, der … / der Mann, den …', filter: ofKind('nom', 'akk') },
  { id: 'praeposition', title: 'Mit Präposition', desc: 'die Frau, mit der … / der Bus, auf den …', filter: ofKind('praep-akk', 'praep-dat') },
  { id: 'dativ-genitiv', title: 'Dativ & Genitiv', desc: 'dem, der, denen, dessen, deren', filter: ofKind('dat', 'gen') },
  { id: 'was-wo', title: 'was, wo, worüber', desc: 'alles, was … / die Stadt, wo … / etwas, woran …', filter: p => !isCase(p.kind) },
  { id: 'pronomen', title: 'Nur Pronomen', desc: 'Genus und Kasus stehen da, du wählst die Form', filter: p => isCase(p.kind), schedule: false },
  { id: 'satzbau', title: 'Zwei Sätze verbinden', desc: 'Aus zwei Hauptsätzen wird ein Relativsatz: Verb ans Ende', filter: p => p.sentences.some(s => canJoin(p, s)), schedule: false },
  { id: 'endlos', title: 'Endlos', desc: 'Alles gemischt, bis du aufhörst', endless: true },
];
