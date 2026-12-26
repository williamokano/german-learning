// der/die/das trainer: parses TRAINER/artikel/*.txt (format: README there) and builds the
// cards: article → which rule → plural → article in the sentence.

import { slug } from '@core/content/praepositionen';
import { shuffle } from '@core/content/flashcards';
import {
  GENUS_NAME, KASUS_NAME, contract, declineDeterminer, parseDeterminer, type Genus,
} from '@core/engine/deklination';
import { normalize } from '@core/engine/grading';
import { TRAINER_LEVELS, rotate, withDistractors, type TrainerCard, type TrainerLevel, type TrainerPattern, type TrainerStep } from '@core/engine/trainer';

export type StepKind = 'genus' | 'grund' | 'plural' | 'form';
export const STEP_NAME: Record<StepKind, string> = {
  genus: 'der / die / das', grund: 'Regel erkennen', plural: 'Plural', form: 'Form im Satz',
};

export const ARTICLES = ['der', 'die', 'das'] as const;
export type Article = (typeof ARTICLES)[number];
type Sg = Exclude<Genus, 'p'>;
const GENUS_OF: Record<Article, Sg> = { der: 'm', die: 'f', das: 'n' };
const RELIABILITY = ['immer', 'fast immer', 'meistens'] as const;
export type Reliability = (typeof RELIABILITY)[number];

export type ArtikelKind = 'regel' | 'ausnahme' | 'wort' | 'bedeutung';

export interface ArtikelSentence {
  before: string;
  after: string;
  en: string;
  /** Only set where it contracts with the article ("in" + "dem" → "im"). */
  prep: string | null;
  kasus: 'akk' | 'dat';
  article: Article;
  /** Article word in the nominative: "der", "ein", "dieses". */
  det: string;
  noun: string;
  /** The noun as it appears in the sentence ("Kollegen"). */
  nounForm: string;
  /** Last part of a compound, which decides the gender. */
  last: string | null;
}

export interface ArtikelPattern extends TrainerPattern {
  kind: ArtikelKind;
  /** Rule ("-ung") or noun ("Löffel"). */
  title: string;
  /** null = differs from sentence to sentence. */
  article: Article | null;
  /** How far the rule can be trusted; for an exception: the rule it breaks. */
  reliability: Reliability | null;
  ruleArticle: Article | null;
  /** The rule as a sentence, or a hint for a single word. */
  why: string | null;
  /** Counter-examples shown with a rule. */
  except: string | null;
  /** The matching rule, if it isn't just title → article. */
  reason: string | null;
  wrongReasons: string[];
  topic: string | null;
  en: string | null;
  plural: string | null;
  /** Plurals that also exist and therefore must not be offered as wrong. */
  otherPlurals: string[];
  meanings: { article: Article; text: string }[];
  sentences: ArtikelSentence[];
}

const isArticle = (s: string | undefined): s is Article => (ARTICLES as readonly string[]).includes(s ?? '');

/** Articles whose nominative is this word: "ein" → der, das. */
function articlesOf(det: string): Article[] {
  if (!parseDeterminer(det)) throw new Error(`Unbekanntes Artikelwort: ${det}`);
  return ARTICLES.filter(a => declineDeterminer(det, GENUS_OF[a], 'nom') === det);
}

function parseSentence(line: string, p: ArtikelPattern): ArtikelSentence {
  const m = line.match(/^(.*?)\s*\[([^\]]+)\](.*?)\s+=\s+(.+)$/);
  if (!m) throw new Error(`Satz ohne [Lücke] oder „= English“: ${line}`);
  const tokens = m[2]!.split(' ');
  const prep = tokens[0] === 'akk' || tokens[0] === 'dat' ? null : tokens.shift()!;
  const kasus = tokens.shift();
  if (kasus !== 'akk' && kasus !== 'dat') throw new Error(`Kasus muss akk oder dat sein: ${line}`);

  if (!m[1] && !prep) throw new Error(`Die Lücke darf nur mit Präposition am Satzanfang stehen: ${line}`);

  let word = tokens.shift() ?? '';
  let explicit: Article | null = null;
  const colon = word.match(/^(der|die|das):(.+)$/);
  if (colon) [explicit, word] = [colon[1] as Article, colon[2]!];
  // Without its own noun the gap uses the pattern's: "[an dat das/Herzen]".
  const ownNoun = tokens.join(' ');
  if (!ownNoun && p.kind !== 'wort' && p.kind !== 'bedeutung') throw new Error(`Nomen fehlt: ${line}`);
  const [det = '', formOfDet] = word.split('/');
  const [full = '', last = null] = ownNoun.split('<');
  const [noun = '', nounForm = formOfDet ?? noun] = (full || p.title).split('/');

  const allowed = p.article ? [p.article] : p.kind === 'bedeutung' ? p.meanings.map(x => x.article) : [...ARTICLES];
  const fits = articlesOf(det).filter(a => allowed.includes(a) && (!explicit || a === explicit));
  if (fits.length === 0) throw new Error(`„${det}“ passt nicht zum Artikel: ${line}`);
  if (fits.length > 1) throw new Error(`„${det}“ ist nicht eindeutig, schreib z. B. ${fits[0]}:${det}: ${line}`);
  if (last && !noun.toLowerCase().endsWith(last.toLowerCase())) throw new Error(`${noun} endet nicht auf ${last}: ${line}`);
  return { before: m[1]!, after: m[3]!, en: m[4]!, prep, kasus, article: fits[0]!, det, noun, nounForm: formOfDet ?? nounForm, last };
}

