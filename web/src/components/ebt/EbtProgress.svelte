<script lang="ts">
  // Einbürgerungstest dashboard: level/XP, streak + daily goal, coverage of the
  // learner's 310 questions, pass-chance estimate and badges. Read-only; the parent
  // computes the numbers so they refresh after every test.
  import { BADGES, type Coverage, type LevelInfo, type Readiness } from '@core/engine/einbuergerung-learn';
  import { DAILY_GOALS } from '@core/services/einbuergerung-service';

  let {
    level,
    streak,
    today,
    dailyGoal,
    coverage,
    readiness,
    recentOfficial,
    badges,
    onGoal,
  }: {
    level: LevelInfo;
    streak: number;
    today: number;
    dailyGoal: number;
    coverage: Coverage | null;
    readiness: Readiness | null;
    /** Scores of the latest (≤ 5) official simulations, newest last. */
    recentOfficial: number[];
    badges: Record<string, string>;
    onGoal: (goal: number) => void;
  } = $props();

  const goalPct = $derived(Math.min(100, Math.round((today / dailyGoal) * 100)));
  const earnedCount = $derived(BADGES.filter(b => badges[b.id]).length);
  const pct = (n: number, d: number) => (d === 0 ? 0 : (n / d) * 100);
  const avg = $derived(recentOfficial.length ? recentOfficial.reduce((a, b) => a + b, 0) / recentOfficial.length : 0);

  const verdict = $derived.by(() => {
    if (!readiness) return null;
    const p = readiness.passChance;
    if (p >= 0.99 && (coverage?.seen ?? 0) >= (coverage?.total ?? 1) * 0.8) return { text: 'Bereit für die Prüfung', tone: 'ok' };
    if (p >= 0.9) return { text: 'Fast bereit', tone: 'ok' };
    if (p >= 0.5) return { text: 'Auf gutem Weg', tone: 'warn' };
    return { text: 'Noch nicht bereit', tone: 'err' };
  });
  const fmtPct = (p: number) => (p >= 0.995 ? '> 99 %' : `${Math.round(p * 100)} %`);
  let showBadges = $state(false);
</script>

