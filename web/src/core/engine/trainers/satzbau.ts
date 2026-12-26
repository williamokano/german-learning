// Satzbau trainer — word order. TRAINER/satzbau/muster.txt gives every tile its role
// (subject, time, verb …); from the roles alone this file derives which orders are
// acceptable, which rule a wrong order breaks, the small questions and the explanations.

import { z } from 'zod';
import { shuffle } from '@core/content/flashcards';
import { slug } from '@core/content/praepositionen';
import {
  TRAINER_LEVELS, buildText, rotate,
  type TrainerBuild, type TrainerCard, type TrainerMode, type TrainerStep,
} from '@core/engine/trainer';

// ── content ──────────────────────────────────────────────────────────────────

export const ROLES = {
  w: 'Fragewort',
  v: 'konjugiertes Verb',
  pp: 'Partizip', pi: 'Infinitiv', pz: 'Infinitiv mit zu', pv: 'Vorsilbe',
  sp: 'Subjekt (Pronomen)', s: 'Subjekt',
  ap: 'Akkusativpronomen', dp: 'Dativpronomen', r: 'Reflexivpronomen',
  d: 'Dativ', a: 'Akkusativ (bekannt)', ai: 'Akkusativ (neu)',
  t: 'Zeit', c: 'Grund', m: 'Art und Weise', l: 'Ort',
  g: 'Richtung', o: 'Ergänzung mit Präposition', x: 'Ergänzung zum Verb',
  n: 'nicht',
} as const;
export type Role = keyof typeof ROLES;

/** v2 = main clause / W-Frage, v1 = Ja/Nein-Frage and imperative, neben = verb-final, ersatz = "… hat reparieren lassen", inf = zu + infinitive. */
export const TYPES = ['v2', 'v1', 'neben', 'ersatz', 'inf'] as const;
export type SatzType = (typeof TYPES)[number];
export const TRACKS = ['v2', 'klammer', 'neben', 'mittel', 'nicht'] as const;
export type Track = (typeof TRACKS)[number];

export const STEP_NAME = {
  pos: 'Platz des Verbs',
  klammer: 'Satzklammer',
  verben: 'Verben am Ende',
  form: 'zu + Infinitiv',
  folge: 'Reihenfolge',
  angabe: 'Te-Ka-Mo-Lo',
  nicht: 'Platz von „nicht“',
  bau: 'Satz bauen',
} as const;
export type StepKind = keyof typeof STEP_NAME;

const Tile = z.object({
  role: z.enum(Object.keys(ROLES) as [Role, ...Role[]]),
  text: z.string().min(1),
  /** Separable prefix and stem of a verb that is written as one word here: ["an", "rufen"]. */
  split: z.tuple([z.string(), z.string()]).optional(),
});
export type Tile = z.infer<typeof Tile>;

export const SatzSentence = z.object({
  /** Fixed text before the trained clause. */
  context: z.string(),
  /** First element of the clause, already in place: the Vorfeld ("Am Samstag") or the conjunction. */
  given: z.string(),
  /** The clause in its model order. */
  tiles: z.array(Tile).min(3).max(7),
  end: z.string().min(1),
  en: z.string().min(1),
});
export type SatzSentence = z.infer<typeof SatzSentence>;

export const SatzPattern = z.object({
  id: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  title: z.string().min(1),
  track: z.enum(TRACKS),
  level: z.enum(TRAINER_LEVELS),
  type: z.enum(TYPES),
  /** Only the neutral order of adverbials counts (Te-Ka-Mo-Lo). */
  neutral: z.boolean(),
  /** Questions before the sentence is built; "folge:d-ai" compares the first tiles with these roles. */
  steps: z.array(z.string()).min(1),
  rule: z.string().min(1),
  note: z.string().nullable(),
  sentences: z.array(SatzSentence).min(3),
});
export type SatzPattern = z.infer<typeof SatzPattern>;

function parseTile(raw: string, line: string): Tile {
  const m = raw.trim().match(/^([a-z]{1,2}) (.+)$/);
  if (!m || !(m[1]! in ROLES)) throw new Error(`Unbekannte Rolle in „${raw.trim()}“: ${line}`);
  const role = m[1] as Role;
  const [first, second] = m[2]!.split('+') as [string, string?];
  if (role === 'pz') return second ? { role, text: `${first}zu${second}`, split: [first, second] } : { role, text: `zu ${first}` };
  return second ? { role, text: first + second, split: [first, second] } : { role, text: first };
}