const fieldsOf = (line: string) => line.split('|').map(s => s.trim());

function parse(text: string, header: (line: string) => ArtikelPattern): ArtikelPattern[] {
  const out: ArtikelPattern[] = [];
  let topic: string | null = null;
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('//')) continue;
    if (line.startsWith('== ')) { topic = line.slice(3); continue; }
    if (line.startsWith('#')) {
      const p = header(line);
      if (!TRAINER_LEVELS.includes(p.level)) throw new Error(`Unbekanntes Niveau: ${line}`);
      out.push({ ...p, topic });
      continue;
    }
    const p = out.at(-1);
    if (!p) throw new Error(`Zeile vor der ersten Kopfzeile: ${line}`);
    if (/^[>!] /.test(line)) p.why = line.slice(2);
    else if (line.startsWith('- ')) p.except = line.slice(2);
    else if (line.startsWith('= ')) p.reason = line.slice(2);
    else if (line.startsWith('? ')) p.wrongReasons = fieldsOf(line.slice(2));
    else p.sentences.push(parseSentence(line, p));
  }
  return out;
}

const blank = (kind: ArtikelKind, title: string, level: string): ArtikelPattern => ({
  id: '', kind, title, level: level as TrainerLevel, article: null, reliability: null, ruleArticle: null, why: null, except: null,
  reason: null, wrongReasons: [], topic: null, en: null, plural: null, otherPlurals: [], meanings: [], sentences: [],
});

function article(s: string | undefined, line: string): Article {
  if (!isArticle(s)) throw new Error(`der, die oder das erwartet: ${line}`);
  return s;
}
function reliability(s: string | undefined, line: string): Reliability {
  const r = RELIABILITY.find(x => x === s);
  if (!r) throw new Error(`immer, fast immer oder meistens erwartet: ${line}`);
  return r;
}

/** regeln.txt: `#` rule, `#!` exception. */
export function parseRegeln(text: string): ArtikelPattern[] {
  return parse(text, line => {
    const exception = line.startsWith('#! ');
    const f = fieldsOf(line.slice(exception ? 3 : 2));
    if (f.length !== (exception ? 6 : 5)) throw new Error(`Falsche Zahl von Feldern: ${line}`);
    const [id, art, level, title] = f as [string, string, string, string];
    const p = { ...blank(exception ? 'ausnahme' : 'regel', title, level), id: `${exception ? 'a' : 'r'}-${id}`, article: art === '*' ? null : article(art, line) };
    if (!exception) return { ...p, reliability: reliability(f[4], line) };
    return f[4] === '-' ? p : { ...p, ruleArticle: article(f[4], line), reliability: reliability(f[5], line) };
  });
}

/** woerter.txt: one noun per pattern. */
export function parseWoerter(text: string): ArtikelPattern[] {
  return parse(text, line => {
    const f = fieldsOf(line.slice(2));
    if (f.length !== 5) throw new Error(`Kopfzeile braucht 5 Felder: ${line}`);
    const [noun, art, level, plurals, en] = f as [string, string, string, string, string];
    const [plural = '', ...otherPlurals] = plurals.split('~');
    return { ...blank('wort', noun, level), id: `w-${slug(noun)}`, article: article(art, line), en, plural: plural === '-' ? null : plural, otherPlurals };
  });
}

/** bedeutung.txt: same noun, the meaning decides the article. */
export function parseBedeutung(text: string): ArtikelPattern[] {
  return parse(text, line => {
    const [noun = '', level = '', ...rest] = fieldsOf(line.slice(2));
    const meanings = rest.map(r => {
      const m = r.match(/^(\S+) = (.+)$/);
      return { article: article(m?.[1], line), text: m![2]! };
    });
    if (meanings.length < 2) throw new Error(`Mindestens zwei Bedeutungen: ${line}`);
    return { ...blank('bedeutung', noun, level), id: `b-${slug(noun)}`, meanings };
  });
}

export interface ArtikelTexts { regeln: string; woerter: string; bedeutung: string }
export const parseArtikel = (t: ArtikelTexts): ArtikelPattern[] => [...parseRegeln(t.regeln), ...parseWoerter(t.woerter), ...parseBedeutung(t.bedeutung)];

