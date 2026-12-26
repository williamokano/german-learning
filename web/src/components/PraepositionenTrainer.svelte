<script lang="ts">
  // Präpositionen trainer — home (what's due, weak spot, modes), practice round, result,
  // Spickzettel. The rules live in core/engine/praepositionen.ts.
  import { onMount } from 'svelte';
  import { praepositionen as service } from '@core/index';
  import { PRAEP_LEVELS, type PraepLevel, type PraepPattern, type PraepSentence } from '@core/content/praepositionen';
  import { shuffle } from '@core/content/flashcards';
  import { boxOf, coverage, pickEndless, streak as streakOf, type DayLog, type QuestionStat } from '@core/engine/einbuergerung-learn';
  import { SESSION_SIZE, STEP_NAME, buildSession, poolFor, sentenceFor, solvedSentence, type StepKind, type Track } from '@core/engine/praepositionen';
  import { PRAEP_GOALS, type PraepPrefs, type StepResult, type StepTallies } from '@core/services/praepositionen-service';
  import { isoDate } from '@core/engine/sm2';
  import StepQuestion from './praep/StepQuestion.svelte';
  import Spickzettel from './praep/Spickzettel.svelte';

  let { patterns }: { patterns: PraepPattern[] } = $props();

  type Mode = Track | 'form' | 'endlos';
  type Phase = 'home' | 'run' | 'done' | 'sheet';
  interface Card { pattern: PraepPattern; sentence: PraepSentence }
  interface Done extends Card { ok: boolean }

  const MODES: { id: Mode; title: string; desc: string }[] = [
    { id: 'verben', title: 'Verben & Co.', desc: 'warten auf, Angst vor, stolz auf' },
    { id: 'wechsel', title: 'Wo oder wohin?', desc: 'Wechselpräpositionen: liegen/legen, im/in den' },
    { id: 'fest', title: 'Feste Präpositionen', desc: 'mit, seit, für, ohne, wegen: immer derselbe Kasus' },
    { id: 'form', title: 'Nur Deklination', desc: 'Der Kasus steht da, du bildest die Form' },
    { id: 'endlos', title: 'Endlos', desc: 'Alles gemischt, bis du aufhörst' },
  ];
  /** Wrong patterns come back after this many other sentences. */
  const RETRY_GAP = 4;
  /** …but at most this often per round, so hard ones don't crowd out the rest. */
  const MAX_RETRIES = 2;

  const byId = $derived(new Map(patterns.map(p => [p.id, p])));

  let ready = $state(false);
  let phase: Phase = $state('home');
  let mode: Mode = $state('alle');
  let prefs: PraepPrefs = $state({ level: 'B1', input: 'choice', dailyGoal: 20 });
  let stats: Record<string, QuestionStat> = $state({});
  let days: Record<string, DayLog> = $state({});
  let steps: StepTallies | null = $state(null);

  let queue: string[] = $state([]);
  let card: Card | null = $state(null);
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

  function setPref(p: Partial<PraepPrefs>): void {
    service.setPrefs(p);
    prefs = service.prefs();
  }

  const pool = $derived(poolFor(patterns, 'alle', prefs.level));
  const cov = $derived(coverage(pool.map(p => p.id), stats));
  const today = $derived(days[isoDate(new Date())]?.answered ?? 0);
  const streak = $derived(streakOf(days));
  const tallies = $derived(
    steps ? (Object.entries(steps) as [StepKind, { right: number; total: number }][]).filter(([, t]) => t.total > 0) : [],
  );
  const pct = (t: { right: number; total: number }) => Math.round((t.right / t.total) * 100);
  const weakest = $derived.by(() => {
    const enough = tallies.filter(([, t]) => t.total >= 10 && t.right < t.total);
    return enough.length ? enough.reduce((a, b) => (pct(b[1]) < pct(a[1]) ? b : a))[0] : null;
  });

  function start(m: Mode): void {
    mode = m;
    done = [];
    recent = [];
    if (m === 'form') queue = shuffle(pool.map(p => p.id)).slice(0, SESSION_SIZE);
    else if (m === 'endlos') queue = [];
    else queue = buildSession(poolFor(patterns, m, prefs.level), stats);
    // Everything seen and nothing due: practise anyway instead of an empty round.
    if (m !== 'form' && m !== 'endlos' && queue.length === 0) {
      queue = shuffle(poolFor(patterns, m, prefs.level).map(p => p.id)).slice(0, SESSION_SIZE);
    }
    phase = 'run';
    advance();
  }

  function advance(): void {
    const id = mode === 'endlos' ? pickEndless(pool.map(p => p.id), stats, recent) : queue[0];
    if (!id) { finish(); return; }
    if (mode !== 'endlos') queue = queue.slice(1);
    recent.push(id);
    const pattern = byId.get(id)!;
    const sentence = mode === 'form'
      ? pattern.sentences[Math.floor(Math.random() * pattern.sentences.length)]!
      : sentenceFor(pattern, stats[id]);
    card = { pattern, sentence };
    cardNo++;
    window.scrollTo({ top: 0 });
  }

  function answered(results: StepResult[]): void {
    if (!card) return;
    const id = card.pattern.id;
    const ok = results.every(r => r.ok);
    service.answer(id, results, { schedule: mode !== 'form' });
    done.push({ ...card, ok });
    refresh();
    // Back in the queue until it leaves box 0 (two right in a row) or the retries are used up.
    const shown = done.filter(d => d.pattern.id === id).length;
    if (mode !== 'form' && mode !== 'endlos' && boxOf(stats[id]!) === 0 && shown <= MAX_RETRIES) {
      const at = Math.min(RETRY_GAP, queue.length);
      queue = [...queue.slice(0, at), id, ...queue.slice(at)];
    }
  }

  function finish(): void {
    card = null;
    phase = done.length > 0 ? 'done' : 'home';
    window.scrollTo({ top: 0 });
  }

  const missed = $derived([...new Map(done.filter(d => !d.ok).map(d => [d.pattern.id, d])).values()]);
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
      <button type="button" class="btn btn-primary" onclick={() => start('alle')}>Runde starten</button>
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
            <span>{STEP_NAME[kind]}</span>
            <span class="track" aria-hidden="true"><span style:width={`${pct(t)}%`}></span></span>
            <span class="pct">{pct(t)} %</span>
          </div>
        {/each}
        {#if weakest}<p class="muted">Am meisten Fehler machst du bei: <strong>{STEP_NAME[weakest]}</strong>.</p>{/if}
      </div>
    {/if}
  </section>

  <h2 class="section">Gezielt üben</h2>
  <ul class="modes">
    {#each MODES as m (m.id)}
      <li><button type="button" class="mode" onclick={() => start(m.id)}><strong>{m.title}</strong><span>{m.desc}</span></button></li>
    {/each}
    <li><button type="button" class="mode sheet" onclick={() => (phase = 'sheet')}><strong>Spickzettel</strong><span>Alle Regeln, Endungen und Verben zum Nachschlagen</span></button></li>
  </ul>

  <section class="card panel settings">
    <h2>Einstellungen</h2>
    <label>Niveau
      <select value={prefs.level} onchange={e => setPref({ level: e.currentTarget.value as PraepLevel })}>
        {#each PRAEP_LEVELS as l (l)}<option value={l}>bis {l}</option>{/each}
      </select>
    </label>
    <label>Letzter Schritt
      <select value={prefs.input} onchange={e => setPref({ input: e.currentTarget.value as PraepPrefs['input'] })}>
        <option value="choice">Form auswählen</option>
        <option value="type">Form tippen (schwerer)</option>
      </select>
    </label>
    <label>Tagesziel
      <select value={String(prefs.dailyGoal)} onchange={e => setPref({ dailyGoal: Number(e.currentTarget.value) })}>
        {#each PRAEP_GOALS as g (g)}<option value={String(g)}>{g} Sätze</option>{/each}
      </select>
    </label>
  </section>

{:else if phase === 'run' && card}
  {#key cardNo}
    <StepQuestion
      pattern={card.pattern}
      sentence={card.sentence}
      formOnly={mode === 'form'}
      typed={prefs.input === 'type'}
      progress={mode === 'endlos' ? `${done.length} geübt` : `noch ${queue.length + 1}`}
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
        {#each missed as d (d.pattern.id)}
          <li><strong>{d.pattern.word}{d.pattern.prep && d.pattern.kind !== 'fest' ? ` ${d.pattern.prep}` : ''}</strong> + {d.pattern.kasus === 'akk' ? 'Akkusativ' : d.pattern.kasus === 'dat' ? 'Dativ' : 'Genitiv'}<span>{solvedSentence(d.sentence, d.pattern.kasus)}</span></li>
        {/each}
      </ul>
    {/if}
    <div class="actions">
      <button type="button" class="btn btn-primary" onclick={() => start(mode)}>Noch eine Runde</button>
      <button type="button" class="btn btn-secondary" onclick={() => (phase = 'home')}>Zur Übersicht</button>
    </div>
  </section>

{:else if phase === 'sheet'}
  <Spickzettel {patterns} {stats} onExit={() => (phase = 'home')} />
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
