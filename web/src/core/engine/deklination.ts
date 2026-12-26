// Declension of the noun phrases in the Präpositionen trainer: article/possessive +
// adjective, and personal pronouns. Pure tables — the noun itself is given in the data
// ("Kollege/Kollegen"), since its few extra endings are a property of the word.

export type Kasus = 'nom' | 'akk' | 'dat' | 'gen';
/** m/f/n singular, p = plural. */
export type Genus = 'm' | 'f' | 'n' | 'p';

export const KASUS_NAME: Record<Kasus, string> = { nom: 'Nominativ', akk: 'Akkusativ', dat: 'Dativ', gen: 'Genitiv' };
export const GENUS_NAME: Record<Genus, string> = { m: 'maskulin', f: 'feminin', n: 'neutral', p: 'Plural' };

const DEFINITE: Record<Genus, Record<Kasus, string>> = {
  m: { nom: 'der', akk: 'den', dat: 'dem', gen: 'des' },
  f: { nom: 'die', akk: 'die', dat: 'der', gen: 'der' },
  n: { nom: 'das', akk: 'das', dat: 'dem', gen: 'des' },
  p: { nom: 'die', akk: 'die', dat: 'den', gen: 'der' },
};
/** Endings of dieser/jeder/viele — and of an adjective that has no article before it. */
const STRONG: Record<Genus, Record<Kasus, string>> = {
  m: { nom: 'er', akk: 'en', dat: 'em', gen: 'es' },
  f: { nom: 'e', akk: 'e', dat: 'er', gen: 'er' },
  n: { nom: 'es', akk: 'es', dat: 'em', gen: 'es' },
  p: { nom: 'e', akk: 'e', dat: 'en', gen: 'er' },
};

const DER_STEMS = ['dies', 'jed', 'viel'];
const EIN_STEMS = ['mein', 'dein', 'sein', 'ihr', 'Ihr', 'unser', 'euer', 'kein', 'ein'];

type Det = { type: 'definite' } | { type: 'der' | 'ein'; stem: string };

/** Recognises an article/possessive in its nominative form ("der", "meine", "dieses"). */
export function parseDeterminer(word: string): Det | null {
  if (word === 'der' || word === 'die' || word === 'das') return { type: 'definite' };
  for (const stem of DER_STEMS) if (new RegExp(`^${stem}(er|e|es)$`).test(word)) return { type: 'der', stem };
  if (word === 'eure') return { type: 'ein', stem: 'euer' };
  for (const stem of EIN_STEMS) if (word === stem || word === `${stem}e`) return { type: 'ein', stem };
  return null;
}

export function declineDeterminer(word: string, g: Genus, k: Kasus): string {
  const det = parseDeterminer(word);
  if (!det) throw new Error(`Unbekanntes Artikelwort: ${word}`);
  if (det.type === 'definite') return DEFINITE[g][k];
  if (det.type === 'der') return det.stem + STRONG[g][k];
  const bare = (g === 'm' && k === 'nom') || (g === 'n' && (k === 'nom' || k === 'akk'));
  if (bare) return det.stem;
  return (det.stem === 'euer' ? 'eur' : det.stem) + STRONG[g][k];
}

/** Adjective ending after the given determiner (null = no article). */
export function adjectiveEnding(det: string | null, g: Genus, k: Kasus): string {
  const type = det === null ? null : parseDeterminer(det)?.type;
  if (type === null) return k === 'gen' && (g === 'm' || g === 'n') ? 'en' : STRONG[g][k];
  if (g === 'p' || k === 'dat' || k === 'gen' || (g === 'm' && k === 'akk')) return 'en';
  if (type === 'ein') return STRONG[g][k];
  return 'e';
}

/** Article + adjective, without the noun: ("mein", "neu", m, akk) → "meinen neuen". */
export function declinePhrase(det: string | null, adj: string | null, g: Genus, k: Kasus): string {
  return [det && declineDeterminer(det, g, k), adj && adj + adjectiveEnding(det, g, k)].filter(Boolean).join(' ');
}

export type PronounCase = 'nom' | 'akk' | 'dat';
export const PRONOUNS: Record<string, Record<PronounCase, string>> = {
  ich: { nom: 'ich', akk: 'mich', dat: 'mir' },
  du: { nom: 'du', akk: 'dich', dat: 'dir' },
  er: { nom: 'er', akk: 'ihn', dat: 'ihm' },
  sie: { nom: 'sie', akk: 'sie', dat: 'ihr' },
  wir: { nom: 'wir', akk: 'uns', dat: 'uns' },
  Sie: { nom: 'Sie', akk: 'Sie', dat: 'Ihnen' },
};

const CONTRACTIONS: Record<string, string> = {
  'in dem': 'im', 'in das': 'ins', 'an dem': 'am', 'an das': 'ans',
  'zu dem': 'zum', 'zu der': 'zur', 'von dem': 'vom', 'bei dem': 'beim',
};

/** "in" + "dem neuen" → "im neuen"; anything that doesn't contract is just joined. */
export function contract(prep: string, form: string): string {
  const [first = '', ...rest] = form.split(' ');
  const short = CONTRACTIONS[`${prep} ${first}`];
  return short ? [short, ...rest].join(' ') : `${prep} ${form}`;
}
