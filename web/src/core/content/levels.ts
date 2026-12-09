// Course levels and exercise-block names — the single source for every page,
// component, schema and build script (issue #485). Pure, no imports, so
// build/gen-exercises.ts and build/import-vocab.ts can load it from the repo root.

/** CEFR levels the course covers, in teaching order. */
export const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1'] as const;
export type Level = (typeof LEVELS)[number];

export interface LevelMeta {
  /** Short German name, e.g. "Anfänger". */
  name: string;
  /** Canonical display label, e.g. "A1 · Anfänger". Use this wherever a level is named. */
  label: string;
  /** One-line summary of what the level covers. */
  blurb: string;
}

const meta = (level: Level, name: string, blurb: string): LevelMeta =>
  ({ name, label: `${level} · ${name}`, blurb });

export const LEVEL_META: Readonly<Record<Level, LevelMeta>> = {
  A1: meta('A1', 'Anfänger',      'Erste Kontakte, Familie, Alltag'),
  A2: meta('A2', 'Grundlagen',    'Erzählen, vergleichen, begründen'),
  B1: meta('B1', 'Mittelstufe',   'Passiv, Konjunktiv, Relativsätze'),
  B2: meta('B2', 'Selbstständig', 'Nominalstil, indirekte Rede, Argumentation'),
  C1: meta('C1', 'Fachkundig',    'Register, Idiomatik, Wissenschaftssprache'),
};

/** True for "A1" … "C1" (case-sensitive; route segments are lowercase, so upper-case them first). */
export function isLevel(value: string): value is Level {
  return (LEVELS as readonly string[]).includes(value);
}

/** Position of a level in teaching order (A1 = 0 … C1 = 4); -1 for anything else. Case-insensitive. */
export function levelRank(value: string): number {
  return LEVELS.indexOf(value.toUpperCase() as Level);
}

/** Sort key for lists ordered by level: like levelRank, but unknown or missing levels sort last. */
export function levelSortKey(value: string | undefined): number {
  const rank = levelRank(value ?? '');
  return rank < 0 ? LEVELS.length : rank;
}

/** Metadata for a level id in any case ("a1" or "A1"); undefined for anything else. */
export function levelMeta(value: string): LevelMeta | undefined {
  const upper = value.toUpperCase();
  return isLevel(upper) ? LEVEL_META[upper] : undefined;
}

/** Canonical label for a level id in any case ("a1" → "A1 · Anfänger"); unknown ids come back upper-cased. */
export function levelLabel(value: string): string {
  return levelMeta(value)?.label ?? value.toUpperCase();
}

/** Exercise blocks in page order. `exam` is the Prüfung block of exam-format sets. */
export const BLOCKS = ['H', 'A', 'B', 'C', 'D', 'exam'] as const;
export type Block = (typeof BLOCKS)[number];

/** German name of each exercise block. */
export const BLOCK_NAMES: Readonly<Record<Block, string>> = {
  H: 'Hören',
  A: 'Basistraining',
  B: 'Vertiefung',
  C: 'Prüfungstraining',
  D: 'Wiederholung & Selbsttest',
  exam: 'Prüfung',
};
