<script lang="ts">
  // Sprachbausteine simulation: home, one text (Übung) or Teil 1 + Teil 2 with a clock
  // (Prüfung), result. A started run is saved after every answer and can be continued.
  import { onDestroy, onMount, tick } from 'svelte';
  import { createTrainerService, storage } from '@core/index';
  import { formatMMSS } from '@core/engine/exam-timer';
  import {
    EXAM_MINUTES, GAPS, PASS_PERCENT, REGISTERS, SKILLS, SprachbausteineStore, countRight, isRight, percent, pickNext,
    type Draft, type Part, type SbText, type Skill, type Teil, type TextLog,
  } from '@core/engine/trainers/sprachbausteine';
  import type { StepResult, StepTallies } from '@core/services/trainer-service';
  import Auswertung from './Auswertung.svelte';
  import Lueckentext from './Lueckentext.svelte';

  let { texts, base }: { texts: SbText[]; base: string } = $props();

  /** Counts right/wrong per skill and the daily log, like every other trainer. */
  const service = createTrainerService('sprachbausteine');
  const store = new SprachbausteineStore(storage);
  const TEILE: Teil[] = [1, 2];
  const LIMIT = EXAM_MINUTES * 60;

  let ready = $state(false);
  let phase: 'home' | 'run' | 'done' = $state('home');
  let log: Record<string, TextLog> = $state({});
  let steps: StepTallies = $state({});
  let draft: Draft | null = $state.raw(null);

  let mode: Draft['mode'] = $state('uebung');
  let parts: Part[] = $state.raw([]);
  let current = $state(0);
  let asking = $state(false);
  let timeUp = $state(false);
  let heading: HTMLHeadingElement | undefined = $state();

  // Clock: time from earlier visits plus the time since this one started.
  let before = 0;
  let since = 0;
  let elapsed = $state(0);
  let timer: ReturnType<typeof setInterval> | undefined;

  const textOf = (p: Part) => texts.find(t => t.id === p.id)!;
  const left = $derived(Math.max(0, LIMIT - elapsed));
  const open = $derived(parts.flatMap(p => p.answers).filter(a => a === null).length);
  const total = $derived(parts.length * GAPS);
  const right = $derived(parts.reduce((n, p) => n + countRight(textOf(p), p.answers), 0));
  const pct = $derived(percent(right, total));

  /** Lost points of this run per skill, most first. */
  const lost = $derived.by(() => {
    const wrong = parts.flatMap(p => textOf(p).gaps.filter((_, i) => !isRight(textOf(p), p.answers, i)).map(g => g.skill));
    return (Object.keys(SKILLS) as Skill[])
      .map(k => [k, wrong.filter(w => w === k).length] as const)
      .filter(([, n]) => n > 0)
      .sort((a, b) => b[1] - a[1]);
  });
  /** All attempts so far per skill, weakest first. */
  const tallies = $derived(
    (Object.keys(SKILLS) as Skill[])
      .flatMap(k => (steps[k]?.total ? [{ skill: k, pct: percent(steps[k].right, steps[k].total), total: steps[k].total }] : []))
      .sort((a, b) => a.pct - b.pct),
  );
  /** Named only after enough gaps, so that one slip isn't called a weakness. */
  const weakest = $derived(tallies.find(t => t.total >= 10 && t.pct < 100)?.skill);
  const TRAINER_FOR: Partial<Record<Skill, { path: string; name: string }>> = {
    praeposition: { path: 'praepositionen', name: 'Präpositionen' },
    konnektor: { path: 'trainer/konnektoren', name: 'Konnektoren' },
    artikel: { path: 'trainer/deklination', name: 'Deklination' },
    pronomen: { path: 'trainer/deklination', name: 'Deklination' },
    verbform: { path: 'trainer/verbformen', name: 'Konjunktiv II & Passiv' },
  };
  const linkFor = (s: Skill) => {
    const { path, name } = TRAINER_FOR[s] ?? { path: 'trainer', name: 'alle Trainer' };
    return { href: `${base}/${path}/`, name };
  };

  function refresh(): void {
    log = store.log();
    steps = service.steps();
    draft = store.draft(texts);
  }

  function save(): void {
    if (phase === 'run') store.saveDraft({ mode, parts, elapsedSec: elapsed });
  }

  function tickClock(): void {
    elapsed = before + Math.floor((Date.now() - since) / 1000);
    if (mode === 'pruefung' && elapsed >= LIMIT) grade(true);
    else if (elapsed % 5 === 0) save();
  }

  function stopClock(): void {
    clearInterval(timer);
    timer = undefined;
  }

  async function run(d: Draft): Promise<void> {
    stopClock();
    ({ mode, parts } = d);
    current = 0;
    asking = false;
    timeUp = false;
    before = elapsed = d.elapsedSec;
    since = Date.now();
    phase = 'run';
    save();
    timer = setInterval(tickClock, 1000);
    await showTop();
  }

  async function showTop(): Promise<void> {
    await tick();
    window.scrollTo({ top: 0 });
    heading?.focus({ preventScroll: true });
  }

  const fresh = (t: SbText): Part => ({ id: t.id, attempt: log[t.id]?.attempts ?? 0, answers: t.gaps.map(() => null) });
  const practise = (t: SbText | undefined) => t && void run({ mode: 'uebung', parts: [fresh(t)], elapsedSec: 0 });
  const ofTeil = (teil: Teil) => texts.filter(t => t.teil === teil);

  /** One B1 text of each Teil; the A2 texts are only for getting started. */
  function startExam(): void {
    const picks = TEILE.map(teil => pickNext(ofTeil(teil).filter(t => t.level === 'B1'), log)!);
    void run({ mode: 'pruefung', parts: picks.map(fresh), elapsedSec: 0 });
  }

  function change(answers: (string | null)[]): void {
    parts = parts.map((p, i) => (i === current ? { ...p, answers } : p));
    asking = false;
    save();
  }

  function submit(): void {
    if (open > 0 && !asking) asking = true;
    else grade();
  }

  function grade(expired = false): void {
    if (phase !== 'run') return;
    stopClock();
    timeUp = expired;
    phase = 'done';
    store.clearDraft();
    for (const p of parts) {
      const t = textOf(p);
      store.record(p.id, countRight(t, p.answers));
      const results: StepResult[] = t.gaps.map((g, i) => ({ kind: g.skill, ok: isRight(t, p.answers, i) }));
      service.answer(p.id, results, { schedule: false });
    }
    refresh();
    void showTop();
  }

  async function goHome(): Promise<void> {
    save();
    stopClock();
    phase = 'home';
    refresh();
    await tick();
    window.scrollTo({ top: 0 });
  }

  function discard(): void {
    store.clearDraft();
    draft = null;
  }

  onMount(() => { refresh(); ready = true; });
  onDestroy(() => { save(); stopClock(); });
