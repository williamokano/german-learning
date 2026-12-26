// Sprachbausteine simulation (telc Deutsch B1): texts with 10 gaps.
// Teil 1 = three options per gap, Teil 2 = one bank of 15 words for all gaps.
// Content and format: TRAINER/sprachbausteine/. UI: components/trainer/sprachbausteine/.

import { shuffle } from '@core/content/flashcards';
import type { StorageService } from '@core/services/storage';

export const SKILLS = {
  praeposition: 'Präpositionen',
  konnektor: 'Konnektoren',
  artikel: 'Artikel & Endungen',
  pronomen: 'Pronomen',
  verbform: 'Verbformen',
  adverb: 'Adverbien',
  wortschatz: 'Wortschatz',
} as const;
export type Skill = keyof typeof SKILLS;

export const REGISTERS = { privat: 'privat', halbformell: 'halbformell', formell: 'formell' } as const;
export type Register = keyof typeof REGISTERS;

export type Teil = 1 | 2;
export const GAPS = 10;
export const BANK_SIZE = 15;
/** Our recommendation; telc gives 90 minutes for reading and Sprachbausteine together. */
export const EXAM_MINUTES = 20;
export const PASS_PERCENT = 60;

export interface Gap {
  skill: Skill;
  answer: string;
  /** Teil 1: the two wrong options. Empty in Teil 2. */
  wrong: string[];
  why: string;
}

export interface SbText {
  /** Storage key — never change it once shipped. */
  id: string;
  teil: Teil;
  level: 'A2' | 'B1';
  register: Register;
  title: string;
  /** Paragraphs separated by blank lines, gaps as {1} … {10}. */
  body: string;
  gaps: Gap[];
  /** Teil 2: the five words that are left over. Empty in Teil 1. */
  extra: string[];
}

const list = (s: string) => s.split(',').map(x => x.trim()).filter(Boolean);

export function parseTexts(src: string, teil: Teil): SbText[] {
  return src.split(/^== /m).slice(1).map(block => {
    const [head = '', ...lines] = block.trimEnd().split('\n');
    const [id = '', level, register = '', title = ''] = head.split('|').map(x => x.trim());
    const fail = (msg: string): never => { throw new Error(`Sprachbausteine "${id}": ${msg}`); };
    if (!/^[a-z0-9-]+$/.test(id)) fail('bad id');
    if (level !== 'A2' && level !== 'B1') return fail(`bad level "${level}"`);
    if (!Object.hasOwn(REGISTERS, register)) fail(`bad register "${register}"`);
    if (!title) fail('title missing');

    const gaps: Gap[] = [];
    let extra: string[] = [];
    const body: string[] = [];
    for (const line of lines) {
      const gap = /^(\d+) (\w+) \| (.+)$/.exec(line);
      if (gap) {
        const cells = gap[3]!.split('|').map(x => x.trim());
        if (Number(gap[1]) !== gaps.length + 1) fail(`gap ${gap[1]} out of order`);
        if (!Object.hasOwn(SKILLS, gap[2]!)) fail(`unknown skill "${gap[2]}"`);
        if (cells.length !== (teil === 1 ? 3 : 2)) fail(`gap ${gap[1]}: wrong number of columns`);
        gaps.push({ skill: gap[2] as Skill, answer: cells[0]!, wrong: teil === 1 ? list(cells[1]!) : [], why: cells.at(-1)! });
      } else if (line.startsWith('+ ')) extra = list(line.slice(2));
      else body.push(line);
    }
    return { id, teil, level, register: register as Register, title, body: body.join('\n').trim(), gaps, extra };
  });
}

/** Mechanical mistakes in a text; whether a second word fits only a reader can tell. */
export function textProblems(t: SbText): string[] {
  const out: string[] = [];
  const marks = [...t.body.matchAll(/\{(\d+)\}/g)].map(m => Number(m[1]));
  if (t.gaps.length !== GAPS) out.push(`${t.gaps.length} gaps`);
  if (marks.join() !== t.gaps.map((_, i) => i + 1).join()) out.push(`gap marks are ${marks.join()}`);
  if (t.teil === 1) {
    if (t.extra.length) out.push('Teil 1 has no bank');
    t.gaps.forEach((g, i) => {
      const options = [g.answer, ...g.wrong];
      if (options.length !== 3 || new Set(options.map(o => o.toLowerCase())).size !== 3) out.push(`gap ${i + 1}: needs 3 distinct options`);
      const upper = options.filter(o => /^\p{Lu}/u.test(o)).length;
      if (startsSentence(t.body, i) && upper !== 3) out.push(`gap ${i + 1}: options at the start of a sentence need capitals`);
    });
  } else {
    const bank = [...t.gaps.map(g => g.answer), ...t.extra];
    if (bank.length !== BANK_SIZE) out.push(`bank has ${bank.length} words`);
    if (new Set(bank.map(w => w.toLowerCase())).size !== bank.length) out.push('duplicate word in the bank');
  }
  for (const g of t.gaps) {
    if (!/[.!?]$/.test(g.why)) out.push(`explanation without full stop: ${g.why}`);
    if ((g.why.match(/\*\*/g) ?? []).length % 2 || !g.why.includes('**')) out.push(`odd bold: ${g.why}`);
  }
  if (/ {2,}| [.,!?;:]/.test(solvedText(t))) out.push('odd spacing');
  return out.map(p => `${t.id}: ${p}`);
}

/** True when gap `i` opens a sentence, so its word needs a capital letter. */
export function startsSentence(body: string, i: number): boolean {
  const before = body.slice(0, body.indexOf(`{${i + 1}}`)).trimEnd();
  return before === '' || /[.!?]$/.test(before);
}

