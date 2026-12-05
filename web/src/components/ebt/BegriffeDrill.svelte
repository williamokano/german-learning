<script lang="ts">
  // "Begriffe unterscheiden" — short drills on look-alike civic terms
  // (Bundestag/Bundesrat, Legislative/Exekutive/Judikative …) from begriffe.json.
  import { einbuergerung } from '@core/index';
  import { shuffle } from '@core/content/flashcards';
  import type { BegriffSet } from '@core/content/einbuergerung';
  import { XP } from '@core/engine/einbuergerung-learn';

  let { sets, onExit, onFinish }: { sets: BegriffSet[]; onExit: () => void; onFinish: () => void } = $props();

  type Phase = 'pick' | 'intro' | 'run' | 'done';
  let phase: Phase = $state('pick');
  let set: BegriffSet | null = $state(null);
  let order: BegriffSet['items'] = $state([]);
  let options: string[] = $state([]);
  let i = $state(0);
  let picked: string | null = $state(null);
  let correct = $state(0);
  let showEn = $state(false);
  let gained = $state(0);
  let perfect: string[] = $state(einbuergerung.game().perfectDrills);

  const item = $derived(order[i]);

  function open(s: BegriffSet): void {
    set = s;
    phase = 'intro';
    window.scrollTo({ top: 0 });
  }

  function start(): void {
    if (!set) return;
    order = shuffle(set.items);
    i = 0;
    correct = 0;
    loadItem();
    phase = 'run';
  }

  function loadItem(): void {
    picked = null;
    showEn = false;
    options = shuffle(set!.terms.map(t => t.de));
  }

  function choose(term: string): void {
    if (picked !== null || !item) return;
    picked = term;
    if (term === item.answer) correct++;
  }

  function next(): void {
    if (i < order.length - 1) { i++; loadItem(); return; }
    gained = einbuergerung.recordDrill({ setId: set!.id, total: order.length, correct });
    perfect = einbuergerung.game().perfectDrills;
    phase = 'done';
    onFinish();
  }

  function onKey(e: KeyboardEvent): void {
    if (phase !== 'run' || e.metaKey || e.ctrlKey || e.altKey) return;
    const n = '12345'.indexOf(e.key);
    if (n >= 0 && n < options.length) { choose(options[n]!); e.preventDefault(); }
    else if (e.key === 'Enter' && picked !== null) { next(); e.preventDefault(); }
  }
</script>

<svelte:window onkeydown={onKey} />

