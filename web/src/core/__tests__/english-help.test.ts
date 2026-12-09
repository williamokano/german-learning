import { describe, it, expect } from 'vitest';
import type { StorageService } from '@core/services/storage';
import {
  EnglishHelpService, ENGLISH_HELP_KEY, ENGLISH_HELP_EVENT, ENGLISH_HELP_ATTR,
  applyEnglishHelp, cefrLevelOf, englishHelpDefault, isEnglishHelpOn, pageShowsEnglishHelp, parsePref,
} from '@core/services/english-help';
import rehypeEnglishHelp from '../../plugins/rehype-english-help.mjs';

function fakeStorage(): StorageService & { store: Map<string, unknown> } {
  const store = new Map<string, unknown>();
  return {
    store,
    get<T>(key: string): T | null { return (store.has(key) ? store.get(key) : null) as T | null; },
    set<T>(key: string, value: T): void { store.set(key, value); },
    remove(key: string): void { store.delete(key); },
  };
}

/** Just enough of Document for the DOM helpers: <html> attributes, `.en-help`
 *  elements with their data-en-default, and dispatched events. */
function fakeDocument(enDefaults: Array<'on' | 'off'>) {
  const attrs = new Map<string, string>();
  const events: CustomEvent[] = [];
  const doc = {
    documentElement: {
      getAttribute: (k: string) => attrs.get(k) ?? null,
      setAttribute: (k: string, v: string) => void attrs.set(k, v),
      removeAttribute: (k: string) => void attrs.delete(k),
    },
    querySelectorAll: (sel: string) => (sel === '.en-help' ? enDefaults : []),
    querySelector: (sel: string) => {
      const m = /^\.en-help\[data-en-default="(on|off)"\]$/.exec(sel);
      return m && enDefaults.includes(m[1] as 'on' | 'off') ? {} : null;
    },
    dispatchEvent: (e: CustomEvent) => { events.push(e); return true; },
  };
  return { doc: doc as unknown as Document, attrs, events };
}

describe('cefrLevelOf', () => {
  it('reads explicit levels, lesson ids and standalone set ids', () => {
    expect(cefrLevelOf('B1')).toBe('B1');
    expect(cefrLevelOf('a2')).toBe('A2');
    expect(cefrLevelOf(undefined, 'A2/04')).toBe('A2');
    expect(cefrLevelOf(null, 'C1/12')).toBe('C1');
    expect(cefrLevelOf(undefined, 'EX/01-personalpronomen-b1')).toBe('B1');
    expect(cefrLevelOf(undefined, 'SIT/arzt-a1')).toBe('A1');
  });

  it('prefers the first hint that names a level', () => {
    expect(cefrLevelOf('B2', 'A1/03')).toBe('B2');
    expect(cefrLevelOf('', 'A1/03')).toBe('A1');
  });

  it('returns null when nothing names a level', () => {
    expect(cefrLevelOf()).toBeNull();
    expect(cefrLevelOf(undefined, 'HV/bahnhof')).toBeNull();
    expect(cefrLevelOf('xa1y')).toBeNull(); // not a standalone token
  });
});

describe('default per level', () => {
  it('is on for A1/A2 and for content without a level, off from B1', () => {
    expect(englishHelpDefault('A1')).toBe(true);
    expect(englishHelpDefault('A2')).toBe(true);
    expect(englishHelpDefault(null)).toBe(true);
    expect(englishHelpDefault('B1')).toBe(false);
    expect(englishHelpDefault('B2')).toBe(false);
    expect(englishHelpDefault('C1')).toBe(false);
  });

  it('an explicit choice overrides the level default', () => {
    expect(isEnglishHelpOn(null, 'A1')).toBe(true);
    expect(isEnglishHelpOn(null, 'C1')).toBe(false);
    expect(isEnglishHelpOn('off', 'A1')).toBe(false);
    expect(isEnglishHelpOn('on', 'C1')).toBe(true);
  });
});

