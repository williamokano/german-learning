<script lang="ts">
  // One card, asked step by step. A wrong step is corrected and the next one goes on from
  // the right answer, so a single slip doesn't spoil the rest.
  import { onDestroy, tick } from 'svelte';
  import { explanationHtml } from '@core/content/einbuergerung';
  import { englishHelpDefault } from '@core/services/english-help';
  import { plain, type TrainerCard } from '@core/engine/trainer';
  import type { StepResult } from '@core/services/trainer-service';
  import { canSpeak, speak, stopSpeaking } from '../ebt/speech';

  let { card, stepNames, typed, progress, onAnswered, onNext, onQuit }: {
    card: TrainerCard;
    stepNames: Record<string, string>;
    typed: boolean;
    progress: string;
    /** Called once, when the last step is answered. */
    onAnswered: (results: StepResult[]) => void;
    onNext: () => void;
    onQuit: () => void;
  } = $props();

  const steps = $derived(card.steps);

  let results: (StepResult & { given: string })[] = $state([]);
  let text = $state('');
  let input: HTMLInputElement | undefined = $state();
  let question: HTMLParagraphElement | undefined = $state();
  let nextBtn: HTMLButtonElement | undefined = $state();

  const current = $derived(steps[results.length]);
  const finished = $derived(results.length === steps.length);
  const allOk = $derived(results.every(r => r.ok));
  const typing = $derived(typed && !!current?.accept);
  /** Sentence → safe HTML: escaped, `**x**` bold, runs of `_` as gaps. */
  const sentenceHtml = (text: string) =>
    explanationHtml(text).replace(/_{3,}/g, m => `<span class="gap" style="width:${(m.length * 0.85).toFixed(1)}rem" role="img" aria-label="Lücke"></span>`);
  const enDefault = $derived(englishHelpDefault(card.level) ? 'on' : 'off');

  async function give(given: string): Promise<void> {
    if (!current) return;
    const ok = typing ? current.accept!(given) : given === current.answer;
    results.push({ kind: current.kind, ok, given });
    if (results.length === steps.length) onAnswered(results.map(({ kind, ok: o }) => ({ kind, ok: o })));
    await tick();
    if (finished) nextBtn?.focus();
    else if (typing) input?.focus();
    else question?.focus(); // the clicked option is gone; keep Tab next to the new ones
  }

  function submit(e: SubmitEvent): void {
    e.preventDefault();
    if (text.trim()) void give(text.trim());
  }

  function onKey(e: KeyboardEvent): void {
    if (e.metaKey || e.ctrlKey || e.altKey || e.repeat || !current || typing) return;
    const o = current.options[Number(e.key) - 1];
    if (o) { e.preventDefault(); void give(o); }
  }

  onDestroy(stopSpeaking);
</script>

<svelte:window onkeydown={onKey} />