function parseSentence(line: string): SatzSentence {
  const m = line.match(/^(.*?)\s*\(([^)]*)\)\s+(.+?)([.?!])\s+=\s+(.+)$/);
  if (!m) throw new Error(`Satz braucht „(Anfang) Teile. = English“: ${line}`);
  return { context: m[1]!, given: m[2]!, tiles: m[3]!.split('|').map(t => parseTile(t, line)), end: m[4]!, en: m[5]! };
}

/** muster.txt → patterns. Throws on anything malformed, so a typo fails the build. */
export function parseMuster(text: string): SatzPattern[] {
  const out: SatzPattern[] = [];
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('//')) continue;
    const current = out.at(-1);
    if (line.startsWith('# ')) {
      const f = line.slice(2).split('|').map(s => s.trim());
      if (f.length !== 7) throw new Error(`Kopfzeile braucht 7 Felder: ${line}`);
      const [title, id, track, level, type, steps, rule] = f as [string, string, string, string, string, string, string];
      const neutral = type === 'v2n';
      out.push({
        id: slug(id), title, rule, neutral,
        track: track as Track,
        level: level as SatzPattern['level'],
        type: (neutral ? 'v2' : type) as SatzType,
        steps: steps.split(/\s+/),
        note: null,
        sentences: [],
      });
    } else if (!current) {
      throw new Error(`Zeile vor der ersten Kopfzeile: ${line}`);
    } else if (line.startsWith('! ')) {
      current.note = line.slice(2);
    } else {
      const s = parseSentence(line);
      if ((current.type === 'neben' || current.type === 'ersatz') && !s.given) throw new Error(`Nebensatz ohne Konjunktion: ${line}`);
      if (current.type !== 'inf' && s.tiles.filter(t => t.role === 'v').length !== 1) throw new Error(`Genau ein konjugiertes Verb (v) nötig: ${line}`);
      current.sentences.push(s);
    }
  }
  return out;
}

// ── the rules ────────────────────────────────────────────────────────────────

const oneOf = (r: Role, ...roles: Role[]) => roles.includes(r);
const isRight = (t: Tile) => oneOf(t.role, 'pp', 'pi', 'pz', 'pv');
const isObjectPronoun = (t: Tile) => oneOf(t.role, 'ap', 'dp', 'r');
const isSubject = (t: Tile) => oneOf(t.role, 'sp', 's');
const b = (t: Tile | string) => `**${typeof t === 'string' ? t : t.text}**`;

const TEKAMOLO: Partial<Record<Role, number>> = { t: 0, c: 0, m: 1, l: 2, g: 2, o: 2 };

/**
 * Why `y` must not come after `x` in the Mittelfeld, or null if that is fine. Orders that
 * German merely prefers are allowed unless `neutral` asks for the unmarked one.
 */