<section class="card panel">
  {#if phase === 'pick'}
    <div class="head">
      <h2>Begriffe unterscheiden</h2>
      <button type="button" class="btn btn-ghost btn-sm" onclick={onExit}>← Zurück</button>
    </div>
    <p class="hint">
      Viele falsche Antworten im Test sind verwechselte Begriffe. Jede Übung trainiert eine Gruppe ähnlicher Wörter.
    </p>
    <ul class="sets">
      {#each sets as s}
        <li>
          <button type="button" class="set" onclick={() => open(s)}>
            <span class="set-title">{s.title}{#if perfect.includes(s.id)} <span class="done-mark" title="fehlerfrei geschafft">✓</span>{/if}</span>
            <span class="set-en" lang="en">{s.titleEn}</span>
          </button>
        </li>
      {/each}
    </ul>

  {:else if phase === 'intro' && set}
    <div class="head">
      <h2>{set.title}</h2>
      <button type="button" class="btn btn-ghost btn-sm" onclick={() => (phase = 'pick')}>← Übersicht</button>
    </div>
    <p class="hint" lang="en">{set.titleEn} — read the terms first, then test yourself.</p>
    <dl class="terms">
      {#each set.terms as t}
        <div class="term-row">
          <dt><strong>{t.de}</strong> <span class="en" lang="en">{t.en}</span></dt>
          <dd>{t.defDe}<span class="en" lang="en">{t.defEn}</span></dd>
        </div>
      {/each}
    </dl>
    <div class="actions"><button type="button" class="btn btn-primary" onclick={start}>Los geht’s ({set.items.length} Fragen)</button></div>

  {:else if phase === 'run' && set && item}
    <div class="head">
      <span class="count">{set.title} · {i + 1}/{order.length}</span>
      <button type="button" class="btn btn-ghost btn-sm" onclick={() => (phase = 'pick')}>Abbrechen</button>
    </div>
    <div class="bar" aria-hidden="true"><span style:width={`${(i / order.length) * 100}%`}></span></div>
    <p class="prompt">{item.de}</p>
    <button type="button" class="en-toggle" aria-expanded={showEn} onclick={() => (showEn = !showEn)}>
      {showEn ? 'Englisch ausblenden' : 'Englisch'}
    </button>
    {#if showEn}<p class="prompt-en" lang="en">{item.en}</p>{/if}
    <div class="opts">
      {#each options as o, n}
        <button
          type="button"
          class="opt"
          class:correct={picked !== null && o === item.answer}
          class:wrong={picked === o && o !== item.answer}
          disabled={picked !== null}
          onclick={() => choose(o)}
        ><span class="key" aria-hidden="true">{n + 1}</span>{o}</button>
      {/each}
    </div>
    {#if picked !== null}
      {@const ans = set.terms.find(t => t.de === item.answer)}
      <p class="verdict" class:ok={picked === item.answer} role="status">
        {picked === item.answer ? `Richtig! +${XP.drillCorrect} XP` : `Leider falsch — richtig ist „${item.answer}“.`}
      </p>
      {#if ans}
        <p class="why"><strong>{ans.de}</strong>: {ans.defDe} <span class="en" lang="en">{ans.defEn}</span></p>
      {/if}
      <div class="actions"><button type="button" class="btn btn-primary" onclick={next}>{i < order.length - 1 ? 'Weiter →' : 'Ergebnis'}</button></div>
    {/if}

  {:else if phase === 'done' && set}
    <h2>{correct === order.length ? '🧩 Fehlerfrei!' : `${correct} von ${order.length} richtig`}</h2>
    <p class="hint">+{gained} XP · {set.title}</p>
    <div class="actions">
      <button type="button" class="btn btn-primary" onclick={start}>Nochmal</button>
      <button type="button" class="btn btn-secondary" onclick={() => (phase = 'pick')}>Andere Übung</button>
      <button type="button" class="btn btn-ghost" onclick={onExit}>Zurück zum Test</button>
    </div>
  {/if}
</section>

<style>
  .panel { padding: var(--space-6); display: flex; flex-direction: column; gap: var(--space-4); }
  @media (max-width: 600px) { .panel { padding: var(--space-4); } }
  .panel h2 { margin: 0; font-size: var(--text-lg); }
  .head { display: flex; justify-content: space-between; align-items: center; gap: var(--space-3); }
  .hint { margin: 0; color: var(--text-muted); font-size: var(--text-sm); }
  .sets { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(15rem, 1fr)); gap: var(--space-2); }
  .set {
    width: 100%; height: 100%; display: flex; flex-direction: column; gap: 0.15rem; text-align: left; cursor: pointer;
    font: inherit; padding: 0.6rem 0.8rem; border-radius: var(--radius); border: 1.5px solid var(--border-strong);
    background: var(--surface); color: var(--text);
  }
  .set:hover { border-color: var(--brand-400); background: var(--surface-hover); }
  .set-title { font-weight: 650; }
  .set-en { font-size: var(--text-sm); color: var(--text-muted); }
  .done-mark { color: var(--ok-fg); }
  .terms { margin: 0; display: flex; flex-direction: column; gap: var(--space-2); }
  .term-row { padding: 0.5rem 0.75rem; border-radius: var(--radius); background: var(--surface-2); }
  .term-row dt { margin: 0; }
  .term-row dd { margin: 0.15rem 0 0; font-size: var(--text-sm); color: var(--text); }
  .en { display: block; font-size: var(--text-sm); font-style: italic; color: var(--text-muted); }
  dt .en { display: inline; margin-left: 0.3rem; }
  .count { font-size: var(--text-sm); color: var(--text-faint); font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; }
  .bar { height: 4px; background: var(--surface-3); border-radius: var(--radius-pill); overflow: hidden; }
  .bar span { display: block; height: 100%; background: var(--brand-500); transition: width var(--transition); }
  .prompt { margin: 0; font-size: var(--text-lg); font-weight: 650; color: var(--text); }
  .prompt-en { margin: 0; font-style: italic; color: var(--text-muted); }
  .en-toggle {
    align-self: flex-start; font: inherit; font-size: var(--text-sm); cursor: pointer; padding: 0.2rem 0.7rem;
    border-radius: var(--radius-pill); border: 1.5px solid var(--border-strong); background: var(--surface); color: var(--text-muted);
  }
  .opts { display: grid; grid-template-columns: repeat(auto-fill, minmax(12rem, 1fr)); gap: var(--space-2); }
  .opt {
    display: flex; gap: var(--space-2); align-items: center; font: inherit; text-align: left; cursor: pointer;
    padding: 0.6rem 0.8rem; border-radius: var(--radius); border: 1.5px solid var(--border-strong); background: var(--surface); color: var(--text);
    overflow-wrap: anywhere;
  }
  .opt:hover:not(:disabled) { border-color: var(--brand-400); background: var(--surface-hover); }
  .opt:disabled { cursor: default; }
  .opt.correct { background: var(--ok-bg); border-color: var(--ok-border); color: var(--ok-fg); font-weight: 600; }
  .opt.wrong { background: var(--err-bg); border-color: var(--err-border); color: var(--err-fg); }
  .key { flex-shrink: 0; display: grid; place-items: center; width: 1.4rem; height: 1.4rem; border-radius: 50%; font-size: var(--text-xs); font-weight: 700; background: var(--surface-3); color: var(--text-muted); }
  .verdict { margin: 0; font-weight: 700; color: var(--err-fg); }
  .verdict.ok { color: var(--ok-fg); }
  .why { margin: 0; padding: var(--space-3) var(--space-4); border-radius: var(--radius); background: var(--info-bg); border: 1px solid var(--info-border); font-size: var(--text-sm); }
  .actions { display: flex; flex-wrap: wrap; gap: var(--space-3); }
</style>
