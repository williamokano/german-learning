// English help (#484) — one site-wide switch for the English support text:
// exercise `instructionsEn` lines and the "🇬🇧 English translation" glosses in
// lessons.
//
// The learner either picks "an"/"aus" explicitly, or leaves it on automatic: then
// each piece of English follows the level of the content it belongs to — shown for
// A1/A2 (and for content without a level), hidden from B1 on.
//
// Showing/hiding is pure CSS (theme.css): every English element carries the class
// `en-help` and `data-en-default="on|off"`, and <html data-english-help="on|off">
// holds the explicit choice (absent = automatic). Changing the setting therefore
// only flips that one attribute — no reload, no re-render. AppShell's pre-paint
// script applies the stored value before first paint.

import type { StorageService } from '@core/services/storage';

export const ENGLISH_HELP_KEY = 'gl:v1:english-help';
/** Fired on `document` after the setting changes, so every control can resync. */
export const ENGLISH_HELP_EVENT = 'gl:english-help-change';
/** Attribute on <html> that carries the explicit choice. */
export const ENGLISH_HELP_ATTR = 'data-english-help';

export type EnglishHelpPref = 'on' | 'off';

const LEVEL = /(?:^|[^a-z0-9])([abc][12])(?=$|[^a-z0-9])/i;

/** The CEFR level named by the first hint that has one: an explicit level ("B1"),
 *  a curriculum lesson id ("A2/04") or a standalone set id ("EX/01-…-a1"). */
export function cefrLevelOf(...hints: Array<string | null | undefined>): string | null {
  for (const h of hints) {
    const m = h ? LEVEL.exec(h) : null;
    if (m) return m[1].toUpperCase();
  }
  return null;
}

/** Automatic default: on for beginners (A1/A2) and for content without a level. */
export function englishHelpDefault(level: string | null): boolean {
  return level === null || level === 'A1' || level === 'A2';
}

/** Whether English help shows for content of `level`, given the learner's choice. */
export function isEnglishHelpOn(pref: EnglishHelpPref | null, level: string | null): boolean {
  return pref === null ? englishHelpDefault(level) : pref === 'on';
}

export function parsePref(raw: unknown): EnglishHelpPref | null {
  return raw === 'on' || raw === 'off' ? raw : null;
}

export class EnglishHelpService {
  constructor(private storage: StorageService) {}

  /** The explicit choice, or null when the learner left it on automatic. */
  get(): EnglishHelpPref | null {
    return parsePref(this.storage.get<unknown>(ENGLISH_HELP_KEY));
  }

  /** Store an explicit choice; null goes back to automatic. */
  set(pref: EnglishHelpPref | null): void {
    if (pref === null) this.storage.remove(ENGLISH_HELP_KEY);
    else this.storage.set<EnglishHelpPref>(ENGLISH_HELP_KEY, pref);
  }
}

/** Reflect a choice on <html> (null = automatic) and tell the other controls. */
export function applyEnglishHelp(doc: Document, pref: EnglishHelpPref | null): void {
  const root = doc.documentElement;
  if (pref === null) root.removeAttribute(ENGLISH_HELP_ATTR);
  else root.setAttribute(ENGLISH_HELP_ATTR, pref);
  doc.dispatchEvent(new CustomEvent(ENGLISH_HELP_EVENT, { detail: pref }));
}

/** Whether the English on the current page is showing: the explicit choice, else
 *  the page's own content (any English element that defaults to on). Pages with
 *  no English help at all report the beginner default. */
export function pageShowsEnglishHelp(doc: Document): boolean {
  const pref = parsePref(doc.documentElement.getAttribute(ENGLISH_HELP_ATTR));
  if (pref !== null) return pref === 'on';
  const all = doc.querySelectorAll('.en-help');
  if (all.length === 0) return true;
  return doc.querySelector('.en-help[data-en-default="on"]') !== null;
}
