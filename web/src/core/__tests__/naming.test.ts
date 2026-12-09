import { describe, it, expect } from 'vitest';
import {
  LEVELS, LEVEL_META, BLOCKS, BLOCK_NAMES,
  isLevel, levelRank, levelSortKey, levelMeta, levelLabel,
} from '@core/content/levels';
import { DrillSkill, GrammarTrack } from '@core/content/schema';
import { DRILL_SKILL_LABELS, GRAMMAR_TRACK_LABELS } from '@core/content/drills';
import { lessonTitle } from '@core/content/lessons';
import { lessonRank, cefrLevelRank, VocabSet } from '@core/content/vocab';
import { RATING_LABELS } from '@core/engine/sm2';
import { pageTitle } from '../../seo.mjs';

// Naming consistency (issue #485): one source for level labels, block names,
// drill/gym labels, rating text and the page-title template.

describe('levels', () => {
  it('lists A1–C1 in teaching order', () => {
    expect(LEVELS).toEqual(['A1', 'A2', 'B1', 'B2', 'C1']);
  });

  it('has one "<code> · <name>" label per level', () => {
    expect(Object.keys(LEVEL_META)).toEqual([...LEVELS]);
    for (const level of LEVELS) {
      expect(LEVEL_META[level].label).toBe(`${level} · ${LEVEL_META[level].name}`);
      expect(LEVEL_META[level].blurb).not.toBe('');
    }
    expect(LEVEL_META.A2.label).toBe('A2 · Grundlagen');
  });

  it('accepts route (lowercase) and content (uppercase) ids', () => {
    expect(levelLabel('a1')).toBe('A1 · Anfänger');
    expect(levelLabel('C1')).toBe('C1 · Fachkundig');
    expect(levelLabel('c2')).toBe('C2');
    expect(levelMeta('b2')?.name).toBe('Selbstständig');
    expect(levelMeta('themen')).toBeUndefined();
  });

  it('isLevel is exact; levelRank / levelSortKey order levels', () => {
    expect(isLevel('B1')).toBe(true);
    expect(isLevel('b1')).toBe(false);
    expect(isLevel('C2')).toBe(false);
    expect(levelRank('a1')).toBe(0);
    expect(levelRank('C1')).toBe(4);
    expect(levelRank('X1')).toBe(-1);
    expect(levelSortKey('B2')).toBe(3);
    expect(levelSortKey(undefined)).toBe(LEVELS.length);
    expect(levelSortKey('')).toBe(LEVELS.length);
  });

  it('keeps the vocab ranking helpers on the shared order', () => {
    expect(lessonRank('B1/03')).toBe(203);
    expect(lessonRank('C2/01')).toBe(-1);
    expect(cefrLevelRank('EX/28-irgend-b1')).toBe(2);
    expect(VocabSet.safeParse({ lesson: 'C1/12', entries: [] }).success).toBe(true);
    expect(VocabSet.safeParse({ lesson: 'C2/01', entries: [] }).success).toBe(false);
  });
});

describe('blocks', () => {
  it('names every block the exercise schema accepts', () => {
    expect(BLOCKS).toEqual(['H', 'A', 'B', 'C', 'D', 'exam']);
    expect(Object.keys(BLOCK_NAMES)).toEqual([...BLOCKS]);
    expect(BLOCK_NAMES.D).toBe('Wiederholung & Selbsttest');
  });

});

describe('drill and gym labels', () => {
  it('has a German label for every skill and track', () => {
    for (const skill of DrillSkill.options) expect(DRILL_SKILL_LABELS[skill]).toMatch(/\S/);
    for (const track of GrammarTrack.options) expect(GRAMMAR_TRACK_LABELS[track]).toMatch(/\S/);
    expect(DRILL_SKILL_LABELS['article-gender']).toBe('Artikel & Genus (der/die/das)');
    expect(GRAMMAR_TRACK_LABELS.praepositionen).toMatch(/^Präpositionen/);
  });
});

describe('lessonTitle', () => {
  it('prefers the frontmatter title, keeping umlauts', () => {
    expect(lessonTitle('Gegensätze', '04-gegensaetze')).toBe('Gegensätze');
  });

  it('falls back to a readable slug', () => {
    expect(lessonTitle(undefined, '08-frueher-und-heute')).toBe('Frueher Und Heute');
  });
});

describe('RATING_LABELS', () => {
  it('shows German text for the English rating values', () => {
    expect(RATING_LABELS).toEqual({ again: 'Nochmal', hard: 'Schwer', good: 'Gut', easy: 'Leicht' });
  });
});

describe('pageTitle', () => {
  it('follows "{page} · {context} · Deutsch lernen"', () => {
    expect(pageTitle('Übungen', 'Erste Kontakte')).toBe('Übungen · Erste Kontakte · Deutsch lernen');
    expect(pageTitle('Karteikarten')).toBe('Karteikarten · Deutsch lernen');
  });

  it('leaves the brand alone on the home page', () => {
    expect(pageTitle(undefined)).toBe('Deutsch lernen');
    expect(pageTitle('Deutsch lernen')).toBe('Deutsch lernen');
  });
});
