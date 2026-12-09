import { describe, it, expect } from 'vitest';
import type { StorageService } from '@core/services/storage';
import { VocabEntry } from '@core/content/vocab';
import type { VocabEntryType } from '@core/content/vocab';
import { vocabCardKey } from '@core/content/flashcards';
import { SrsService } from '@core/services/srs';
import { FlashcardSessionService } from '@core/services/flashcard-session';

function fakeStorage(): StorageService {
  const store = new Map<string, unknown>();
  return {
    get<T>(key: string): T | null {
      return (store.has(key) ? store.get(key) : null) as T | null;
    },
    set<T>(key: string, value: T): void {
      store.set(key, value);
    },
    remove(key: string): void {
      store.delete(key);
    },
  };
}

const apfel: VocabEntryType = VocabEntry.parse({ de: 'Apfel', article: 'der', en: 'apple', pos: 'noun' });
const banane: VocabEntryType = VocabEntry.parse({ de: 'Banane', article: 'die', en: 'banana', pos: 'noun' });
const entries = [apfel, banane];

describe('FlashcardSessionService', () => {
  it('builds a fresh session on first call', () => {
    const svc = new FlashcardSessionService(fakeStorage());
    const session = svc.getOrStart('A1/03:lesson', entries, () => 0);
    expect(session.deckKey).toBe('A1/03:lesson');
    expect(session.position).toBe(0);
    expect(session.cardKeys.length).toBeGreaterThan(0);
  });

  it('resumes the same in-progress session for the same deckKey', () => {
    const svc = new FlashcardSessionService(fakeStorage());
    const first = svc.getOrStart('A1/03:lesson', entries, () => 0);
    const resumed = svc.getOrStart('A1/03:lesson', entries, () => 0.9); // different rng — must NOT rebuild
    expect(resumed.cardKeys).toEqual(first.cardKeys);
    expect(resumed.position).toBe(first.position);
  });

  it('discards the saved session when a different deckKey is requested', () => {
    const svc = new FlashcardSessionService(fakeStorage());
    svc.getOrStart('A1/03:lesson', entries, () => 0);
    const other = svc.getOrStart('A1/05:lesson', entries, () => 0);
    expect(other.deckKey).toBe('A1/05:lesson');
    expect(other.position).toBe(0);
  });

  it('rate advances position, records the rating, and persists', () => {
    const storage = fakeStorage();
    const svc = new FlashcardSessionService(storage);
    let session = svc.getOrStart('A1/03:lesson', entries, () => 0);
    const cardKey = session.cardKeys[0];
    session = svc.rate(session, cardKey, 'good');
    expect(session.position).toBe(1);
    expect(session.sessionRatings[cardKey]).toBe('good');

    // Persisted, not just returned — a fresh getOrStart call for the same deck sees it.
    const reread = svc.getOrStart('A1/03:lesson', entries, () => 0);
    expect(reread.position).toBe(1);
  });

  it('complete clears the session only when deckKey still matches', () => {
    const storage = fakeStorage();
    const svc = new FlashcardSessionService(storage);
    svc.getOrStart('A1/03:lesson', entries, () => 0);

    svc.complete('A1/05:lesson'); // a stale/different deck — must not clear
    expect(storage.get('gl:v1:flashcards:session')).not.toBeNull();

    svc.complete('A1/03:lesson');
    expect(storage.get('gl:v1:flashcards:session')).toBeNull();
  });

  it('restart always builds a fresh session, even mid-progress', () => {
    const svc = new FlashcardSessionService(fakeStorage());
    const session = svc.getOrStart('A1/03:lesson', entries, () => 0);
    svc.rate(session, session.cardKeys[0], 'good');
    const restarted = svc.restart('A1/03:lesson', entries, () => 0);
    expect(restarted.position).toBe(0);
    expect(restarted.sessionRatings).toEqual({});
  });
});

