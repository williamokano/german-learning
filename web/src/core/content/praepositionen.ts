// Präpositionen trainer — parser and schema for PRAEPOSITIONEN/muster.txt (format: README there).

import { z } from 'zod';
import { PRONOUNS, declineDeterminer, parseDeterminer, type Genus } from '@core/engine/deklination';

export const PRAEP_LEVELS = ['A1', 'A2', 'B1', 'B2'] as const;
export type PraepLevel = (typeof PRAEP_LEVELS)[number];

/** What a pattern teaches. verb/nomen/adjektiv = fixed combination, fest = one-case preposition. */
export const KINDS = ['verb', 'nomen', 'adjektiv', 'fest', 'wechsel'] as const;
export type PatternKind = (typeof KINDS)[number];

export const FRAGEN = ['wo', 'wohin', 'wann'] as const;
export type Frage = (typeof FRAGEN)[number];

export const PraepSentence = z.object({
  before: z.string().min(1),
  after: z.string(),
  en: z.string().min(1),
  prep: z.string().min(1),
  /** x = personal pronoun (the pronoun is in `noun`, nominative). */
  genus: z.enum(['m', 'f', 'n', 'p', 'x']),
  /** Article/possessive in the nominative, or null. */
  det: z.string().nullable(),
  /** Adjective stem ("neu", "hoh"), or null. */
  adj: z.string().nullable(),
  noun: z.string().min(1),
  /** The noun as it appears in the sentence ("Kollegen"). */
  nounForm: z.string().min(1),
});
export type PraepSentence = z.infer<typeof PraepSentence>;

export const PraepPattern = z
  .object({
    id: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
    word: z.string().min(1),
    /** null for Wechselpräpositionen, where each sentence names its own. */
    prep: z.string().min(1).nullable(),
    kasus: z.enum(['akk', 'dat', 'gen']),
    level: z.enum(PRAEP_LEVELS),
    kind: z.enum(KINDS),
    en: z.string().min(1),
    /** Prepositions offered as wrong options: never one that would also be right. */
    wrong: z.array(z.string()),
    frage: z.enum(FRAGEN).nullable(),
    note: z.string().nullable(),
    sentences: z.array(PraepSentence).min(3),
  })
  .refine(p => (p.kind === 'wechsel') === (p.frage !== null), 'Wechsel patterns (and only those) carry a Frage')
  .refine(p => (p.kind === 'wechsel') === (p.prep === null), 'all but Wechsel patterns name their preposition')
  .refine(p => p.kind === 'wechsel' || (new Set(p.wrong).size === 3 && !p.wrong.includes(p.prep!)), 'three different wrong prepositions');
export type PraepPattern = z.infer<typeof PraepPattern>;

export function slug(text: string): string {
  return text
    .toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

/** Storage key of a pattern: "sich freuen (Zukunft)" + auf → sich-freuen-auf. Remarks in
 *  brackets are left out so they can be reworded without losing anyone's progress. */
function patternId(word: string, prep: string | null): string {
  if (!prep) return slug(word);
  const plain = slug(word.replace(/\(.*?\)/g, ''));
  return plain === slug(prep) ? plain : `${plain}-${slug(prep)}`;
}

function parseSentence(line: string, prep: string | null): PraepSentence {
  const m = line.match(/^(.+?)\s*\[([^\]]+)\](.*?)\s+=\s+(.+)$/);
  if (!m) throw new Error(`Satz ohne [Lücke] oder „= English“: ${line}`);
  const tokens = m[2]!.split(' ');
  const own = /^[mfnpx]$/.test(tokens[0]!) ? null : tokens.shift()!;
  const genus = tokens.shift() as PraepSentence['genus'];
  if ((own === null) === (prep === null)) throw new Error(`Präposition gehört entweder in die Kopfzeile oder in die Lücke: ${line}`);
  const out = { before: m[1]!, after: m[3]!, en: m[4]!, prep: own ?? prep!, genus };
  if (genus === 'x') {
    const noun = tokens.join(' ');
    if (!PRONOUNS[noun]) throw new Error(`Unbekanntes Pronomen: ${line}`);
    return { ...out, det: null, adj: null, noun, nounForm: noun };
  }
  const det = parseDeterminer(tokens[0]!) ? tokens.shift()! : null;
  // The nominative article is redundant with the gender on purpose: it catches typos in either.
  if (det && declineDeterminer(det, genus as Genus, 'nom') !== det) throw new Error(`„${det}“ passt nicht zum Genus ${genus}: ${line}`);
  // Adjective stems are lower-case, so the noun starts at the first capital ("Vitamin C").
  const adj = /^[a-zäöü]/.test(tokens[0]!) ? tokens.shift()! : null;
  if (!det && !adj) throw new Error(`Nichts zu deklinieren: ${line}`);
  if (!/^[A-ZÄÖÜ]/.test(tokens[0] ?? '')) throw new Error(`Nomen fehlt oder mehr als ein Adjektiv: ${line}`);
  const [noun, nounForm = noun] = tokens.join(' ').split('/');
  return { ...out, det, adj, noun: noun!, nounForm: nounForm! };
}

/** muster.txt → patterns. Throws on anything malformed, so a typo fails the build. */
export function parseMuster(text: string): PraepPattern[] {
  const out: PraepPattern[] = [];
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('//')) continue;
    const current = out.at(-1);
    if (line.startsWith('# ')) {
      const f = line.slice(2).split('|').map(s => s.trim());
      if (f.length !== 7) throw new Error(`Kopfzeile braucht 7 Felder: ${line}`);
      const [word, p, kasus, level, kind, en, last] = f as [string, string, string, string, string, string, string];
      const prep = p === '-' ? null : p;
      out.push({
        id: patternId(word, prep),
        word, prep, en,
        kasus: kasus as PraepPattern['kasus'],
        level: level as PraepLevel,
        kind: kind as PatternKind,
        wrong: prep ? last.split(/\s+/) : [],
        frage: prep ? null : (last as Frage),
        note: null,
        sentences: [],
      });
    } else if (!current) {
      throw new Error(`Zeile vor der ersten Kopfzeile: ${line}`);
    } else if (line.startsWith('! ')) {
      current.note = line.slice(2);
    } else {
      current.sentences.push(parseSentence(line, current.prep));
    }
  }
  return out;
}