// ── steps ────────────────────────────────────────────────────────────────────

type Step = TrainerStep & { kind: StepKind };
const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);

export const formOf = (s: ArtikelSentence) => declineDeterminer(s.det, GENUS_OF[s.article], s.kasus);
const solvedPhrase = (s: ArtikelSentence) => `${s.prep ? contract(s.prep, formOf(s)) : formOf(s)} ${s.nounForm}`;

const NO_RULE = 'keine Regel, nur auswendig lernen';

/** Right rule and wrong ones. Rules are written with their article, so a wrong option is a wrong rule. */
export function reasons(p: ArtikelPattern, s: ArtikelSentence): { answer: string; wrong: string[] } {
  if (s.last) {
    const first = s.noun.slice(0, -s.last.length);
    return { answer: `Der letzte Teil entscheidet: ${s.last}`, wrong: [`Der erste Teil entscheidet: ${first}-`, 'Der längere Teil entscheidet', cap(NO_RULE)] };
  }
  if (p.reason) return { answer: p.reason, wrong: [...p.wrongReasons, cap(NO_RULE)] };
  const rule = (a: Article) => `${p.title} → ${p.reliability} ${a}`;
  if (p.kind === 'ausnahme') {
    const other = ARTICLES.find(a => a !== p.ruleArticle && a !== p.article)!;
    return { answer: rule(p.ruleArticle!), wrong: [rule(other), `keine Ausnahme: ${rule(s.article)}`] };
  }
  return { answer: `${p.title} → ${s.article}`, wrong: [...p.wrongReasons.map(w => `${w} → ${s.article}`), NO_RULE] };
}

function meaningWhy(p: ArtikelPattern, s: ArtikelSentence): string {
  const here = p.meanings.find(m => m.article === s.article)!;
  const others = p.meanings.filter(m => m !== here).map(m => `**${m.article} ${p.title}** = ${m.text}`);
  return `Hier: **${s.article} ${p.title}** = ${here.text}. Aber: ${others.join('; ')}.`;
}

function genusStep(p: ArtikelPattern, s: ArtikelSentence, withRule: boolean): Step {
  const name = cap(GENUS_NAME[GENUS_OF[s.article]]);
  const head = `${name}: **${s.article} ${s.noun}**.`;
  let why: string;
  if (p.kind === 'bedeutung') why = meaningWhy(p, s);
  else if (p.kind === 'wort') why = `${head} ${p.why ?? 'Hier hilft keine sichere Regel. Lern Artikel und Nomen immer zusammen.'}`;
  else if (withRule) why = `${head} ${p.why}`;
  else why = `${head} Welche Regel dahintersteckt, ist die nächste Frage.`;
  return { kind: 'genus', question: 'der, die oder das?', hint: `Singular: ${s.noun}`, options: [...ARTICLES], answer: s.article, why };
}

function grundStep(p: ArtikelPattern, s: ArtikelSentence, rng: () => number): Step {
  const { answer, wrong } = reasons(p, s);
  return {
    kind: 'grund',
    question: p.ruleArticle ? 'Von welcher Regel ist das eine Ausnahme?' : 'Welche Regel hilft hier?',
    hint: `${s.article} ${s.noun}`,
    options: withDistractors(answer, wrong, 4, rng),
    answer,
    why: p.why!,
  };
}

/** Last vowel → umlaut ("Baum" → "Bäum"); unchanged where German has none (aa, eu, oo). */
function umlaut(noun: string): string {
  const m = noun.match(/^(.*?)(au|[aou])([^aeiouäöü]*(?:e[lnr])?)$/i);
  if (!m || /[aeo]$/i.test(m[1]!)) return noun;
  const map: Record<string, string> = { a: 'ä', o: 'ö', u: 'ü', au: 'äu', A: 'Ä', O: 'Ö', U: 'Ü', Au: 'Äu' };
  return m[1]! + map[m[2]!]! + m[3]!;
}

/** Plausible wrong plurals: the other German plural types applied to this noun. */
export function wrongPlurals(noun: string, plural: string, others: readonly string[]): string[] {
  const u = umlaut(noun);
  const s = /[sßzx]$/.test(noun) ? [] : [`${noun}s`];
  let all: string[];
  if (/[aeiouäöüy]$/.test(noun) && !/([ae]i|au|eu)$/i.test(noun)) all = [...s, `${noun}n`, noun, noun.replace(/[ao]$/, 'en')];
  else if (/(?<![ei])e[lnr]$/.test(noun)) all = [noun, u, ...s, ...(noun.endsWith('n') ? [`${noun}e`] : [`${noun}n`])];
  else all = [`${noun}e`, `${u}e`, `${noun}en`, `${u}er`, ...s, noun];
  return [...new Set(all)].filter(x => x !== plural && !others.includes(x));
}