export function clash(x: Tile, y: Tile, neutral = false): string | null {
  // Pronouns first: subject, then accusative/reflexive, then dative.
  if (y.role === 'sp') return `Das Subjektpronomen ${b(y)} steht ganz vorn im Mittelfeld, also vor ${b(x)}.`;
  if (isObjectPronoun(y) && !isObjectPronoun(x) && !isSubject(x)) {
    return `${y.role === 'r' ? 'Das Reflexivpronomen' : 'Das Pronomen'} ${b(y)} steht weit vorn, also vor ${b(x)}.`;
  }
  if (y.role === 'ap' && oneOf(x.role, 'dp', 'r')) return `Bei zwei Pronomen kommt der **Akkusativ vor dem Dativ**: ${b(`${y.text} ${x.text}`)}.`;
  if (neutral && y.role === 's' && !isObjectPronoun(x)) return `Neutral steht das Subjekt ${b(y)} vor ${b(x)}.`;
  // A noun subject may follow time, reason and place ("Morgen kommt um acht mein Bruder"), nothing else.
  if (y.role === 's' && !isObjectPronoun(x) && !oneOf(x.role, 't', 'c', 'l')) return `Das Subjekt ${b(y)} steht vor ${b(x)}.`;

  // What belongs closest to the verb comes last.
  if (x.role === 'x') return `${b(x)} gehört eng zum Verb und steht im Mittelfeld ganz hinten, also nach ${b(y)}.`;
  if (x.role === 'g') return `Die Richtung ${b(x)} (wohin?) steht im Mittelfeld ganz hinten, also nach ${b(y)}.`;

  if (x.role === 'n' && !oneOf(y.role, 'x', 'g', 'o', 'm')) return `**nicht** steht hier zu früh: Es kommt nach ${b(y)}, wenn der ganze Satz verneint ist.`;
  if (y.role === 'n' && oneOf(x.role, 'o', 'm')) return `**nicht** steht vor ${b(x)}, nicht dahinter.`;

  if (x.role === 'ai' && y.role === 'd') return `Bei zwei Nomen kommt der **Dativ vor dem Akkusativ**: erst ${b(y)}, dann ${b(x)}.`;
  if (neutral && x.role === 'ai' && oneOf(y.role, 't', 'c')) return `${b(x)} ist neu im Gespräch und steht deshalb nach ${b(y)}.`;

  if (neutral && (TEKAMOLO[x.role] ?? 0) > (TEKAMOLO[y.role] ?? 9)) {
    return `Neutral ist **Zeit – Grund – Art und Weise – Ort**: ${b(y)} (${ROLES[y.role]}) kommt vor ${b(x)} (${ROLES[x.role]}).`;
  }
  return null;
}

/** First pair in the wrong order. */
function mittelfeldProblem(mid: readonly Tile[], neutral: boolean): string | null {
  for (let i = 0; i < mid.length; i++) {
    for (let j = i + 1; j < mid.length; j++) {
      const x = mid[i]!;
      const y = mid[j]!;
      if (y.role === 'n' && oneOf(x.role, 'x', 'g')) return `**nicht** steht vor ${b(x)}, nicht dahinter.`;
      const why = clash(x, y, neutral);
      if (why) return why;
    }
  }
  return null;
}

const RIGHT_NAME: Partial<Record<Role, string>> = { pp: 'Das Partizip', pi: 'Der Infinitiv', pz: 'Der Infinitiv', pv: 'Die Vorsilbe' };

const capitalize = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const isQuestion = (s: SatzSentence) => s.end === '?';
/** "Ich möchte kommen, aber" → "aber". */
const lastWord = (text: string) => text.split(' ').at(-1) ?? '';

type Clause = Pick<SatzPattern, 'type' | 'neutral'>;

/** Which rule the given order of the sentence's tiles breaks; null = acceptable German. */
export function orderProblem(p: Clause, s: SatzSentence, seq: readonly Tile[]): string | null {
  const vAt = seq.findIndex(t => t.role === 'v');
  const verb = seq[vAt];
  const model = s.tiles.filter(isRight);
  let rest = [...seq];

  if (p.type === 'v2') {
    const pos = vAt + (s.given ? 2 : 1);
    if (pos === 1) return `Das Verb steht nicht auf Position 2: Vor ${b(verb!)} fehlt noch ein Satzteil.`;
    if (pos > 2) {
      const front = [...(s.given ? [s.given.replace(/,$/, '')] : []), ...seq.slice(0, vAt).map(t => t.text)];
      return `Das Verb steht nicht auf Position 2: Vor ${b(verb!)} stehen schon ${front.length} Satzteile (${front.map(f => b(f)).join(' + ')}).`;
    }
    if (!s.given) {
      const first = seq[0]!;
      const w = seq.find(t => t.role === 'w');
      if (w && first !== w) return `Das Fragewort ${b(w)} steht auf Position 1.`;
      if (oneOf(first.role, 'n', 'r') || isRight(first) || (first.role === 'ap' && first.text === 'es')) return `${b(first)} kann hier nicht auf Position 1 stehen.`;
    }
    rest = seq.slice(vAt + 1);
  } else if (p.type === 'v1') {
    if (vAt !== 0) return `Das Verb steht nicht auf Position 1: ${isQuestion(s) ? 'Die Ja/Nein-Frage' : 'Der Imperativ'} beginnt mit ${b(verb!)}.`;
    rest = seq.slice(1);
  } else if (p.type === 'neben') {
    if (vAt !== seq.length - 1) {
      const after = seq.slice(vAt + 1);
      return after.every(isRight)
        ? `Das konjugierte Verb ${b(verb!)} steht im Nebensatz ganz am Ende, hinter ${b(after.map(t => t.text).join(' '))}.`
        : `Das Verb ${b(verb!)} steht nicht am Ende: Nach ${b(s.given)} beginnt ein Nebensatz.`;
    }
    rest = seq.slice(0, -1);
  } else if (p.type === 'ersatz') {
    const after = seq.slice(vAt + 1);
    if (after.length < model.length) return `Bei zwei Infinitiven steht ${b(verb!)} nicht am Ende, sondern **vor** den beiden Infinitiven.`;
    if (after.length > model.length || !after.every(isRight)) return `${b(verb!)} steht direkt vor den beiden Infinitiven am Ende.`;
    rest = seq.filter(t => t !== verb);
  }

  // Right bracket: closes the clause, in a fixed order of its own.
  const tail = rest.slice(rest.length - model.length);
  if (model.length > 0) {
    if (!tail.every(isRight)) {
      const early = rest.find((t, i) => isRight(t) && rest.slice(i + 1).some(u => !isRight(u)))!;
      return `${RIGHT_NAME[early.role]} ${b(early)} gehört ans Ende${p.type === 'neben' ? `, direkt vor ${b(verb!)}` : ''}.`;
    }
    if (tail.some((t, i) => t !== model[i])) return `Die Verben am Ende stehen in der falschen Reihenfolge: Richtig ist ${b(model.map(t => t.text).join(' '))}.`;
    rest = rest.slice(0, rest.length - model.length);
  }
  return mittelfeldProblem(rest, p.neutral);
}

