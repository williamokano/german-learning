<script lang="ts">
  // One text while it is being worked on: the letter with its gaps, and a bar at the bottom
  // with the words for the gap that is active. Works the same with mouse, thumb and keyboard.
  import { tick } from 'svelte';
  import { choices, inGap, nextEmpty, place, segments, type Part, type SbText } from '@core/engine/trainers/sprachbausteine';

  let { text, part, onChange }: {
    text: SbText;
    part: Part;
    onChange: (answers: (string | null)[]) => void;
  } = $props();

  let active = $state(0);
  let letter: HTMLDivElement | undefined = $state();

  const paragraphs = $derived(segments(text.body));
  const options = $derived(choices(text, active, part.attempt));
  const label = (i: number) => String.fromCharCode(97 + i);

  async function go(i: number): Promise<void> {
    active = i;
    await tick();
    letter?.querySelector(`[data-gap="${i}"]`)?.scrollIntoView({ block: 'center' });
  }

  function choose(word: string): void {
    const answers = place(text, part.answers, active, word);
    onChange(answers);
    const next = answers[active] === null ? null : nextEmpty(answers, active);
    if (next !== null) void go(next);
  }

  const step = (by: number) => void go((active + by + text.gaps.length) % text.gaps.length);

  function onKey(e: KeyboardEvent): void {
    if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
    if (e.key === 'ArrowRight') step(1);
    else if (e.key === 'ArrowLeft') step(-1);
    else {
      const o = e.key.length === 1 ? options[e.key.toLowerCase().charCodeAt(0) - 97] : undefined;
      if (o === undefined) return;
      choose(o);
    }
    e.preventDefault();
  }
</script>

<svelte:window onkeydown={onKey} />

<div class="letter" lang="de" bind:this={letter}>
  {#each paragraphs as p, k (k)}
    <p>{#each p as s, j (j)}{#if 'text' in s}{s.text}{:else}{@const a = part.answers[s.gap] ?? null}<span class="nowrap"><button
      type="button" class="gap" class:filled={a !== null} class:active={s.gap === active} data-gap={s.gap}
      aria-current={s.gap === active ? 'true' : undefined}
      aria-label={`Lücke ${s.gap + 1}: ${a ?? 'leer'}`}
      onclick={() => go(s.gap)}><small>{s.gap + 1}</small>{a === null ? '' : inGap(text, s.gap, a)}</button>{s.after}</span>{/if}{/each}</p>
  {/each}
</div>

<div class="dock">
  <div class="dock-head">
    <button type="button" class="btn btn-ghost btn-sm" aria-label="Vorige Lücke" onclick={() => step(-1)}>←</button>
    <span role="status">Lücke {active + 1}</span>
    <button type="button" class="btn btn-ghost btn-sm" aria-label="Nächste Lücke" onclick={() => step(1)}>→</button>
  </div>
  <div class="words" class:bank={text.teil === 2} role="group" aria-label={text.teil === 2 ? 'Wörter zur Wahl' : `Möglichkeiten für Lücke ${active + 1}`}>
    {#each options as o, i (i)}
      {@const at = text.teil === 2 ? part.answers.indexOf(o) : -1}
      <button type="button" class="word" aria-pressed={part.answers[active] === o} class:used={at >= 0 && at !== active} onclick={() => choose(o)}>
        <small aria-hidden="true">{label(i)}</small>{o}{#if at >= 0 && at !== active}<span class="sr">{` (steht in Lücke ${at + 1})`}</span>{/if}
      </button>
    {/each}
  </div>
</div>

<style>
  .letter { line-height: 2.1; font-size: var(--text-md); max-width: 68ch; }
  .letter p { margin: 0 0 var(--space-3); white-space: pre-line; }
  .nowrap { white-space: nowrap; }
  .gap {
    min-width: 5.5rem; padding: 0.1rem 0.5rem; font: inherit; line-height: 1.5; text-align: center; cursor: pointer; vertical-align: baseline;
    color: var(--text); background: var(--surface-2); border: 1.5px solid var(--border-input); border-radius: var(--radius-sm);
  }
  .gap small { margin-right: 0.35rem; font-size: var(--text-xs); color: var(--text-muted); }
  .gap:hover { border-color: var(--brand-400); }
  .gap.filled { font-weight: 600; background: var(--brand-50); border-color: var(--brand-300); }
  .gap.active { border-color: var(--brand-600); box-shadow: 0 0 0 2px var(--focus-ring); }

  .dock {
    position: sticky; bottom: 0; z-index: 5; display: flex; flex-direction: column; gap: var(--space-2);
    margin-inline: calc(-1 * var(--space-3)); padding: var(--space-2) var(--space-3) var(--space-3);
    background: var(--surface); border-top: 1px solid var(--border-strong);
  }
  .dock-head { display: flex; justify-content: space-between; align-items: center; font-weight: 600; font-size: var(--text-sm); }
  .words { display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--space-2); }
  .words.bank { display: flex; flex-wrap: wrap; gap: 0.4rem; }
  .word {
    min-height: 2.75rem; padding: 0.3rem 0.6rem; font: inherit; cursor: pointer; overflow-wrap: anywhere;
    color: var(--text); background: var(--surface); border: 1.5px solid var(--border-strong); border-radius: var(--radius);
  }
  .bank .word { min-height: 2.4rem; }
  .word small { margin-right: 0.35rem; color: var(--text-muted); font-size: var(--text-xs); }
  .word:hover { border-color: var(--brand-400); background: var(--surface-hover); }
  .word[aria-pressed='true'] { font-weight: 600; background: var(--brand-50); border-color: var(--brand-600); }
  .word.used { color: var(--text-faint); background: var(--surface-3); border-style: dashed; text-decoration: line-through; }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  @media (max-width: 600px) {
    .bank .word { padding: 0.2rem 0.45rem; font-size: var(--text-base); }
    .gap { min-width: 4.5rem; }
  }
</style>