function pluralStep(p: ArtikelPattern, s: ArtikelSentence, rng: () => number): Step {
  const plural = p.plural!;
  return {
    kind: 'plural', question: 'Wie ist der Plural?', hint: `${s.article} ${s.noun}, die …`,
    options: withDistractors(plural, shuffle(wrongPlurals(s.noun, plural, p.otherPlurals), rng), 4, rng),
    answer: plural,
    why: plural === s.noun ? `Singular und Plural sind gleich: ${s.article} ${s.noun}, **die ${plural}**.` : `${s.article} ${s.noun}, **die ${plural}**.`,
  };
}

function formWhy(s: ArtikelSentence): string {
  const form = formOf(s);
  let text = `${cap(GENUS_NAME[GENUS_OF[s.article]])} + ${KASUS_NAME[s.kasus]}: `;
  text += form === s.det ? `**${form}** bleibt gleich` : `${s.det} → **${form}**`;
  if (s.nounForm !== s.noun) text += `; Nomen: ${s.noun} → **${s.nounForm}**`;
  if (s.prep) text += `. Kurzform: ${s.prep} ${form} → **${contract(s.prep, form)}**`;
  return `${text}.`;
}

function formStep(s: ArtikelSentence, rng: () => number): Step {
  const answer = formOf(s);
  const all = (['m', 'f', 'n'] as const).flatMap(g => (['nom', 'akk', 'dat'] as const).map(k => declineDeterminer(s.det, g, k)));
  return {
    kind: 'form', question: 'Welche Form?', hint: `${s.det} ${s.noun} → ${KASUS_NAME[s.kasus]}`,
    options: shuffle([...new Set(all)], rng), answer, why: formWhy(s),
    accept: given => checkTyped(s, given),
  };
}

/** Typed form, with or without preposition and noun: "dem", "im", "im Garten". */
export function checkTyped(s: ArtikelSentence, given: string): boolean {
  const form = formOf(s);
  const starts = s.prep ? [form, `${s.prep} ${form}`, contract(s.prep, form)] : [form];
  return starts.flatMap(f => [f, `${f} ${s.nounForm}`]).some(a => normalize(a) === normalize(given));
}

function summary(p: ArtikelPattern, s: ArtikelSentence): string {
  if (p.kind === 'bedeutung') return p.meanings.map(m => `${m.article} ${p.title} = ${m.text}`).join('; ');
  if (p.kind === 'wort') return `${s.article} ${s.noun}${p.plural ? `, die ${p.plural}` : ''}`;
  if (p.kind === 'ausnahme' && p.ruleArticle) return `${s.article} ${s.noun} (Ausnahme von ${p.title} → ${p.ruleArticle})`;
  if (s.last) return `${s.article} ${s.noun} (${s.article} ${s.last})`;
  return `${s.article} ${s.noun} (${p.title}${p.article ? ` → ${p.article}` : ''})`;
}

/** The card for a pattern's next sentence. `articleOnly` = quick practice of der/die/das. */
export function buildCard(p: ArtikelPattern, seen: number, opts: { articleOnly?: boolean; rng?: () => number } = {}): TrainerCard {
  const rng = opts.rng ?? Math.random;
  const s = rotate(p.sentences, seen);
  const steps: Step[] = [genusStep(p, s, !!opts.articleOnly)];
  if (!opts.articleOnly) {
    if (p.kind === 'regel' || p.kind === 'ausnahme') steps.push(grundStep(p, s, rng));
    if (p.plural) steps.push(pluralStep(p, s, rng));
    steps.push(formStep(s, rng));
  }
  // A sentence may start with a contracting preposition: "Im Drucker ist kein Papier."
  const lead = s.before && `${s.before} `;
  const start = lead ? (x: string) => x : cap;
  const prompt = `${lead}${s.prep ? `**${start(s.prep)}** ` : ''}_____ **${s.nounForm}**${s.after}`;
  return {
    patternId: p.id,
    level: p.level,
    label: s.noun,
    ...(p.en ? { labelEn: p.en } : {}),
    prompts: steps.map(() => prompt),
    solved: `${lead}**${start(solvedPhrase(s))}**${s.after}`,
    en: s.en,
    enAlways: p.kind === 'bedeutung',
    ...(p.kind === 'regel' && p.except ? { note: `Aber: ${p.except}.` } : {}),
    summary: summary(p, s),
    steps,
  };
}

export const isKind = (kind: ArtikelKind) => (p: ArtikelPattern) => p.kind === kind;

/** Nouns that illustrate a rule, for the Spickzettel. */
export const examples = (p: ArtikelPattern, n = 3) => p.sentences.slice(0, n).map(s => `${s.article} ${s.noun}`);