export function permutations<T>(items: readonly T[]): T[][] {
  if (items.length < 2) return [[...items]];
  return items.flatMap((x, i) => permutations([...items.slice(0, i), ...items.slice(i + 1)]).map(rest => [x, ...rest]));
}

/** Every order of the tiles that is accepted. */
export function acceptedOrders(p: Clause, s: SatzSentence): Tile[][] {
  return permutations(s.tiles).filter(seq => orderProblem(p, s, seq) === null);
}

// ── field model (explanations and Spickzettel) ───────────────────────────────

export interface Fields { vorfeld: string; verb: string; mittel: string; ende: string }

/** The model answer in the field model; in a Nebensatz `verb` holds the conjunction. */
export function fieldsOf(p: Clause, s: SatzSentence): Fields {
  const text = (ts: readonly Tile[]) => ts.map(t => t.text).join(' ');
  if (p.type === 'v2' || p.type === 'v1') {
    const at = s.tiles.findIndex(t => t.role === 'v');
    const rest = s.tiles.slice(at + 1);
    const start = s.context || s.given ? (t: string) => t : capitalize;
    const vorfeld = [s.given, text(s.tiles.slice(0, at))].filter(Boolean).join(' ');
    return { vorfeld: start(vorfeld), verb: vorfeld ? s.tiles[at]!.text : start(s.tiles[at]!.text), mittel: text(rest.filter(t => !isRight(t))), ende: text(rest.filter(isRight)) };
  }
  const isEnd = (t: Tile) => isRight(t) || t.role === 'v';
  return { vorfeld: '', verb: s.given, mittel: text(s.tiles.filter(t => !isEnd(t))), ende: text(s.tiles.filter(isEnd)) };
}

// ── steps ────────────────────────────────────────────────────────────────────

type Step = TrainerStep & { kind: StepKind };

