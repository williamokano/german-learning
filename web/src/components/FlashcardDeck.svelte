<script lang="ts">
  import { onMount } from 'svelte';
  import type { VocabEntryType } from '@core/content/vocab';
  import { possibleCards, deckKey, type FlashCard } from '@core/content/flashcards';
  import { srs, flashcardSession, DEEP_REVIEW_DECK_KEY, type Rating, type FlashcardSession } from '@core/index';
  import { RATING_LABELS } from '@core/engine/sm2';

  let {
    lessonEntries = [],
    cumulativeEntries = [],
    deckLessonId = '',
    allEntries = [],
  }: {
    lessonEntries?: VocabEntryType[];
    cumulativeEntries?: VocabEntryType[];
    deckLessonId?: string;
    allEntries?: VocabEntryType[]; // non-empty => this is the global deep-review page
  } = $props();

  let mounted = $state(false);
  let session = $state<FlashcardSession | null>(null);
  let cardMap: Map<string, FlashCard> = $state(new Map());
  let flipped = $state(false);

  onMount(() => {
    if (allEntries.length > 0) {
      cardMap = possibleCards(allEntries);
      session = flashcardSession.startDeepReview(allEntries);
      mounted = true;
      return;
    }

    const params = new URLSearchParams(window.location.search);
    const mode: 'lesson' | 'cumulative' = params.get('mode') === 'cumulative' ? 'cumulative' : 'lesson';
    const entries = mode === 'cumulative' ? cumulativeEntries : lessonEntries;
    cardMap = possibleCards(entries);

    // Only the cumulative deck filters to due/new cards — "Nur diese Lektion" always
    // shows everything (it was never the deck that scaled badly, and changing what it
    // means with no visible signal would be a bad surprise).
    let s = flashcardSession.getOrStart(deckKey(deckLessonId, mode), entries, undefined, mode === 'cumulative');
    // Defensive: if the lesson's vocab.yml changed since this session was saved,
    // drop stale card keys rather than crash on a missing lookup.
    const validKeys = s.cardKeys.filter(k => cardMap.has(k));
    if (validKeys.length !== s.cardKeys.length) {
      const droppedBeforePosition = s.cardKeys.slice(0, s.position).filter(k => !cardMap.has(k)).length;
      s = { ...s, cardKeys: validKeys, position: Math.max(0, s.position - droppedBeforePosition) };
    }
    session = s;
    mounted = true;
  });

  const total = $derived(session?.cardKeys.length ?? 0);
  const finished = $derived(session != null && total > 0 && session.position >= total);
  const currentKey = $derived(session && !finished ? session.cardKeys[session.position] : undefined);
  const currentCard = $derived(currentKey ? cardMap.get(currentKey) : undefined);

  const tally = $derived.by(() => {
    const t: Record<Rating, number> = { again: 0, hard: 0, good: 0, easy: 0 };
    if (!session) return t;
    for (const r of Object.values(session.sessionRatings)) t[r]++;
    return t;
  });

  function withArticle(entry: VocabEntryType): string {
    return entry.article ? `${entry.article} ${entry.de}` : entry.de;
  }

  function front(card: FlashCard): string {
    if (card.face === 'meaning-de-en') return withArticle(card.entry);
    if (card.face === 'meaning-en-de') return card.entry.en;
    return card.entry.de; // article face: bare word, guess the article
  }

  function back(card: FlashCard): string {
    if (card.face === 'meaning-de-en') return card.entry.en;
    if (card.face === 'meaning-en-de') return withArticle(card.entry);
    return withArticle(card.entry) + (card.entry.plural ? ` · Plural: ${card.entry.plural}` : '');
  }


  function rate(rating: Rating): void {
    if (!session || !currentCard) return;
    srs.recordRating(currentCard.key, rating);
    session = flashcardSession.rate(session, currentCard.key, rating);
    flipped = false;
    if (session.position >= session.cardKeys.length) {
      flashcardSession.complete(session.deckKey);
    }
  }

  function restart(): void {
    if (!session) return;
    if (session.deckKey === DEEP_REVIEW_DECK_KEY) {
      session = flashcardSession.startDeepReview(allEntries);
      flipped = false;
      return;
    }
    const mode: 'lesson' | 'cumulative' = session.deckKey.endsWith(':cumulative') ? 'cumulative' : 'lesson';
    const entries = mode === 'cumulative' ? cumulativeEntries : lessonEntries;
    session = flashcardSession.restart(session.deckKey, entries, undefined, mode === 'cumulative');
    flipped = false;
  }
</script>

