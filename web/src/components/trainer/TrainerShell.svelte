<script lang="ts" generics="P extends TrainerPattern">
  // Shared shell of all step trainers: home (what's due, weak spot, modes, settings), practice
  // round, result. A trainer is a thin wrapper that passes its patterns and `buildCard`.
  import { onMount, type Snippet } from 'svelte';
  import { TRAINER_GOALS, type StepResult, type StepTallies, type TrainerPrefs, type TrainerService } from '@core/services/trainer-service';
  import { shuffle } from '@core/content/flashcards';
  import { explanationHtml } from '@core/content/einbuergerung';
  import { boxOf, coverage, pickEndless, streak as streakOf, type DayLog, type QuestionStat } from '@core/engine/einbuergerung-learn';
  import {
    SESSION_SIZE, TRAINER_LEVELS, buildSession, upToLevel,
    type TrainerCard, type TrainerLevel, type TrainerMode, type TrainerPattern,
  } from '@core/engine/trainer';
  import { isoDate } from '@core/engine/sm2';
  import StepCard from './StepCard.svelte';

  let { service, patterns, modes, stepNames, buildCard, sheetDesc = 'Alle Regeln zum Nachschlagen', sheet }: {
    service: TrainerService;
    patterns: P[];
    /** Besides the built-in daily round ("alle", everything mixed). */
    modes: TrainerMode<P>[];
    /** Skill names for "Wo hakt es?", keyed by step kind, in display order. */
    stepNames: Record<string, string>;
    /** `seen` counts earlier answers of this pattern — use it to rotate sentences. `mode` is the mode id. */
    buildCard: (p: P, seen: number, mode: string) => TrainerCard;
    sheetDesc?: string;
    /** Spickzettel; gets the Karteikasten state and a function that goes back. */
    sheet?: Snippet<[Record<string, QuestionStat>, () => void]>;
  } = $props();

  type Phase = 'home' | 'run' | 'done' | 'sheet';
  interface Done { card: TrainerCard; ok: boolean }

  const DAILY: TrainerMode<P> = { id: 'alle', title: 'Heute üben', desc: '' };
  /** Wrong patterns come back after this many other sentences. */
  const RETRY_GAP = 4;
  /** …but at most this often per round, so hard ones don't crowd out the rest. */
  const MAX_RETRIES = 2;

  const byId = $derived(new Map(patterns.map(p => [p.id, p])));

  let ready = $state(false);
  let phase: Phase = $state('home');
  let mode: TrainerMode<P> = $state.raw(DAILY);
  let prefs: TrainerPrefs = $state({ level: 'B1', input: 'choice', dailyGoal: 20 });
  let stats: Record<string, QuestionStat> = $state({});
  let days: Record<string, DayLog> = $state({});
  let steps: StepTallies | null = $state(null);

  let queue: string[] = $state([]);
  let card: TrainerCard | null = $state.raw(null);
  let cardNo = $state(0);
  let done: Done[] = $state([]);
  let recent: string[] = [];

  function refresh(): void {
    prefs = service.prefs();
    stats = service.stats();
    days = service.days();
    steps = service.steps();
  }
  onMount(() => { refresh(); ready = true; });

  function setPref(p: Partial<TrainerPrefs>): void {
    service.setPrefs(p);
    prefs = service.prefs();
  }

  const pool = $derived(upToLevel(patterns, prefs.level));
  const cov = $derived(coverage(pool.map(p => p.id), stats));
  const today = $derived(days[isoDate(new Date())]?.answered ?? 0);
  const streak = $derived(streakOf(days));
  const tallies = $derived(
    Object.keys(stepNames).map(k => [k, steps?.[k] ?? { right: 0, total: 0 }] as const).filter(([, t]) => t.total > 0),
  );
  const pct = (t: { right: number; total: number }) => Math.round((t.right / t.total) * 100);
  const weakest = $derived.by(() => {
    const enough = tallies.filter(([, t]) => t.total >= 10 && t.right < t.total);
    return enough.length ? enough.reduce((a, b) => (pct(b[1]) < pct(a[1]) ? b : a))[0] : null;
  });

  /** Patterns a mode draws from at the chosen level; all levels if that leaves nothing. */
  function poolOf(m: TrainerMode<P>): P[] {
    const all = m.filter ? patterns.filter(m.filter) : patterns;
    const some = upToLevel(all, prefs.level);
    return some.length > 0 ? some : all;
  }

  function start(m: TrainerMode<P>): void {
    mode = m;
    done = [];
    recent = [];
    const from = poolOf(m);
    if (m.endless) queue = [];
    else {
      queue = m.schedule === false ? [] : buildSession(from, stats);
      // Everything seen and nothing due: practise anyway instead of an empty round.
      if (queue.length === 0) queue = shuffle(from.map(p => p.id)).slice(0, SESSION_SIZE);
    }
    phase = 'run';
    advance();
  }

  function advance(): void {
    const id = mode.endless ? pickEndless(poolOf(mode).map(p => p.id), stats, recent) : queue[0];
    if (!id) { finish(); return; }
    if (!mode.endless) queue = queue.slice(1);
    recent.push(id);
    // Unscheduled practice doesn't count as seen, so it takes a random sentence.
    const seen = mode.schedule === false ? Math.floor(Math.random() * 1000) : (stats[id]?.seen ?? 0);
    card = buildCard(byId.get(id)!, seen, mode.id);
    cardNo++;
    window.scrollTo({ top: 0 });
  }

  function answered(results: StepResult[]): void {
    if (!card) return;
    const id = card.patternId;
    service.answer(id, results, { schedule: mode.schedule !== false });
    done.push({ card, ok: results.every(r => r.ok) });
    refresh();
    // Back in the queue until it leaves box 0 (two right in a row) or the retries are used up.
    const shown = done.filter(d => d.card.patternId === id).length;
    if (mode.schedule !== false && !mode.endless && boxOf(stats[id]!) === 0 && shown <= MAX_RETRIES) {
      const at = Math.min(RETRY_GAP, queue.length);
      queue = [...queue.slice(0, at), id, ...queue.slice(at)];
    }
  }

  function finish(): void {
    card = null;
    phase = done.length > 0 ? 'done' : 'home';
    window.scrollTo({ top: 0 });
  }

  /** Whether any step of this trainer can be typed at all. */
  const canType = $derived(patterns.some(p => buildCard(p, 0, DAILY.id).steps.some(s => s.accept)));

  const missed = $derived([...new Map(done.filter(d => !d.ok).map(d => [d.card.patternId, d])).values()]);
