// Einbürgerungstest catalogue — schema and Bundesland list.
// Data: EINBUERGERUNGSTEST/fragen.json (see that folder's README for provenance).

import { z } from 'zod';

/** The 16 Bundesländer, keyed by the code the catalogue uses for state question ids. */
export const STATES = {
  BW: 'Baden-Württemberg',
  BY: 'Bayern',
  BE: 'Berlin',
  BB: 'Brandenburg',
  HB: 'Bremen',
  HH: 'Hamburg',
  HE: 'Hessen',
  MV: 'Mecklenburg-Vorpommern',
  NI: 'Niedersachsen',
  NW: 'Nordrhein-Westfalen',
  RP: 'Rheinland-Pfalz',
  SL: 'Saarland',
  SN: 'Sachsen',
  ST: 'Sachsen-Anhalt',
  SH: 'Schleswig-Holstein',
  TH: 'Thüringen',
} as const;

export type StateCode = keyof typeof STATES;
export const STATE_CODES = Object.keys(STATES) as StateCode[];

export function isStateCode(value: unknown): value is StateCode {
  return typeof value === 'string' && Object.hasOwn(STATES, value);
}

export const EbtQuestion = z
  .object({
    id: z.string().regex(/^(\d{1,3}|[A-Z]{2}-\d{1,2})$/),
    part: z.enum(['general', 'state']),
    state: z.enum(STATE_CODES as [StateCode, ...StateCode[]]).optional(),
    question: z.string().min(1),
    options: z.array(z.string().min(1)).length(4),
    answer: z.number().int().min(0).max(3),
    images: z.array(z.string().regex(/^[\w-]+\.webp$/)).min(1).max(4).optional(),
    imageMode: z.enum(['options', 'stem']).optional(),
    imageCredit: z.string().optional(),
  })
  .refine(q => (q.part === 'state') === (q.state !== undefined), 'state questions (and only those) carry a state')
  .refine(q => (q.images === undefined) === (q.imageMode === undefined), 'images and imageMode go together')
  .refine(q => q.imageMode !== 'options' || q.images?.length === 4, 'option images need exactly 4 pictures');

export type EbtQuestion = z.infer<typeof EbtQuestion>;

// ── English help layer (EINBUERGERUNGSTEST/fragen.en.json) ────────────────────

export const GlossaryEntry = z.object({
  /** Verbatim substring of the German question or an option — what gets highlighted. */
  de: z.string().min(1),
  en: z.string().min(1),
  /** Dictionary form / article when it differs from the surface form. */
  note: z.string().optional(),
});
export type GlossaryEntry = z.infer<typeof GlossaryEntry>;

export const EbtHelp = z.object({
  question: z.string().min(1),
  /** Same order as the German options. */
  options: z.array(z.string().min(1)).length(4),
  /** Why the keyed answer is right; `**bold**` marks German terms. Shown after answering. */
  explanation: z.string().min(1),
  glossary: z.array(GlossaryEntry).max(6),
});
export type EbtHelp = z.infer<typeof EbtHelp>;

/** A catalogue question with its (optional) English help attached. */
export type EbtItem = EbtQuestion & { help?: EbtHelp };

export interface TextSegment {
  text: string;
  term?: GlossaryEntry;
}

/**
 * Splits German text into plain and glossary-term segments so terms can be made
 * clickable. Longest terms win where they overlap; matching is case-sensitive
 * because glossary `de` values are copied verbatim from the text.
 */
export function segmentTerms(text: string, glossary: readonly GlossaryEntry[] = []): TextSegment[] {
  const terms = [...glossary].sort((a, b) => b.de.length - a.de.length);
  const taken: { start: number; end: number; term: GlossaryEntry }[] = [];
  for (const term of terms) {
    let from = 0;
    for (;;) {
      const start = text.indexOf(term.de, from);
      if (start < 0) break;
      const end = start + term.de.length;
      if (!taken.some(t => start < t.end && end > t.start)) taken.push({ start, end, term });
      from = end;
    }
  }
  taken.sort((a, b) => a.start - b.start);
  const out: TextSegment[] = [];
  let pos = 0;
  for (const t of taken) {
    if (t.start > pos) out.push({ text: text.slice(pos, t.start) });
    out.push({ text: text.slice(t.start, t.end), term: t.term });
    pos = t.end;
  }
  if (pos < text.length) out.push({ text: text.slice(pos) });
  return out;
}

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** Explanation text → safe HTML: everything escaped, then `**x**` becomes `<strong>x</strong>`. */
export function explanationHtml(text: string): string {
  const escaped = text.replace(/[&<>"']/g, c => ESCAPES[c]);
  return escaped.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
}

// ── Topics (EINBUERGERUNGSTEST/themen.json) ───────────────────────────────────

/** State questions all belong to this topic; general ones are tagged in themen.json. */
export const STATE_TOPIC = 'land';

export const EbtTopic = z.object({
  id: z.string().regex(/^[a-z]+$/),
  de: z.string().min(1),
  en: z.string().min(1),
  /** General question ids in this topic (empty for STATE_TOPIC — resolved per Bundesland). */
  ids: z.array(z.string()),
});
export type EbtTopic = z.infer<typeof EbtTopic>;

/** themen.json `{topics, byId}` → one entry per topic with its question ids. */
export function parseThemen(text: string): EbtTopic[] {
  const raw = JSON.parse(text) as { topics: { id: string; de: string; en: string }[]; byId: Record<string, string> };
  return raw.topics.map(t => ({ ...t, ids: Object.keys(raw.byId).filter(id => raw.byId[id] === t.id) }));
}

// ── Begriffe drills (EINBUERGERUNGSTEST/begriffe.json) ────────────────────────

export const BegriffTerm = z.object({
  de: z.string().min(1),
  en: z.string().min(1),
  defDe: z.string().min(1),
  defEn: z.string().min(1),
});
export type BegriffTerm = z.infer<typeof BegriffTerm>;

export const BegriffSet = z
  .object({
    id: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
    title: z.string().min(1),
    titleEn: z.string().min(1),
    terms: z.array(BegriffTerm).min(2).max(5),
    items: z.array(z.object({ de: z.string().min(1), en: z.string().min(1), answer: z.string().min(1) })).min(3),
    questionIds: z.array(z.string()).default([]),
  })
  .refine(s => s.items.every(i => s.terms.some(t => t.de === i.answer)), 'every answer must be one of the terms');
export type BegriffSet = z.infer<typeof BegriffSet>;