<div class="flashcard-deck">
  {#if !mounted}
    <p class="status">Lade …</p>
  {:else if total === 0}
    {#if allEntries.length > 0}
      <!-- Deep review only draws from cards already rated (#489). -->
      <p class="status">Du hast noch keine Karten geübt. Starte mit einem Level unter „Karteikarten“, dann erscheinen hier deine fälligen Wörter.</p>
    {:else}
      <p class="status">Für dieses Deck gibt es keine Karten.</p>
    {/if}
  {:else if finished}
    <div class="summary">
      <h2>Fertig! 🎉</h2>
      <p class="summary-count">{total} Karten wiederholt</p>
      <div class="summary-tally">
        <span class="tally-chip tally-again">{RATING_LABELS.again} {tally.again}</span>
        <span class="tally-chip tally-hard">{RATING_LABELS.hard} {tally.hard}</span>
        <span class="tally-chip tally-good">{RATING_LABELS.good} {tally.good}</span>
        <span class="tally-chip tally-easy">{RATING_LABELS.easy} {tally.easy}</span>
      </div>
      <button type="button" class="btn-restart" onclick={restart}>Nochmal</button>
    </div>
  {:else if session && currentCard}
    <p class="progress">{session.position + 1} / {total}</p>

    <button
      type="button"
      class="card"
      class:article-der={flipped && currentCard.face === 'article' && currentCard.entry.article === 'der'}
      class:article-die={flipped && currentCard.face === 'article' && currentCard.entry.article === 'die'}
      class:article-das={flipped && currentCard.face === 'article' && currentCard.entry.article === 'das'}
      onclick={() => (flipped = !flipped)}
    >
      {#if !flipped && currentCard.face === 'article'}
        <span class="card-label">Welcher Artikel?</span>
      {/if}
      <span class="card-text">{flipped ? back(currentCard) : front(currentCard)}</span>
      {#if flipped && currentCard.face !== 'article' && currentCard.entry.example}
        <span class="card-example">{currentCard.entry.example}</span>
      {/if}
    </button>

    {#if flipped}
      <div class="rating-buttons">
        <button type="button" class="btn-rate btn-again" onclick={() => rate('again')}>{RATING_LABELS.again}</button>
        <button type="button" class="btn-rate btn-hard" onclick={() => rate('hard')}>{RATING_LABELS.hard}</button>
        <button type="button" class="btn-rate btn-good" onclick={() => rate('good')}>{RATING_LABELS.good}</button>
        <button type="button" class="btn-rate btn-easy" onclick={() => rate('easy')}>{RATING_LABELS.easy}</button>
      </div>
    {:else}
      <p class="flip-hint">Klicke die Karte, um die Antwort zu sehen.</p>
    {/if}
  {/if}
</div>

<style>
  .flashcard-deck { display: flex; flex-direction: column; align-items: center; gap: 1rem; padding: 1rem 0 2rem; }
  .status { color: var(--text-subtle); }
  .progress { color: var(--text-subtle); font-size: 0.875rem; margin: 0; }

  .card {
    color: var(--text);
    width: 100%;
    max-width: 26rem;
    min-height: 10rem;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 0.5rem;
    padding: 1.5rem;
    border: 2px solid var(--border);
    border-radius: 12px;
    background: var(--surface);
    cursor: pointer;
    font: inherit;
    text-align: center;
    transition: border-color 0.15s, background 0.15s;
  }
  .card:hover { border-color: var(--brand-500); }
  .card-label { font-size: 0.8rem; color: var(--text-subtle); text-transform: uppercase; letter-spacing: 0.05em; }
  .card-text { font-size: 1.5rem; font-weight: 600; }
  .card-example { font-size: 0.9rem; color: var(--text-muted); font-style: italic; }

  .card.article-der { border-color: var(--brand-500); background: var(--brand-50); }
  .card.article-die { border-color: var(--err-border); background: var(--err-bg); }
  .card.article-das { border-color: var(--ok-border); background: var(--ok-bg); }

  .flip-hint { color: var(--text-subtle); font-size: 0.875rem; margin: 0; }

  .rating-buttons { display: flex; gap: 0.5rem; flex-wrap: wrap; justify-content: center; }
  .btn-rate {
    padding: 0.5rem 1rem;
    border-radius: 8px;
    border: 1.5px solid var(--border);
    background: var(--surface);
    font-weight: 600;
    cursor: pointer;
  }
  .btn-rate:hover { border-color: var(--brand-500); background: var(--brand-50); }
  .btn-again { color: var(--err-fg); }
  .btn-hard  { color: var(--warn-fg); }
  .btn-good  { color: var(--brand-600); }
  .btn-easy  { color: var(--ok-fg); }

  .summary { display: flex; flex-direction: column; align-items: center; gap: 0.75rem; text-align: center; }
  .summary-count { color: var(--text-muted); margin: 0; }
  .summary-tally { display: flex; gap: 0.5rem; flex-wrap: wrap; justify-content: center; }
  .tally-chip { padding: 0.25rem 0.6rem; border-radius: 999px; font-size: 0.8rem; font-weight: 600; background: var(--surface-3); }
  .tally-again { color: var(--err-fg); }
  .tally-hard  { color: var(--warn-fg); }
  .tally-good  { color: var(--brand-600); }
  .tally-easy  { color: var(--ok-fg); }

  .btn-restart {
    margin-top: 0.5rem;
    padding: 0.6rem 1.4rem;
    border-radius: 8px;
    border: none;
    background: var(--brand-600);
    color: var(--text-invert);
    font-weight: 600;
    cursor: pointer;
  }
  .btn-restart:hover { background: var(--brand-700); }
</style>