/** The word as it must be written in gap `i`. */
export function inGap(t: SbText, i: number, word: string): string {
  return startsSentence(t.body, i) ? word.charAt(0).toUpperCase() + word.slice(1) : word;
}

/** `after` = punctuation that must not wrap away from the gap. */
export type Segment = { text: string } | { gap: number; after: string };

/** Paragraphs → pieces of text and gap indices (0-based). */
export function segments(body: string): Segment[][] {
  return body.split(/\n\n+/).map(p =>
    p.split(/(\{\d+\}[.,!?;:]*)/).filter(Boolean).map(s => {
      const m = /^\{(\d+)\}(.*)$/.exec(s);
      return m ? { gap: Number(m[1]) - 1, after: m[2]! } : { text: s };
    }),
  );
}

export function solvedText(t: SbText): string {
  return t.body.replace(/\{(\d+)\}/g, (_, n: string) => inGap(t, Number(n) - 1, t.gaps[Number(n) - 1]?.answer ?? ''));
}

/** Small seeded generator: same seed, same order, so a reload shows the same options. */
export function seeded(seed: string): () => number {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let x = Math.imul(h ^ (h >>> 15), 1 | h);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

/** Options for gap `i` in display order; `attempt` changes the order from one attempt to the next. */
export function choices(t: SbText, i: number, attempt: number): string[] {
  if (t.teil === 1) {
    const g = t.gaps[i]!;
    return shuffle([g.answer, ...g.wrong], seeded(`${t.id}:${attempt}:${i}`));
  }
  // The exam prints the bank alphabetically: nothing to memorise, easy to scan.
  return [...t.gaps.map(g => g.answer), ...t.extra].sort((a, b) => a.localeCompare(b, 'de'));
}

/** Answers with `word` in gap `i`: chosen again = cleared; in Teil 2 a word moves, it is never used twice. */
export function place(t: SbText, answers: readonly (string | null)[], i: number, word: string): (string | null)[] {
  const next = answers.map(a => (t.teil === 2 && a === word ? null : a));
  next[i] = answers[i] === word ? null : word;
  return next;
}

/** Next empty gap after `i`, wrapping around; null when all are filled. */
export function nextEmpty(answers: readonly (string | null)[], i: number): number | null {
  for (let k = 1; k <= answers.length; k++) {
    const j = (i + k) % answers.length;
    if (answers[j] === null) return j;
  }
  return null;
}

export const isRight = (t: SbText, answers: readonly (string | null)[], i: number) => answers[i] === t.gaps[i]!.answer;
export const countRight = (t: SbText, answers: readonly (string | null)[]) => t.gaps.filter((_, i) => isRight(t, answers, i)).length;
export const percent = (right: number, total: number) => (total ? Math.round((right / total) * 100) : 0);

// ── Progress ──────────────────────────────────────────────────────────────────

export interface TextLog {
  attempts: number;
  /** Most gaps right in one attempt. */
  best: number;
  /** ms timestamp of the last attempt. */
  last: number;
}

/** Text to do next: never done first (in file order), then the one done longest ago. */
export function pickNext(texts: readonly SbText[], log: Record<string, TextLog>): SbText | undefined {
  return texts.reduce<SbText | undefined>((a, b) => (a && (log[a.id]?.last ?? 0) <= (log[b.id]?.last ?? 0) ? a : b), undefined);
}

export interface Part {
  id: string;
  /** Number of earlier attempts; seeds the order of the options. */
  attempt: number;
  answers: (string | null)[];
}

/** A started but not yet graded run, saved so that leaving the page loses nothing. */
export interface Draft {
  mode: 'uebung' | 'pruefung';
  parts: Part[];
  /** Time worked so far; the clock stands still while the page is closed. */
  elapsedSec: number;
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;

/** Texts done and the unfinished run, under gl:v1:trainer:sprachbausteine:* (part of the backup). */
export class SprachbausteineStore {
  constructor(private storage: StorageService) {}

  private key = (name: 'texts' | 'draft') => `gl:v1:trainer:sprachbausteine:${name}`;

  log(): Record<string, TextLog> {
    const raw = this.storage.get<unknown>(this.key('texts'));
    if (!isObj(raw)) return {};
    return Object.fromEntries(
      Object.entries(raw).filter(([, v]) => isObj(v) && isCount(v.attempts) && isCount(v.best) && isCount(v.last)),
    ) as Record<string, TextLog>;
  }

  record(id: string, right: number, now = Date.now()): void {
    const log = this.log();
    const old = log[id];
    this.storage.set(this.key('texts'), {
      ...log,
      [id]: { attempts: (old?.attempts ?? 0) + 1, best: Math.max(old?.best ?? 0, right), last: now },
    });
  }

  /** The unfinished run, or null if there is none or it no longer matches the texts. */
  draft(texts: readonly SbText[]): Draft | null {
    const raw = this.storage.get<unknown>(this.key('draft'));
    if (!isObj(raw) || (raw.mode !== 'uebung' && raw.mode !== 'pruefung') || !isCount(raw.elapsedSec) || !Array.isArray(raw.parts)) return null;
    const ok = raw.parts.length === (raw.mode === 'pruefung' ? 2 : 1) && raw.parts.every(p => {
      const t = isObj(p) ? texts.find(x => x.id === p.id) : undefined;
      if (!t || !isCount(p.attempt) || !Array.isArray(p.answers) || p.answers.length !== t.gaps.length) return false;
      return p.answers.every((a: unknown, i: number) => a === null || (typeof a === 'string' && choices(t, i, 0).includes(a)));
    });
    return ok ? (raw as unknown as Draft) : null;
  }

  saveDraft(d: Draft): void {
    this.storage.set(this.key('draft'), d);
  }

  clearDraft(): void {
    this.storage.remove(this.key('draft'));
  }
}