describe('FlashcardSessionService due-filtering (F3)', () => {
  it('dueOnly=true is a no-op on a first pass (nothing rated yet = everything due)', () => {
    const storage = fakeStorage();
    const srs = new SrsService(storage);
    const svc = new FlashcardSessionService(storage, srs);
    const unfiltered = svc.restart('A1/03:lesson', entries, () => 0, false);
    const filtered = svc.restart('A1/03:cumulative', entries, () => 0, true);
    expect(filtered.cardKeys.sort()).toEqual(unfiltered.cardKeys.sort());
  });

  it('dueOnly=true excludes a card just rated good (not due again tomorrow)', () => {
    const storage = fakeStorage();
    const srs = new SrsService(storage);
    const svc = new FlashcardSessionService(storage, srs);
    const meaningKey = vocabCardKey(apfel, 'meaning-de-en'); // rng ()=>0 picks this direction
    srs.recordRating(meaningKey, 'good');
    const session = svc.restart('A1/03:cumulative', entries, () => 0, true);
    expect(session.cardKeys).not.toContain(meaningKey);
  });

  it('dueOnly=true with no srs wired degrades to unfiltered rather than throwing', () => {
    const svc = new FlashcardSessionService(fakeStorage()); // no srs passed
    const session = svc.restart('A1/03:cumulative', entries, () => 0, true);
    expect(session.cardKeys.length).toBeGreaterThan(0);
  });
});

describe('FlashcardSessionService.startDeepReview', () => {
  it('the candidate pool is restricted to previously-rated cards only', () => {
    const storage = fakeStorage();
    const srs = new SrsService(storage);
    const svc = new FlashcardSessionService(storage, srs);
    const apfelKey = vocabCardKey(apfel, 'meaning-de-en');
    srs.recordRating(apfelKey, 'good');
    const session = svc.startDeepReview(entries, 30, () => 0);
    expect(session.cardKeys).toEqual([apfelKey]);
  });

  it('caps the session at the given size', () => {
    const storage = fakeStorage();
    const srs = new SrsService(storage);
    const svc = new FlashcardSessionService(storage, srs);
    for (const face of ['meaning-de-en', 'meaning-en-de', 'article'] as const) {
      srs.recordRating(vocabCardKey(apfel, face), 'good');
      srs.recordRating(vocabCardKey(banane, face), 'good');
    }
    const session = svc.startDeepReview(entries, 2, () => 0);
    expect(session.cardKeys.length).toBe(2);
  });

  it('returns an empty session when nothing has been rated yet', () => {
    const storage = fakeStorage();
    const srs = new SrsService(storage);
    const svc = new FlashcardSessionService(storage, srs);
    const session = svc.startDeepReview(entries, 30, () => 0);
    expect(session.cardKeys).toEqual([]);
    expect(session.deckKey).toBe('deep-review');
  });

  it('always rebuilds fresh, even mid-progress (no resume)', () => {
    const storage = fakeStorage();
    const srs = new SrsService(storage);
    const svc = new FlashcardSessionService(storage, srs);
    const key = vocabCardKey(apfel, 'meaning-de-en');
    srs.recordRating(key, 'good');
    let session = svc.startDeepReview(entries, 30, () => 0);
    session = svc.rate(session, key, 'easy');
    expect(session.position).toBe(1);

    const restarted = svc.startDeepReview(entries, 30, () => 0);
    expect(restarted.position).toBe(0);
  });
});

describe('FlashcardSessionService.deepReviewCounts (#489)', () => {
  const words = entries.map(e => `${e.de.toLowerCase()} ${e.pos} ${e.article ?? ''}`);

  it('is zero for a new learner', () => {
    const storage = fakeStorage();
    const svc = new FlashcardSessionService(storage, new SrsService(storage));
    expect(svc.deepReviewCounts(words)).toEqual({ reviewed: 0, due: 0 });
  });

  it('counts rated course cards and which of them are due, ignoring other SRS keys', () => {
    const storage = fakeStorage();
    const srs = new SrsService(storage);
    const svc = new FlashcardSessionService(storage, srs);
    const rated = new Date(2026, 0, 10, 12, 0);
    srs.recordRating(vocabCardKey(apfel, 'meaning-de-en'), 'good', rated);   // due in 1 day
    srs.recordRating(vocabCardKey(banane, 'meaning-en-de'), 'good', rated);
    srs.recordRating('fehlerbuch:A1/03:A2:1', 'again', rated);               // not a flashcard
    srs.recordRating('unbekannt noun der|meaning-de-en', 'good', rated);      // not in the course
    expect(svc.deepReviewCounts(words, rated)).toEqual({ reviewed: 2, due: 0 });
    expect(svc.deepReviewCounts(words, new Date(2026, 0, 20))).toEqual({ reviewed: 2, due: 2 });
  });
});