function posStep(p: SatzPattern, s: SatzSentence): Step {
  const verb = s.tiles.find(t => t.role === 'v')!;
  const answer = p.type === 'v2' ? 'Position 2' : p.type === 'v1' ? 'Position 1' : 'ganz ans Ende';
  let why: string;
  if (p.type === 'neben') why = `${b(s.given)} leitet einen Nebensatz ein: Das konjugierte Verb steht **am Ende**.`;
  else if (p.type === 'v1') why = `${isQuestion(s) ? 'Eine Ja/Nein-Frage' : 'Der Imperativ'} beginnt mit dem Verb: **Position 1**.`;
  else if (s.tiles[0]!.role === 'w') why = `In der W-Frage steht das Fragewort auf Position 1 und das Verb auf **Position 2**.`;
  else if (s.given.endsWith(',')) why = 'Der ganze Nebensatz ist Position 1. Nach dem Komma kommt sofort das Verb (**Position 2**), dann das Subjekt.';
  else if (s.given) why = `Im Hauptsatz steht das Verb auf **Position 2**, direkt nach ${b(s.given)}.${isSubject(s.tiles[1]!) ? ' Das Subjekt kommt danach.' : ''}`;
  else if (s.context) why = `${b(lastWord(s.context))} zählt nicht als Position (Position 0). Danach kommt ein normaler Hauptsatz: Verb auf **Position 2**.`;
  else why = 'Im Hauptsatz steht das Verb auf **Position 2**. Auf Position 1 steht genau ein Satzteil.';
  return { kind: 'pos', question: `Wohin gehört das Verb „${verb.text}“?`, options: ['Position 1', 'Position 2', 'ganz ans Ende'], answer, why };
}

/** For one second verb part only: naming two would give away their order. */
function klammerStep(s: SatzSentence): Step {
  const verb = s.tiles.find(t => t.role === 'v')!;
  const right = s.tiles.find(isRight)!;
  return {
    kind: 'klammer', question: `Und wohin gehört „${right.text}“?`,
    options: [`direkt vor ‚${verb.text}‘`, `direkt nach ‚${verb.text}‘`, 'ganz ans Ende'], answer: 'ganz ans Ende',
    why: `Satzklammer: ${b(verb)} … ${b(right)}. ${RIGHT_NAME[right.role]} steht **am Ende**, alles andere dazwischen.`,
  };
}

function verbenStep(p: SatzPattern, s: SatzSentence, rng: () => number): Step {
  const verb = s.tiles.find(t => t.role === 'v');
  const end = s.tiles.filter(t => isRight(t) || (t.role === 'v' && p.type !== 'v2'));
  const answer = end.map(t => t.text).join(' ');
  const step = (wrong: string[], why: string): Step => ({ kind: 'verben', question: 'Wie endet der Satz?', options: shuffle([answer, ...shuffle(wrong, rng).slice(0, 3)], rng), answer, why });
  if (verb?.split && p.type === 'neben') {
    const [prefix, stem] = verb.split;
    return step([`${stem} ${prefix}`, `${prefix} ${stem}`], `Im Nebensatz steht das Verb am Ende. Dort bleibt das trennbare Verb **ein Wort**: ${b(answer)}.`);
  }
  if (p.type === 'inf') {
    const [first, second] = end as [Tile, Tile];
    const inf = second.text.replace(/^zu /, '');
    return step([`zu ${first.text} ${inf}`, `${inf} zu ${first.text}`], `Bei zwei Verben steht **zu** vor dem letzten: ${b(answer)}.`);
  }
  const wrong = permutations(end.map(t => t.text)).map(o => o.join(' ')).filter(o => o !== answer);
  let why: string;
  if (p.type === 'ersatz') why = `Zwei Infinitive am Ende: Dann steht ${b(verb!)} ausnahmsweise **davor**.`;
  else if (p.type === 'neben') why = `Im Nebensatz steht das konjugierte Verb ${b(verb!)} **ganz am Ende**, hinter den anderen Verben.`;
  else why = `${b(end.at(-1)!)} gehört zum konjugierten Verb ${b(verb!)} und steht deshalb **ganz am Ende**.`;
  return step(wrong, why);
}

function formStep(s: SatzSentence, rng: () => number): Step {
  const verb = s.tiles.find(t => t.role === 'pz')!;
  const inf = verb.split ? verb.split.join('') : verb.text.slice(3);
  const wrong = verb.split ? [`zu ${inf}`, `${verb.split[0]} zu ${verb.split[1]}`, inf] : [inf, `${inf} zu`];
  return {
    kind: 'form', question: `Wie endet der Satz mit „${inf}“?`, options: shuffle([verb.text, ...wrong], rng), answer: verb.text,
    why: verb.split ? `Trennbares Verb: **zu** steht zwischen Vorsilbe und Verb, alles **ein Wort**: ${b(verb)}.` : `**zu** steht direkt vor dem Infinitiv am Ende: ${b(verb)}.`,
  };
}

