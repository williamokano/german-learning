<script lang="ts">
  // "Meine Wörter" — the glossary words saved from the Einbürgerungstest, as a
  // regular flashcard deck (same cards, ratings and SM-2 schedule as course vocab).
  import { onMount } from 'svelte';
  import { einbuergerung } from '@core/index';
  import type { VocabEntryType } from '@core/content/vocab';
  import type { SavedWord } from '@core/services/einbuergerung-service';
  import FlashcardDeck from '../FlashcardDeck.svelte';

  let { base }: { base: string } = $props();

  let words: SavedWord[] = $state([]);
  let loaded = $state(false);
  let editing = $state(false);
  /** Snapshot at load: removing a word mid-session mustn't reshuffle the deck under the learner. */
  let entries: VocabEntryType[] = $state([]);

  onMount(() => {
    words = einbuergerung.words();
    entries = words.map(toEntry);
    loaded = true;
  });

  /** Saved word → vocab entry the flashcard layer understands. */
  const toEntry = (w: SavedWord): VocabEntryType => ({
    de: w.de,
    article: w.article,
    plural: null,
    en: w.en,
    pos: w.article ? 'noun' : 'other',
    tags: ['einbuergerung'],
    core: false,
    needsReview: false,
  });

  function remove(w: SavedWord): void {
    einbuergerung.removeWord(w.de, w.article);
    words = einbuergerung.words();
  }
</script>

{#if loaded}
  {#if words.length === 0}
    <section class="card empty">
      <p>Noch keine Wörter gespeichert.</p>
      <p class="hint">
        Im <a href={`${base}/einbuergerungstest/`}>Einbürgerungstest</a> ein unterstrichenes Wort antippen und
        „☆ Karteikarte“ wählen — es landet hier und wird wie alle Karteikarten nach Lernkurve wiederholt.
      </p>
    </section>
  {:else}
    <FlashcardDeck lessonEntries={entries} deckLessonId="einbuergerung" />

    <section class="card words">
      <div class="head">
        <h2>Gespeicherte Wörter ({words.length})</h2>
        <button type="button" class="btn btn-ghost btn-sm" onclick={() => (editing = !editing)}>{editing ? 'Fertig' : 'Bearbeiten'}</button>
      </div>
      <ul>
        {#each words as w (w.de + w.article)}
          <li>
            <span><strong lang="de">{w.article ? `${w.article} ` : ''}{w.de}</strong> <span class="en" lang="en">{w.en}</span></span>
            {#if editing}<button type="button" class="btn btn-ghost btn-sm" onclick={() => remove(w)}>Entfernen</button>{/if}
          </li>
        {/each}
      </ul>
      {#if editing}<p class="hint">Entfernte Wörter verschwinden ab der nächsten Runde aus dem Stapel.</p>{/if}
    </section>
  {/if}
{/if}

<style>
  .empty, .words { padding: var(--space-5) var(--space-6); display: flex; flex-direction: column; gap: var(--space-3); }
  @media (max-width: 600px) { .empty, .words { padding: var(--space-4); } }
  .empty p { margin: 0; }
  .hint { color: var(--text-muted); font-size: var(--text-sm); }
  .words { margin-top: var(--space-5); }
  .head { display: flex; justify-content: space-between; align-items: center; gap: var(--space-3); }
  .head h2 { margin: 0; font-size: var(--text-lg); }
  ul { list-style: none; margin: 0; padding: 0; }
  li { display: flex; justify-content: space-between; align-items: center; gap: var(--space-3); padding: 0.4rem 0; border-top: 1px solid var(--border); }
  .en { color: var(--text-muted); font-size: var(--text-sm); }
</style>