<section class="card progress" aria-label="Dein Fortschritt">
  <div class="top">
    <div class="level">
      <span class="lvl-icon" aria-hidden="true">{level.icon}</span>
      <div class="lvl-body">
        <p class="lvl-name">Stufe {level.level} · <strong>{level.name}</strong></p>
        <div class="meter" role="progressbar" aria-label="Fortschritt zur nächsten Stufe" aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(level.progress * 100)}>
          <span style:width={`${level.progress * 100}%`}></span>
        </div>
        <p class="sub">
          {level.xp} XP{#if level.next !== null} · noch {level.next - level.xp} bis zur nächsten Stufe{/if}
        </p>
      </div>
    </div>

    <div class="stat streak" class:alive={streak > 0} title="Tage in Folge geübt">
      <span class="big">🔥 {streak}</span>
      <span class="sub">{streak === 1 ? 'Tag' : 'Tage'} in Folge</span>
    </div>
  </div>

  <div class="goal">
    <div class="goal-head">
      <span>Tagesziel: <strong>{Math.min(today, dailyGoal)}/{dailyGoal}</strong> Fragen {#if today >= dailyGoal}✓{/if}</span>
      <span class="goal-chips" role="group" aria-label="Tagesziel wählen">
        {#each DAILY_GOALS as g}
          <button type="button" class="mini" class:active={g === dailyGoal} onclick={() => onGoal(g)}>{g}</button>
        {/each}
      </span>
    </div>
    <div class="meter goal-meter" class:done={today >= dailyGoal}><span style:width={`${goalPct}%`}></span></div>
  </div>

  {#if coverage}
    <div class="cov">
      <p class="row-label">
        Deine {coverage.total} Fragen
        <span class="sub">{coverage.seen} gesehen · {coverage.mastered} gemeistert · {coverage.total - coverage.seen} neu</span>
      </p>
      <div class="stack" aria-hidden="true">
        <span class="s-mastered" style:width={`${pct(coverage.mastered, coverage.total)}%`}></span>
        <span class="s-seen" style:width={`${pct(coverage.seen - coverage.mastered - coverage.shaky, coverage.total)}%`}></span>
        <span class="s-shaky" style:width={`${pct(coverage.shaky, coverage.total)}%`}></span>
      </div>
      <p class="legend">
        <span><i class="s-mastered"></i>gemeistert (an 2 Tagen richtig)</span>
        <span><i class="s-seen"></i>gelernt</span>
        <span><i class="s-shaky"></i>zuletzt falsch ({coverage.shaky})</span>
      </p>
    </div>
  {/if}

  {#if readiness && verdict}
    <div class="ready">
      {#if readiness.basedOn < 33}
        <p class="row-label">Bestehenschance <span class="sub">Beantworte mindestens 33 Fragen für eine Einschätzung ({readiness.basedOn}/33).</span></p>
      {:else}
        <p class="row-label">
          Bestehenschance <strong class={`tone-${verdict.tone}`}>{fmtPct(readiness.passChance)}</strong>
          <span class={`pill tone-${verdict.tone}`}>{verdict.text}</span>
        </p>
        <p class="sub">
          Erwartet: ca. {Math.round(readiness.expected)} von 33 richtig (nötig: 17).
          {#if recentOfficial.length > 0}
            Ø letzte {recentOfficial.length} {recentOfficial.length === 1 ? 'Simulation' : 'Simulationen'}: {avg.toFixed(1).replace('.', ',')}/33.
          {/if}
          Geschätzt aus deinen bisherigen Antworten; neue Fragen zählen vorsichtig.
        </p>
      {/if}
    </div>
  {/if}

  <div class="badges">
    <button type="button" class="badges-toggle" aria-expanded={showBadges} onclick={() => (showBadges = !showBadges)}>
      Abzeichen: {earnedCount} von {BADGES.length}
      <span class="b-preview" aria-hidden="true">
        {#each BADGES.filter(b => badges[b.id]).slice(-6) as b}{b.icon}{/each}
      </span>
      <span class="chev" aria-hidden="true">{showBadges ? '▴' : '▾'}</span>
    </button>
    {#if showBadges}
      <ul class="badge-grid">
        {#each BADGES as b}
          <li class:earned={!!badges[b.id]}>
            <span class="b-icon" aria-hidden="true">{b.icon}</span>
            <span class="b-text"><strong>{b.name}</strong><span class="sub">{b.how}</span></span>
          </li>
        {/each}
      </ul>
    {/if}
  </div>
</section>

<style>
  .progress { padding: var(--space-5) var(--space-6); display: flex; flex-direction: column; gap: var(--space-4); }
  @media (max-width: 600px) { .progress { padding: var(--space-4); } }
  .sub { font-size: var(--text-sm); color: var(--text-muted); font-weight: 400; }
  .top { display: flex; gap: var(--space-4); align-items: center; }
  .level { flex: 1; display: flex; gap: var(--space-3); align-items: center; min-width: 0; }
  .lvl-icon { font-size: 2rem; line-height: 1; }
  .lvl-body { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 0.3rem; }
  .lvl-name { margin: 0; color: var(--text); }
  .lvl-body .sub { margin: 0; }
  .meter { height: 8px; background: var(--surface-3); border-radius: var(--radius-pill); overflow: hidden; }
  .meter span { display: block; height: 100%; background: var(--brand-500); border-radius: inherit; transition: width var(--transition); }
  .goal-meter.done span { background: var(--ok-border); }
  .stat { display: flex; flex-direction: column; align-items: center; padding: 0.4rem 0.8rem; border-radius: var(--radius); background: var(--surface-2); min-width: 5.5rem; }
  .big { font-size: var(--text-xl); font-weight: 750; font-variant-numeric: tabular-nums; color: var(--text-faint); }
  .streak.alive .big { color: var(--warn-fg); }
  .stat .sub { font-size: var(--text-xs); }

  .goal { display: flex; flex-direction: column; gap: 0.4rem; }
  .goal-head { display: flex; justify-content: space-between; align-items: center; gap: var(--space-3); flex-wrap: wrap; font-size: var(--text-sm); color: var(--text); }
  .goal-chips { display: flex; gap: 0.3rem; }
  .mini {
    font: inherit; font-size: var(--text-xs); padding: 0.1rem 0.55rem; border-radius: var(--radius-pill); cursor: pointer;
    border: 1px solid var(--border-strong); background: var(--surface); color: var(--text-muted);
  }
  .mini.active { background: var(--brand-600); border-color: var(--brand-600); color: var(--text-invert); }

  .row-label { margin: 0; display: flex; flex-wrap: wrap; gap: 0.25rem 0.6rem; align-items: baseline; font-weight: 650; color: var(--text); }
  .cov, .ready { display: flex; flex-direction: column; gap: 0.4rem; }
  .ready .sub { margin: 0; }
  .stack { display: flex; height: 10px; border-radius: var(--radius-pill); overflow: hidden; background: var(--surface-3); }
  .stack span { height: 100%; }
  .s-mastered { background: var(--ok-border); }
  .s-seen { background: var(--brand-300); }
  .s-shaky { background: var(--err-border); }
  .legend { margin: 0; display: flex; flex-wrap: wrap; gap: 0.2rem var(--space-4); font-size: var(--text-xs); color: var(--text-muted); }
  .legend i { display: inline-block; width: 0.6rem; height: 0.6rem; border-radius: 2px; margin-right: 0.3rem; vertical-align: baseline; }
  .tone-ok { color: var(--ok-fg); }
  .tone-warn { color: var(--warn-fg); }
  .tone-err { color: var(--err-fg); }
  .pill { font-size: var(--text-xs); font-weight: 700; padding: 0.1rem 0.55rem; border-radius: var(--radius-pill); }
  .pill.tone-ok { background: var(--ok-bg); }
  .pill.tone-warn { background: var(--warn-bg); }
  .pill.tone-err { background: var(--err-bg); }

  .badges-toggle {
    width: 100%; display: flex; align-items: center; gap: var(--space-3); font: inherit; font-weight: 650; cursor: pointer;
    background: none; border: 0; border-top: 1px solid var(--border); padding: var(--space-3) 0 0; color: var(--text); text-align: left;
  }
  .b-preview { flex: 1; letter-spacing: 0.1em; overflow: hidden; white-space: nowrap; }
  .chev { color: var(--text-faint); }
  .badge-grid { list-style: none; margin: var(--space-3) 0 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(13rem, 1fr)); gap: var(--space-2); }
  .badge-grid li { display: flex; gap: var(--space-2); align-items: center; padding: 0.45rem 0.6rem; border-radius: var(--radius); border: 1px solid var(--border); opacity: 0.55; }
  .badge-grid li .b-icon { filter: grayscale(1); }
  .badge-grid li.earned { opacity: 1; border-color: var(--ok-border); background: var(--ok-bg); }
  .badge-grid li.earned .b-icon { filter: none; }
  .b-icon { font-size: 1.4rem; }
  .b-text { display: flex; flex-direction: column; font-size: var(--text-sm); min-width: 0; }
  .b-text .sub { font-size: var(--text-xs); }
</style>