describe('EnglishHelpService', () => {
  it('starts on automatic (null)', () => {
    expect(new EnglishHelpService(fakeStorage()).get()).toBeNull();
  });

  it('round-trips on/off under the gl:v1 key and goes back to automatic', () => {
    const storage = fakeStorage();
    const svc = new EnglishHelpService(storage);
    svc.set('off');
    expect(storage.store.get(ENGLISH_HELP_KEY)).toBe('off');
    expect(new EnglishHelpService(storage).get()).toBe('off');
    svc.set('on');
    expect(svc.get()).toBe('on');
    svc.set(null);
    expect(storage.store.has(ENGLISH_HELP_KEY)).toBe(false);
    expect(svc.get()).toBeNull();
  });

  it('treats a corrupt stored value as automatic', () => {
    for (const bad of [true, 1, 'yes', {}, [], 'ON']) {
      const storage = fakeStorage();
      storage.set(ENGLISH_HELP_KEY, bad);
      expect(new EnglishHelpService(storage).get()).toBeNull();
      expect(parsePref(bad)).toBeNull();
    }
  });

  it('uses the key the pre-paint script in AppShell reads', () => {
    expect(ENGLISH_HELP_KEY).toBe('gl:v1:english-help');
    expect(ENGLISH_HELP_ATTR).toBe('data-english-help');
  });
});

describe('DOM helpers', () => {
  it('applyEnglishHelp sets/removes the <html> attribute and announces the change', () => {
    const { doc, attrs, events } = fakeDocument([]);
    applyEnglishHelp(doc, 'off');
    expect(attrs.get(ENGLISH_HELP_ATTR)).toBe('off');
    applyEnglishHelp(doc, null);
    expect(attrs.has(ENGLISH_HELP_ATTR)).toBe(false);
    expect(events.map(e => [e.type, e.detail])).toEqual([[ENGLISH_HELP_EVENT, 'off'], [ENGLISH_HELP_EVENT, null]]);
  });

  it('pageShowsEnglishHelp follows the explicit choice first', () => {
    const a1 = fakeDocument(['on']);
    a1.attrs.set(ENGLISH_HELP_ATTR, 'off');
    expect(pageShowsEnglishHelp(a1.doc)).toBe(false);
    const c1 = fakeDocument(['off']);
    c1.attrs.set(ENGLISH_HELP_ATTR, 'on');
    expect(pageShowsEnglishHelp(c1.doc)).toBe(true);
  });

  it('on automatic it follows the page content', () => {
    expect(pageShowsEnglishHelp(fakeDocument(['on', 'on']).doc)).toBe(true);   // A1 page
    expect(pageShowsEnglishHelp(fakeDocument(['off', 'off']).doc)).toBe(false); // C1 page
    expect(pageShowsEnglishHelp(fakeDocument(['off', 'on']).doc)).toBe(true);   // mixed (drills)
    expect(pageShowsEnglishHelp(fakeDocument([]).doc)).toBe(true);             // no English on page
  });
});

describe('rehype-english-help', () => {
  const GLOSS = '<details>\n<summary>🇬🇧 English translation</summary>';
  const run = (value: string, path?: string) => {
    const tree = { type: 'root', children: [{ type: 'raw', value }] };
    rehypeEnglishHelp()(tree, { path });
    return tree.children[0].value;
  };

  it('marks A1/A2 lesson glosses as English help, on by default', () => {
    expect(run(GLOSS, '/repo/A1/01-erste-kontakte/lesson.md'))
      .toBe('<details class="en-help" data-en-default="on" lang="en">\n<summary>🇬🇧 English translation</summary>');
    expect(run(GLOSS, '/repo/A2/04-arbeit-und-beruf/lesson.md')).toContain('data-en-default="on"');
  });

  it('defaults to off from B1', () => {
    expect(run(GLOSS, '/repo/B1/01-frueher-und-heute/lesson.md')).toContain('data-en-default="off"');
    expect(run(GLOSS, '/repo/C1/01-stil-und-register/lesson-short.md')).toContain('data-en-default="off"');
  });

  it('leaves other <details> blocks alone', () => {
    const other = '<details>\n<summary>Lösung</summary>';
    expect(run(other, '/repo/A1/01-x/lesson.md')).toBe(other);
  });
});