<section class="card panel">
  <div class="head">
    <span class="count">{progress}</span>
    <button type="button" class="btn btn-ghost btn-sm" onclick={onQuit}>Beenden</button>
  </div>

  {#if card.label}<p class="word">{card.label}{#if card.labelEn}<span class="en-help" lang="en" data-en-default={enDefault}>{` ${card.labelEn}`}</span>{/if}</p>{/if}

  <!-- eslint-disable-next-line svelte/no-at-html-tags -- explanationHtml escapes everything first -->
  <p class="sentence" class:solved={finished} class:bad={finished && !allOk}>{@html sentenceHtml(finished ? card.solved : card.prompts[results.length]!)}</p>
  {#if card.enAlways}
    <p class="en" lang="en">{card.en}</p>
  {:else}
    <p class="en en-help" lang="en" data-en-default={enDefault}>{card.en}</p>
  {/if}

  {#if results.length > 0}
    <ol class="log">
      {#each results as r, i (i)}
        <li class:ok={r.ok}>
          <span class="mark" aria-hidden="true">{r.ok ? '✓' : '✗'}</span>
          <div>
            <span class="sr">{r.ok ? 'Richtig.' : 'Falsch.'}</span>
            {stepNames[r.kind]}: <strong>{steps[i]!.answer}</strong>{#if !r.ok}<span class="given">{` statt „${r.given}“`}</span>{/if}
            <!-- eslint-disable-next-line svelte/no-at-html-tags -- explanationHtml escapes everything first -->
            <span class="why">{@html explanationHtml(steps[i]!.why)}</span>
          </div>
        </li>
      {/each}
    </ol>
  {/if}

  {#if current}
    <div class="ask">
      <p class="q" role="status" tabindex="-1" bind:this={question}>
        {current.question}
        {#if current.hint}<span class="base">{current.hint}</span>{/if}
      </p>
      {#if typing}
        <form onsubmit={submit}>
          <!-- svelte-ignore a11y_autofocus -->
          <input bind:this={input} bind:value={text} autofocus={steps.length === 1} aria-label="Form eingeben" autocomplete="off" autocapitalize="off" spellcheck="false" lang="de" />
          <button type="submit" class="btn btn-primary" disabled={!text.trim()}>Prüfen</button>
        </form>
      {:else}
        <div class="opts">
          {#each current.options as o, n (o)}
            <button type="button" class="opt" onclick={() => give(o)}><span class="key" aria-hidden="true">{n + 1}</span>{o}</button>
          {/each}
        </div>
      {/if}
    </div>
  {:else}
    {#if card.note}<p class="note"><strong>Merke:</strong> {card.note}</p>{/if}
    <div class="actions">
      <button bind:this={nextBtn} type="button" class="btn btn-primary" onclick={onNext}>Weiter →</button>
      {#if canSpeak()}
        <button type="button" class="btn btn-secondary" onclick={() => speak([plain(card.solved)])}>Anhören</button>
      {/if}
    </div>
  {/if}
</section>

<style>
  .panel { padding: var(--space-5); display: flex; flex-direction: column; gap: var(--space-4); }
  @media (max-width: 600px) { .panel { padding: var(--space-4); } }
  p { margin: 0; }
  .head { display: flex; justify-content: space-between; align-items: center; }
  .count { font-size: var(--text-sm); color: var(--text-muted); font-variant-numeric: tabular-nums; }
  .word { font-weight: 650; color: var(--info-fg); }
  .word span { font-weight: 400; font-style: italic; color: var(--text-muted); font-size: var(--text-sm); margin-left: var(--space-1); }
  .sentence { font-size: var(--text-xl); line-height: 1.6; color: var(--text); }
  .sentence :global(.gap) { display: inline-block; border-bottom: 2.5px solid var(--brand-400); }
  .solved :global(strong) { padding: 0 0.25rem; border-radius: var(--radius-sm); background: var(--ok-bg); color: var(--ok-fg); }
  .solved.bad :global(strong) { background: var(--warn-bg); color: var(--warn-fg); }
  .en { font-style: italic; color: var(--text-muted); font-size: var(--text-sm); }
  .log { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--space-2); }
  .log li { display: flex; gap: var(--space-2); padding: var(--space-2) var(--space-3); border-radius: var(--radius); background: var(--err-bg); border: 1px solid var(--err-border); }
  .log li.ok { background: var(--ok-bg); border-color: var(--ok-border); }
  .mark { font-weight: 700; color: var(--err-fg); }
  .ok .mark { color: var(--ok-fg); }
  .why { display: block; font-size: var(--text-sm); color: var(--text-muted); }
  .given { color: var(--err-fg); }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  .ask { display: flex; flex-direction: column; gap: var(--space-3); }
  .q { font-weight: 650; }
  .q:focus { outline: none; }
  .base { font-weight: 500; color: var(--text-muted); margin-left: var(--space-2); }
  .opts { display: grid; grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr)); gap: var(--space-2); }
  .opt {
    display: flex; gap: var(--space-2); align-items: center; min-height: 2.9rem; font: inherit; font-size: var(--text-md); text-align: left; cursor: pointer;
    padding: 0.5rem 0.8rem; border-radius: var(--radius); border: 1.5px solid var(--border-strong); background: var(--surface); color: var(--text);
  }
  .opt:hover { border-color: var(--brand-400); background: var(--surface-hover); }
  .key { flex-shrink: 0; display: grid; place-items: center; width: 1.4rem; height: 1.4rem; border-radius: 50%; font-size: var(--text-xs); font-weight: 700; background: var(--surface-3); color: var(--text-muted); }
  form { display: flex; flex-wrap: wrap; gap: var(--space-2); }
  input { flex: 1 1 12rem; min-width: 0; font: inherit; font-size: var(--text-lg); padding: 0.5rem 0.8rem; border-radius: var(--radius); border: 1.5px solid var(--border-input); background: var(--surface); color: var(--text); }
  .note { padding: var(--space-3) var(--space-4); border-radius: var(--radius); background: var(--info-bg); border: 1px solid var(--info-border); font-size: var(--text-sm); }
  .actions { display: flex; flex-wrap: wrap; gap: var(--space-3); }
</style>