function folgeStep(s: SatzSentence, roles: string, rng: () => number): Step {
  const [x, y] = roles.split('-').map(r => s.tiles.find(t => t.role === r)) as [Tile, Tile];
  return {
    kind: 'folge', question: 'Was kommt zuerst?', options: shuffle([x.text, y.text], rng), answer: x.text,
    why: clash(y, x, true)!,
  };
}

const ANGABE: Partial<Record<Role, string>> = { t: 'Zeit (wann?)', c: 'Grund (warum?)', m: 'Art und Weise (wie?)', l: 'Ort (wo? wohin?)', g: 'Ort (wo? wohin?)' };

function angabeStep(s: SatzSentence, rng: () => number): Step {
  const tile = shuffle(s.tiles.filter(t => ANGABE[t.role]), rng)[0]!;
  return {
    kind: 'angabe', question: `Was für eine Angabe ist „${tile.text}“?`, options: [ANGABE.t!, ANGABE.c!, ANGABE.m!, ANGABE.l!], answer: ANGABE[tile.role]!,
    why: `${b(tile)} = ${ANGABE[tile.role]}. Neutrale Reihenfolge: **Te**mporal – **Ka**usal – **Mo**dal – **Lo**kal.`,
  };
}

function nichtStep(p: SatzPattern, s: SatzSentence): Step {
  const at = s.tiles.findIndex(t => t.role === 'n');
  const next = s.tiles[at + 1];
  const before = (t: Tile) => `vor ‚${t.text}‘`;
  const END = 'ganz ans Ende';
  const options = [...s.tiles.filter(t => t.role !== 'n' && !isObjectPronoun(t) && !isSubject(t)).map(before), END];
  let why: string;
  if (!next) why = '**nicht** verneint den ganzen Satz und steht am Ende, nach Zeit und Akkusativ.';
  else if (next.role === 'v') why = `Im Nebensatz steht **nicht** vor dem Verb am Ende: ${b(`nicht ${next.text}`)}.`;
  else if (isRight(next)) why = `**nicht** steht vor dem zweiten Verbteil: ${b(`nicht ${next.text}`)}.`;
  else if (next.role === 'g') why = `**nicht** steht vor der Richtung (wohin?): ${b(`nicht ${next.text}`)}.`;
  else if (next.role === 'o') why = `**nicht** steht vor der Ergänzung mit Präposition: ${b(`nicht ${next.text}`)}.`;
  else why = `**nicht** steht vor dem Adjektiv: ${b(`nicht ${next.text}`)}.`;
  return { kind: 'nicht', question: `Der ganze ${p.type === 'neben' ? 'Nebensatz' : 'Satz'} ist verneint. Wohin gehört „nicht“?`, options, answer: next ? before(next) : END, why };
}

function buildStep(p: SatzPattern, s: SatzSentence, rng: () => number): Step {
  const accepts = (tiles: readonly Tile[]) => orderProblem(p, s, tiles) === null;
  let shown = shuffle(s.tiles, rng);
  // Pressing 1, 2, 3 … must not solve the step.
  for (let i = 0; accepts(shown) && i < 50; i++) shown = shuffle(s.tiles, rng);
  if (accepts(shown)) shown = [...s.tiles].reverse();

  const spec: TrainerBuild = {
    tiles: shown.map(t => t.text),
    after: s.end,
    ...(s.given ? { before: s.given } : {}),
    ...(!s.context && !s.given ? { capital: true } : {}),
    solution: s.tiles.map(t => shown.indexOf(t)),
    check: order => orderProblem(p, s, order.map(i => shown[i]!)),
  };
  const text = (seq: readonly Tile[]) => buildText(spec, seq.map(t => shown.indexOf(t)));
  const answer = text(s.tiles);
  // Only alternatives that sound neutral are worth recommending; marked ones are accepted silently.
  const others = acceptedOrders({ type: p.type, neutral: true }, s).map(text).filter(o => o !== answer).map(o => o + s.end);
  const f = fieldsOf(p, s);
  const isMain = p.type === 'v2' || p.type === 'v1';
  const parts: [string, string][] = isMain
    ? [['Vorfeld', f.vorfeld.replace(/,$/, '')], ['Verb', f.verb], ['Mittelfeld', f.mittel], ['Ende', f.ende]]
    : [['Mittelfeld', f.mittel], ['Ende', f.ende]];
  const why = parts.filter(([, v]) => v).map(([k, v]) => `${k}: ${b(v)}`).join(' · ')
    + (others.length > 0 ? `. Auch richtig: ${others.slice(0, 2).map(o => `„${o}“`).join(', ')}` : '.');
  return {
    kind: 'bau', question: `Baue ${s.context || s.given.endsWith(',') ? 'den Satz zu Ende' : isQuestion(s) ? 'die Frage' : 'den Satz'}.`,
    ...(p.neutral ? { hint: 'neutral, ohne besondere Betonung' } : s.tiles.some(t => t.role === 'n') ? { hint: `der ganze ${p.type === 'neben' ? 'Nebensatz' : 'Satz'} ist verneint` } : {}),
    options: [], answer, why, build: spec,
  };
}