</script>

<svelte:window onpagehide={save} />

{#if !ready}
  <p class="muted" role="status">Wird geladen …</p>

{:else if phase === 'home'}
  {#if draft}
    <section class="card panel resume">
      <h2>Angefangen: {draft.parts.map(p => textOf(p).title).join(' + ')}</h2>
      <p class="muted">
        {draft.parts.flatMap(p => p.answers).filter(a => a !== null).length} von {draft.parts.length * GAPS} Lücken gefüllt{draft.mode === 'pruefung' ? `, noch ${formatMMSS(Math.max(0, LIMIT - draft.elapsedSec))} Minuten` : ''}.
        Wenn du etwas Neues startest, wird dieser Stand gelöscht.
      </p>
      <div class="actions">
        <button type="button" class="btn btn-primary" onclick={() => draft && run(draft)}>Weitermachen</button>
        <button type="button" class="btn btn-ghost" onclick={discard}>Verwerfen</button>
      </div>
    </section>
  {/if}

  <h2 class="section">Übung</h2>
  <p class="muted">Ohne Uhr. Du bekommst zuerst Texte, die du noch nicht oder lange nicht gemacht hast.</p>
  <ul class="modes">
    <li><button type="button" class="mode" onclick={() => practise(pickNext(ofTeil(1), log))}><strong>Teil 1</strong><span>10 Lücken, je 3 Möglichkeiten</span></button></li>
    <li><button type="button" class="mode" onclick={() => practise(pickNext(ofTeil(2), log))}><strong>Teil 2</strong><span>10 Lücken, 15 Wörter, 5 bleiben übrig</span></button></li>
  </ul>

  <h2 class="section">Prüfung</h2>
  <ul class="modes">
    <li><button type="button" class="mode" onclick={startExam}><strong>Teil 1 + Teil 2</strong><span>20 Lücken in {EXAM_MINUTES} Minuten</span></button></li>
  </ul>
  <p class="muted">
    Die {EXAM_MINUTES} Minuten sind eine Empfehlung: telc gibt 90 Minuten für Leseverstehen und Sprachbausteine zusammen.
    Zum Bestehen brauchst du dort 60 Prozent, das ist hier dein Richtwert.
  </p>

  {#if tallies.length > 0}
    <section class="card panel skills">
      <h2>Wo hakt es?</h2>
      {#each tallies as t (t.skill)}
        <div class="skill">
          <span>{SKILLS[t.skill]}</span>
          <span class="track" aria-hidden="true"><span style:width={`${t.pct}%`}></span></span>
          <span class="pct">{t.pct} %</span>
        </div>
      {/each}
      {#if weakest}
        {@const link = linkFor(weakest)}
        <p class="muted">Am unsichersten bist du bei: <strong>{SKILLS[weakest]}</strong>. <a href={link.href}>{link.name}</a></p>
      {/if}
    </section>
  {/if}

  <h2 class="section">Alle Texte</h2>
  {#each TEILE as teil (teil)}
    <h3>Teil {teil}</h3>
    <ul class="texts">
      {#each ofTeil(teil) as t (t.id)}
        {@const l = log[t.id]}
        <li><button type="button" onclick={() => practise(t)}>
          <span><strong>{t.title}</strong><span class="muted">{t.level}, {REGISTERS[t.register]}</span></span>
          <span class="best">{#if l}{l.best}/{GAPS}<span class="muted">{l.attempts}-mal gemacht</span>{:else}<span class="muted">neu</span>{/if}</span>
        </button></li>
      {/each}
    </ul>
  {/each}

{:else if phase === 'run'}
  {@const part = parts[current]!}
  {@const text = textOf(part)}
  <section class="card panel run">
    <div class="head">
      <h2 tabindex="-1" bind:this={heading}>Teil {text.teil}: {text.title}</h2>
      {#if mode === 'pruefung'}<span class="clock" class:low={left <= 120} role="timer" aria-label="Restzeit">{formatMMSS(left)}</span>{/if}
      <button type="button" class="btn btn-ghost btn-sm" onclick={goHome}>Pause</button>
    </div>
    <p class="muted">
      {text.teil === 1 ? 'Tippe auf eine Lücke und wähle a, b oder c.' : 'Tippe auf eine Lücke, dann auf ein Wort. Jedes Wort passt höchstens einmal, fünf bleiben übrig.'}
      <span class="keys">Tastatur: Buchstabe wählt, Pfeiltasten wechseln die Lücke.</span>
    </p>

    {#key part.id}<Lueckentext {text} {part} onChange={change} />{/key}

    <div class="actions">
      {#if parts.length > 1}
        <button type="button" class="btn btn-secondary" onclick={() => { current = 1 - current; void showTop(); }}>
          {current === 0 ? 'Weiter zu Teil 2' : 'Zurück zu Teil 1'}
        </button>
      {/if}
      <button type="button" class="btn btn-primary" onclick={submit}>{asking ? 'Trotzdem auswerten' : 'Auswerten'}</button>
      <span class="muted" role="status">{asking ? `Noch ${open} ${open === 1 ? 'Lücke ist' : 'Lücken sind'} leer.` : `${total - open} von ${total} gefüllt`}</span>
    </div>
  </section>

{:else}
  <section class="card panel">
    <h2 tabindex="-1" bind:this={heading}>{right} von {total} richtig ({pct} %)</h2>
    {#if timeUp}<p>Die Zeit ist um, deshalb wurde automatisch ausgewertet.</p>{/if}
    <p class="muted">
      {pct >= PASS_PERCENT ? `Über dem Richtwert von ${PASS_PERCENT} %.` : `Unter dem Richtwert von ${PASS_PERCENT} %.`}
      {#if mode === 'pruefung'}Zeit: {formatMMSS(Math.min(elapsed, LIMIT))} Minuten.{/if}
    </p>
    {#if lost.length > 0}
      <h3>Das hat Punkte gekostet</h3>
      <ul class="lost">
        {#each lost as [skill, n] (skill)}
          <li><strong>{SKILLS[skill]}</strong>: {n} Fehler</li>
        {/each}
      </ul>
      <p class="muted">
        Gezielt üben:
        {#each [...new Map(lost.map(([s]) => [linkFor(s).href, linkFor(s)])).values()] as link, i (link.href)}{i > 0 ? ', ' : ''}<a href={link.href}>{link.name}</a>{/each}
      </p>
    {/if}
    <div class="actions">
      <button type="button" class="btn btn-primary" onclick={() => (mode === 'pruefung' ? startExam() : practise(pickNext(ofTeil(textOf(parts[0]!).teil), log)))}>
        {mode === 'pruefung' ? 'Neue Prüfung' : 'Nächster Text'}
      </button>
      {#if mode === 'uebung'}<button type="button" class="btn btn-secondary" onclick={() => practise(textOf(parts[0]!))}>Diesen Text noch mal</button>{/if}
      <button type="button" class="btn btn-ghost" onclick={goHome}>Zur Übersicht</button>
    </div>
  </section>
  {#each parts as p (p.id)}<Auswertung text={textOf(p)} part={p} />{/each}
{/if}

<style>
  .panel { padding: var(--space-5); display: flex; flex-direction: column; gap: var(--space-4); margin-bottom: var(--space-5); }
  @media (max-width: 600px) { .panel { padding: var(--space-4); } }
  h2 { margin: 0; font-size: var(--text-lg); }
  h2:focus { outline: none; }
  h3 { margin: 0; font-size: var(--text-md); }
  .section { margin: var(--space-6) 0 var(--space-2); }
  .muted { margin: 0; color: var(--text-muted); font-size: var(--text-sm); }
  .resume { border-color: var(--brand-400); }
  .actions { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-3); }
  .modes { list-style: none; margin: var(--space-3) 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(15rem, 1fr)); gap: var(--space-3); }
  .mode {
    width: 100%; height: 100%; display: flex; flex-direction: column; gap: 0.2rem; text-align: left; cursor: pointer; font: inherit;
    padding: var(--space-3) var(--space-4); border-radius: var(--radius); border: 1.5px solid var(--border-strong); background: var(--surface); color: var(--text);
  }
  .mode:hover { border-color: var(--brand-400); background: var(--surface-hover); }
  .mode span { font-size: var(--text-sm); color: var(--text-muted); }
  .skills { margin-top: var(--space-6); gap: var(--space-2); }
  .skill { display: grid; grid-template-columns: 10rem 1fr 3.2rem; gap: var(--space-3); align-items: center; font-size: var(--text-sm); }
  @media (max-width: 600px) { .skill { grid-template-columns: 8.5rem 1fr 3.2rem; } }
  .track { height: 6px; border-radius: var(--radius-pill); background: var(--surface-3); overflow: hidden; }
  .track span { display: block; height: 100%; background: var(--brand-500); }
  .pct { text-align: right; font-variant-numeric: tabular-nums; }
  .texts { list-style: none; margin: var(--space-2) 0 var(--space-5); padding: 0; border-top: 1px solid var(--border); }
  .texts button {
    width: 100%; display: flex; justify-content: space-between; gap: var(--space-3); padding: var(--space-3) var(--space-2); text-align: left; cursor: pointer;
    font: inherit; color: var(--text); background: none; border: 0; border-bottom: 1px solid var(--border);
  }
  .texts button:hover { background: var(--surface-hover); }
  .texts .muted { display: block; }
  .best { flex: none; text-align: right; font-variant-numeric: tabular-nums; }
  .head { display: flex; align-items: center; gap: var(--space-3); }
  .head h2 { flex: 1; }
  .clock { font-weight: 700; font-variant-numeric: tabular-nums; }
  .clock.low { color: var(--err-fg); }
  .lost { margin: 0; padding-left: 1.2rem; }
  @media (hover: none) { .keys { display: none; } }
</style>