</script>

{#if !ready}
  <p class="muted" role="status">Wird geladen …</p>

{:else if phase === 'home'}
  <section class="card panel">
    <div class="today">
      <div>
        <h2>Heute üben</h2>
        <p class="muted">
          {#if cov.due > 0}{cov.due} {cov.due === 1 ? 'Muster ist' : 'Muster sind'} fällig.{:else if cov.seen > 0}Nichts fällig, Zeit für Neues.{:else}Los geht’s mit den ersten Mustern.{/if}
          Runde mit {SESSION_SIZE} Sätzen, Fehler kommen wieder.
        </p>
      </div>
      <button type="button" class="btn btn-primary" onclick={() => start(DAILY)}>Runde starten</button>
    </div>

    <dl class="nums">
      <div><dt>Heute</dt><dd>{today}<small>/{prefs.dailyGoal}</small></dd></div>
      <div><dt>Serie</dt><dd>{streak} <small>{streak === 1 ? 'Tag' : 'Tage'}</small></dd></div>
      <div><dt>Gesehen</dt><dd>{cov.seen}<small>/{cov.total}</small></dd></div>
      <div><dt>Gelernt</dt><dd>{cov.mastered}</dd></div>
    </dl>

    {#if tallies.length > 0}
      <div class="skills">
        <h3>Wo hakt es?</h3>
        {#each tallies as [kind, t] (kind)}
          <div class="skill" class:weak={kind === weakest}>
            <span>{stepNames[kind]}</span>
            <span class="track" aria-hidden="true"><span style:width={`${pct(t)}%`}></span></span>
            <span class="pct">{pct(t)} %</span>
          </div>
        {/each}
        {#if weakest}<p class="muted">Am meisten Fehler machst du bei: <strong>{stepNames[weakest]}</strong>.</p>{/if}
      </div>
    {/if}
  </section>

  <h2 class="section">Gezielt üben</h2>
  <ul class="modes">
    {#each modes as m (m.id)}
      <li><button type="button" class="mode" onclick={() => start(m)}><strong>{m.title}</strong><span>{m.desc}</span></button></li>
    {/each}
    {#if sheet}<li><button type="button" class="mode sheet" onclick={() => (phase = 'sheet')}><strong>Spickzettel</strong><span>{sheetDesc}</span></button></li>{/if}
  </ul>

  <section class="card panel settings">
    <h2>Einstellungen</h2>
    <label>Niveau
      <select value={prefs.level} onchange={e => setPref({ level: e.currentTarget.value as TrainerLevel })}>
        {#each TRAINER_LEVELS as l (l)}<option value={l}>bis {l}</option>{/each}
      </select>
    </label>
    {#if canType}<label>Letzter Schritt
      <select value={prefs.input} onchange={e => setPref({ input: e.currentTarget.value as TrainerPrefs['input'] })}>
        <option value="choice">Form auswählen</option>
        <option value="type">Form tippen (schwerer)</option>
      </select>
    </label>{/if}
    <label>Tagesziel
      <select value={String(prefs.dailyGoal)} onchange={e => setPref({ dailyGoal: Number(e.currentTarget.value) })}>
        {#each TRAINER_GOALS as g (g)}<option value={String(g)}>{g} Sätze</option>{/each}
      </select>
    </label>
  </section>

{:else if phase === 'run' && card}
  {#key cardNo}
    <StepCard
      {card}
      {stepNames}
      typed={prefs.input === 'type'}
      progress={mode.endless ? `${done.length} geübt` : `noch ${queue.length + 1}`}
      onAnswered={answered}
      onNext={advance}
      onQuit={finish}
    />
  {/key}

{:else if phase === 'done'}
  <section class="card panel">
    <h2>{missed.length === 0 ? 'Fehlerfrei!' : `${done.filter(d => d.ok).length} von ${done.length} Sätzen ganz richtig`}</h2>
    <p class="muted">Heute: {today} von {prefs.dailyGoal} Sätzen{today >= prefs.dailyGoal ? '. Tagesziel erreicht!' : '.'}</p>
    {#if missed.length > 0}
      <h3>Noch mal ansehen</h3>
      <ul class="missed">
        {#each missed as d (d.card.patternId)}
          <!-- eslint-disable-next-line svelte/no-at-html-tags -- explanationHtml escapes everything first -->
          <li>{d.card.summary}<span>{@html explanationHtml(d.card.solved)}</span></li>
        {/each}
      </ul>
    {/if}
    <div class="actions">
      <button type="button" class="btn btn-primary" onclick={() => start(mode)}>Noch eine Runde</button>
      <button type="button" class="btn btn-secondary" onclick={() => (phase = 'home')}>Zur Übersicht</button>
    </div>
  </section>

{:else if phase === 'sheet'}
  {@render sheet?.(stats, () => (phase = 'home'))}
{/if}

<style>
  .panel { padding: var(--space-5); display: flex; flex-direction: column; gap: var(--space-4); }
  @media (max-width: 600px) { .panel { padding: var(--space-4); } }
  h2 { margin: 0; font-size: var(--text-lg); }
  h3 { margin: 0; font-size: var(--text-md); }
  .section { margin: var(--space-6) 0 var(--space-3); }
  .muted { margin: 0; color: var(--text-muted); font-size: var(--text-sm); }
  .today { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: var(--space-4); }
  .today > div { flex: 1 1 16rem; }
  .nums { margin: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(6rem, 1fr)); gap: var(--space-3); }
  .nums dt { font-size: var(--text-sm); color: var(--text-muted); }
  .nums dd { margin: 0; font-size: var(--text-xl); font-weight: 700; font-variant-numeric: tabular-nums; }
  .nums small { font-size: var(--text-sm); font-weight: 500; color: var(--text-muted); }
  .skills { display: flex; flex-direction: column; gap: var(--space-2); }
  .skill { display: grid; grid-template-columns: 10rem 1fr 3.2rem; gap: var(--space-3); align-items: center; font-size: var(--text-sm); }
  @media (max-width: 600px) { .skill { grid-template-columns: 8.5rem 1fr 3.2rem; } }
  .track { height: 6px; border-radius: var(--radius-pill); background: var(--surface-3); overflow: hidden; }
  .track span { display: block; height: 100%; background: var(--brand-500); }
  .weak .track span { background: var(--accent-amber); }
  .pct { text-align: right; font-variant-numeric: tabular-nums; }
  .modes { list-style: none; margin: 0 0 var(--space-6); padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(15rem, 1fr)); gap: var(--space-3); }
  .mode {
    width: 100%; height: 100%; display: flex; flex-direction: column; gap: 0.2rem; text-align: left; cursor: pointer; font: inherit;
    padding: var(--space-3) var(--space-4); border-radius: var(--radius); border: 1.5px solid var(--border-strong); background: var(--surface); color: var(--text);
  }
  .mode:hover { border-color: var(--brand-400); background: var(--surface-hover); }
  .mode span { font-size: var(--text-sm); color: var(--text-muted); }
  .mode.sheet { border-style: dashed; }
  .settings { flex-flow: row wrap; }
  .settings h2 { flex-basis: 100%; }
  .settings label { flex: 1 1 10rem; display: flex; flex-direction: column; gap: var(--space-1); font-size: var(--text-sm); color: var(--text-muted); }
  .settings select { font: inherit; font-size: var(--text-md); padding: 0.45rem 0.6rem; border-radius: var(--radius); border: 1.5px solid var(--border-input); background: var(--surface); color: var(--text); }
  .missed { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: var(--space-2); }
  .missed li { padding: var(--space-2) var(--space-3); border-radius: var(--radius); background: var(--surface-2); }
  .missed span { display: block; color: var(--text-muted); font-size: var(--text-sm); }
  .actions { display: flex; flex-wrap: wrap; gap: var(--space-3); }
</style>
