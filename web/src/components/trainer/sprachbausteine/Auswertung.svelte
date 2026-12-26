<script lang="ts">
  // One graded text: the letter with corrections, then every gap with its rule.
  import { explanationHtml } from '@core/content/einbuergerung';
  import { SKILLS, countRight, inGap, isRight, segments, type Part, type SbText } from '@core/engine/trainers/sprachbausteine';

  let { text, part }: { text: SbText; part: Part } = $props();

  const paragraphs = $derived(segments(text.body));
</script>

<section class="card panel">
  <h3>Teil {text.teil}: {text.title} <span class="score">{countRight(text, part.answers)}/{text.gaps.length}</span></h3>

  <div class="letter" lang="de">
    {#each paragraphs as p, k (k)}
      <p>{#each p as s, j (j)}{#if 'text' in s}{s.text}{:else}{@const ok = isRight(text, part.answers, s.gap)}{@const a = part.answers[s.gap] ?? null}<span class="gap" class:ok><small>{s.gap + 1}</small>{#if !ok && a !== null}<s>{inGap(text, s.gap, a)}</s>{/if}<strong>{inGap(text, s.gap, text.gaps[s.gap]!.answer)}</strong></span>{s.after}{/if}{/each}</p>
    {/each}
  </div>

  <ol class="gaps">
    {#each text.gaps as g, i (i)}
      {@const ok = isRight(text, part.answers, i)}
      <li class:ok>
        <span class="mark" aria-hidden="true">{ok ? '✓' : '✗'}</span>
        <div>
          <span class="sr">{ok ? 'Richtig.' : 'Falsch.'}</span>
          {i + 1}. <strong>{g.answer}</strong>{#if !ok}<span class="muted">{part.answers[i] ? ` statt „${part.answers[i]}“` : ' (leer gelassen)'}</span>{/if}
          <span class="skill">{SKILLS[g.skill]}</span>
          <!-- eslint-disable-next-line svelte/no-at-html-tags -- explanationHtml escapes everything first -->
          <span class="why">{@html explanationHtml(g.why)}</span>
        </div>
      </li>
    {/each}
  </ol>
</section>

<style>
  .panel { padding: var(--space-5); display: flex; flex-direction: column; gap: var(--space-4); margin-bottom: var(--space-5); }
  @media (max-width: 600px) { .panel { padding: var(--space-4); } }
  h3 { margin: 0; font-size: var(--text-lg); display: flex; justify-content: space-between; gap: var(--space-3); }
  .score { font-variant-numeric: tabular-nums; }
  .letter { line-height: 1.9; max-width: 68ch; }
  .letter p { margin: 0 0 var(--space-3); white-space: pre-line; }
  .gap { padding: 0.05rem 0.35rem; border-radius: var(--radius-sm); background: var(--err-bg); color: var(--err-fg); }
  .gap.ok { background: var(--ok-bg); color: var(--ok-fg); }
  .gap small { margin-right: 0.25rem; font-size: var(--text-xs); }
  .gap strong { color: var(--ok-fg); }
  .gap s { margin-right: 0.35rem; }
  .gaps { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: var(--space-3); }
  .gaps li { display: grid; grid-template-columns: 1.2rem 1fr; gap: var(--space-2); }
  .mark { color: var(--err-fg); font-weight: 700; }
  .ok .mark { color: var(--ok-fg); }
  .muted { color: var(--text-muted); }
  .skill { margin-left: 0.4rem; padding: 0.05rem 0.5rem; border-radius: var(--radius-pill); background: var(--surface-3); color: var(--text-muted); font-size: var(--text-xs); white-space: nowrap; }
  .why { display: block; color: var(--text-muted); font-size: var(--text-sm); }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
</style>