/** Tiles listed with the first question, without giving away verb forms that are asked. */
function material(p: SatzPattern, s: SatzSentence, rng: () => number): string {
  const text = (t: Tile) => (t.role === 'pz' ? (t.split?.join('') ?? t.text.slice(3)) : t.split ? t.split.join(' + ') : t.text);
  let shown = shuffle(s.tiles, rng);
  for (let i = 0; orderProblem(p, s, shown) === null && i < 50; i++) shown = shuffle(s.tiles, rng);
  return shown.map(text).join(' · ');
}

export function buildSteps(p: SatzPattern, s: SatzSentence, rng: () => number = Math.random): Step[] {
  const small = p.steps.map((spec): Step => {
    const [kind, arg] = spec.split(':') as [string, string?];
    switch (kind) {
      case 'pos': return posStep(p, s);
      case 'klammer': return klammerStep(s);
      case 'verben': return verbenStep(p, s, rng);
      case 'form': return formStep(s, rng);
      case 'folge': return folgeStep(s, arg!, rng);
      case 'angabe': return angabeStep(s, rng);
      case 'nicht': return nichtStep(p, s);
      default: throw new Error(`${p.id}: unbekannter Schritt „${spec}“`);
    }
  });
  const list = material(p, s, rng);
  return [...small.map(st => ({ ...st, hint: list })), buildStep(p, s, rng)];
}

// ── cards for the shared trainer shell ───────────────────────────────────────

/** The whole sentence as text. */
export function sentenceText(s: SatzSentence, mark = ''): string {
  const capital = !s.context && !s.given;
  const clause = s.tiles.map(t => t.text).join(' ');
  return [s.context, s.given, `${mark}${capital ? capitalize(clause) : clause}${mark}${s.end}`].filter(Boolean).join(' ');
}

export function buildCard(p: SatzPattern, seen: number, rng: () => number = Math.random): TrainerCard {
  const s = rotate(p.sentences, seen);
  const steps = buildSteps(p, s, rng);
  const prompt = [s.context, s.given && b(s.given), `____________${s.end}`].filter(Boolean).join(' ');
  return {
    patternId: p.id,
    level: p.level,
    prompts: steps.map(() => prompt),
    solved: sentenceText(s, '**'),
    en: s.en,
    ...(p.note ? { note: p.note } : {}),
    summary: `${p.title}: ${p.rule}`,
    steps,
  };
}

const inTrack = (track: Track) => (p: SatzPattern) => p.track === track;

export const MODES: TrainerMode<SatzPattern>[] = [
  { id: 'v2', title: 'Verb auf Position 2', desc: 'Am Samstag besuchen wir … · Fragen und Imperativ', filter: inTrack('v2') },
  { id: 'klammer', title: 'Satzklammer', desc: 'stehe … auf, muss … arbeiten, habe … gesehen', filter: inTrack('klammer') },
  { id: 'neben', title: 'Nebensätze', desc: 'weil, dass, ob: das Verb am Ende, auch mit zwei Verben und mit zu', filter: inTrack('neben') },
  { id: 'mittel', title: 'Reihenfolge im Mittelfeld', desc: 'es ihm, dem Mann ein Buch, Zeit vor Ort', filter: inTrack('mittel') },
  { id: 'nicht', title: 'Wo steht „nicht“?', desc: 'am Ende, vor dem Adjektiv, vor dem Partizip', filter: inTrack('nicht') },
  { id: 'endlos', title: 'Endlos', desc: 'Alles gemischt, bis du aufhörst', endless: true },
];
