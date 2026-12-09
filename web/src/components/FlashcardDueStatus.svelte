<script lang="ts">
  import { onMount } from 'svelte';
  import { flashcardSession } from '@core/index';

  // "Fälliges wiederholen" entry on /flashcards/ (#489). The deep-review deck only
  // draws from cards the learner has already rated, so for a new learner it is
  // empty: show the due count, and only make it the primary action when something
  // is actually due. `dedupKeys` are word-identity strings for all course vocab.
  let { dedupKeys, base = '' }: { dedupKeys: string[]; base?: string } = $props();

  let mounted = $state(false);
  let reviewed = $state(0);
  let due = $state(0);

  onMount(() => {
    ({ reviewed, due } = flashcardSession.deepReviewCounts(dedupKeys));
    mounted = true;
  });

  const href = $derived(`${base}/flashcards/review/`);
</script>

<div class="due-status" aria-live="polite">
  {#if !mounted}
    <span class="btn btn-secondary placeholder" aria-hidden="true">Fälliges wiederholen</span>
  {:else if due > 0}
    <a class="btn btn-primary" {href}>
      Fälliges wiederholen ({due}) →
    </a>
  {:else if reviewed > 0}
    <a class="btn btn-secondary" {href}>Trotzdem wiederholen</a>
    <span class="note">Heute ist nichts fällig.</span>
  {:else}
    <span class="note">Noch keine Karten geübt — wähle unten ein Level, um anzufangen.</span>
  {/if}
</div>

<style>
  .due-status { display: inline-flex; flex-wrap: wrap; align-items: center; gap: var(--space-3); }
  .placeholder { visibility: hidden; }
  .note { color: var(--text-muted); font-size: var(--text-sm); }
</style>
