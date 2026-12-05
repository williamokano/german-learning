<script lang="ts">
  import { onMount } from 'svelte';
  import { einbuergerung } from '@core/index';
  import type { Attempt, ExamKind, FeedbackMode } from '@core/index';
  import {
    STATES,
    STATE_CODES,
    explanationHtml,
    isStateCode,
    segmentTerms,
    type EbtItem,
    type GlossaryEntry,
    type StateCode,
  } from '@core/content/einbuergerung';
  import {
    MAX_QUESTIONS,
    OFFICIAL,
    buildExam,
    buildRetry,
    composition,
    passMark,
    scoreExam,
    type ExamItem,
    type ExamResult,
  } from '@core/engine/einbuergerung';
  import { formatMMSS, remainingSeconds } from '@core/engine/exam-timer';

  let { questions, base }: { questions: EbtItem[]; base: string } = $props();

  const byId = $derived(new Map(questions.map(q => [q.id, q])));
  const imgSrc = (file: string) => `${base}/einbuergerungstest/${file}`;
  const LETTERS = ['A', 'B', 'C', 'D'];
  const PRESETS = [10, 20, 50, 100, MAX_QUESTIONS];

  // ── setup ────────────────────────────────────────────────────────────────
  let stateCode: StateCode | '' = $state('');
  let lengthMode: 'official' | 'custom' = $state('official');
  let customCount = $state(20);
  let feedback: FeedbackMode = $state('end');
  let history: Attempt[] = $state([]);
  let weakIds: string[] = $state([]);

  onMount(() => {
    const prefs = einbuergerung.prefs();
    if (prefs.state) stateCode = prefs.state;
    feedback = prefs.feedback;
    if (prefs.count === OFFICIAL.total) lengthMode = 'official';
    else { lengthMode = 'custom'; customCount = prefs.count; }
    refreshHistory();
  });

  function refreshHistory(): void {
    history = einbuergerung.history();
    weakIds = einbuergerung.weakIds();
  }

  const count = $derived(
    lengthMode === 'official' ? OFFICIAL.total : Math.max(1, Math.min(MAX_QUESTIONS, Math.floor(customCount) || 1)),
  );
  const split = $derived(composition(count));
  /** Weak questions that belong to the chosen Bundesland's test (general + own state). */
  const weakForState = $derived(
    weakIds.filter(id => {
      const q = byId.get(id);
      return q && (q.part === 'general' || q.state === stateCode);
    }),
  );
  const recent = $derived([...history].reverse().slice(0, 8));
  const officialRuns = $derived(history.filter(a => a.kind === 'official'));
  const officialPassed = $derived(officialRuns.filter(a => a.passed).length);

  // ── exam ─────────────────────────────────────────────────────────────────
  type Phase = 'setup' | 'exam' | 'result';
  let phase: Phase = $state('setup');
  let kind: ExamKind = $state('official');
  let items: ExamItem[] = $state([]);
  let answers: (number | null)[] = $state([]);
  let current = $state(0);
  let startedAt = $state(0);
  let now = $state(Date.now());
  let timer: ReturnType<typeof setInterval> | undefined;

  const timed = $derived(kind === 'official');
  const remaining = $derived(timed ? remainingSeconds(startedAt, OFFICIAL.minutes, now) : 0);
  const elapsed = $derived(Math.floor((now - startedAt) / 1000));
  const item = $derived(items[current]);
  const q = $derived(item ? byId.get(item.id) : undefined);
  const chosen = $derived(answers[current] ?? null);
  /** In practice mode an answered question is locked and shows the solution. */
  const revealed = $derived(feedback === 'instant' && chosen !== null);
  const answeredCount = $derived(answers.filter(a => a !== null).length);

  function begin(nextKind: ExamKind, nextItems: ExamItem[]): void {
    if (!isStateCode(stateCode) || nextItems.length === 0) return;
    einbuergerung.setPrefs({ state: stateCode, count, feedback });
    kind = nextKind;
    items = nextItems;
    answers = nextItems.map(() => null);
    jumpTo(0);
    startedAt = Date.now();
    now = startedAt;
    result = null;
    phase = 'exam';
    clearInterval(timer);
    timer = setInterval(() => {
      now = Date.now();
      if (timed && remaining <= 0) submit();
    }, 1000);
    scrollTop();
  }

  function startNew(): void {
    if (!isStateCode(stateCode)) return;
    begin(lengthMode === 'official' ? 'official' : 'custom', buildExam(questions, stateCode, count));
  }

  function startRetry(ids: string[]): void {
    begin('retry', buildRetry(questions, ids));
  }

  function choose(pos: number): void {
    if (!item || revealed) return;
    answers[current] = item.order[pos];
  }

  function go(delta: number): void {
    const next = current + delta;
    if (next >= 0 && next < items.length) { jumpTo(next); scrollTop(); }
  }

  function jumpTo(i: number): void {
    current = i;
    helpOpen = false;
    activeTerm = null;
  }

  // ── English help ─────────────────────────────────────────────────────────
  /** English translation of the current question + options, opened on demand. */
  let helpOpen = $state(false);
  /** The glossary word the learner tapped, scoped to its question. */
  let activeTerm: { qid: string; term: GlossaryEntry } | null = $state(null);

  function toggleTerm(qid: string, term: GlossaryEntry): void {
    activeTerm = activeTerm?.qid === qid && activeTerm.term.de === term.de ? null : { qid, term };
  }

  function requestSubmit(): void {
    const open = items.length - answeredCount;
    if (open > 0 && !confirm(`${open} ${open === 1 ? 'Frage ist' : 'Fragen sind'} noch offen. Trotzdem abgeben?`)) return;
    submit();
  }

  // ── result ───────────────────────────────────────────────────────────────
  let result: ExamResult | null = $state(null);
  let showAll = $state(false);

  function submit(): void {
    if (phase !== 'exam' || !isStateCode(stateCode)) return;
    clearInterval(timer);
    result = scoreExam(items, answers, byId);
    einbuergerung.record({
      state: stateCode,
      kind,
      askedIds: items.map(i => i.id),
      result,
      durationSec: (Date.now() - startedAt) / 1000,
    });
    refreshHistory();
    showAll = false;
    phase = 'result';
    scrollTop();
  }

  function backToSetup(): void {
    clearInterval(timer);
    phase = 'setup';
    scrollTop();
  }

  function scrollTop(): void {
    if (typeof window !== 'undefined') window.scrollTo({ top: 0 });
  }

  function onKey(e: KeyboardEvent): void {
    if (phase !== 'exam' || e.metaKey || e.ctrlKey || e.altKey) return;
    if ((e.target as HTMLElement | null)?.closest('input, select, textarea')) return;
    const n = '1234'.indexOf(e.key) >= 0 ? '1234'.indexOf(e.key) : 'abcd'.indexOf(e.key.toLowerCase());
    if (n >= 0 && e.key.length === 1) { choose(n); e.preventDefault(); }
    else if (e.key === 'ArrowRight' || (e.key === 'Enter' && chosen !== null)) {
      if (current < items.length - 1) go(1);
      else if (e.key === 'Enter') requestSubmit();
      e.preventDefault();
    } else if (e.key === 'ArrowLeft') { go(-1); e.preventDefault(); }
    else if (e.key.toLowerCase() === 'e' && q?.help) { helpOpen = !helpOpen; e.preventDefault(); }
  }

  const fmtDate = (iso: string) =>
    new Date(iso).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
  const KIND_LABEL: Record<ExamKind, string> = { official: 'Testsimulation', custom: 'Eigene Anzahl', retry: 'Wiederholung' };
</script>

<svelte:window onkeydown={onKey} />

{#snippet questionHead(question: EbtItem)}
  <p class="q-tag">
    {#if question.part === 'state' && question.state}
      Landesfrage · {STATES[question.state]}
    {:else}
      Allgemeine Frage
    {/if}
    <span class="q-num">Nr. {question.id}</span>
  </p>
  <p class="q-text">
    {#each segmentTerms(question.question, question.help?.glossary) as seg}
      {#if seg.term}
        {@const term = seg.term}
        <button
          type="button"
          class="term"
          class:on={activeTerm?.qid === question.id && activeTerm.term.de === term.de}
          onclick={() => toggleTerm(question.id, term)}
        >{seg.text}</button>
      {:else}{seg.text}{/if}
    {/each}
  </p>
  {#if activeTerm?.qid === question.id}
    {@render termCard(activeTerm.term)}
  {/if}
  {#if question.imageMode === 'stem' && question.images}
    <figure class="stem-fig">
      <img src={imgSrc(question.images[0])} alt="Abbildung zur Frage" loading="lazy" />
      {#if question.imageCredit}<figcaption>{question.imageCredit}</figcaption>{/if}
    </figure>
  {/if}
{/snippet}

{#snippet optionBody(question: EbtItem, original: number, pos: number, showEn: boolean)}
  <span class="letter" aria-hidden="true">{LETTERS[pos]}</span>
  {#if question.imageMode === 'options' && question.images}
    <img class="opt-img" src={imgSrc(question.images[original])} alt={`Bild ${LETTERS[pos]}`} loading="lazy" />
  {:else}
    <span class="opt-text">
      {question.options[original]}
      {#if showEn && question.help}<span class="opt-en" lang="en">{question.help.options[original]}</span>{/if}
    </span>
  {/if}
{/snippet}

{#snippet termCard(term: GlossaryEntry)}
  <p class="term-card" role="status">
    <strong lang="de">{term.de}</strong> = <span lang="en">{term.en}</span>
    {#if term.note}<span class="term-note">({term.note})</span>{/if}
  </p>
{/snippet}

{#snippet helpPanel(question: EbtItem)}
  {#if question.help}
    <div class="help" lang="en">
      <p class="help-q">{question.help.question}</p>
      {#if question.help.glossary.length > 0}
        <div class="help-words">
          <span class="help-label">Wörter:</span>
          {#each question.help.glossary as term}
            <button
              type="button"
              class="word-chip"
              class:on={activeTerm?.qid === question.id && activeTerm.term.de === term.de}
              lang="de"
              onclick={() => toggleTerm(question.id, term)}
            >{term.de}</button>
          {/each}
        </div>
      {/if}
    </div>
  {/if}
{/snippet}

{#snippet explain(question: EbtItem, chosen: number | null)}
  {#if question.help}
    <div class="explain" lang="en">
      {#if chosen !== null && chosen !== question.answer && question.imageMode !== 'options'}
        <p>
          You chose <em>“{question.help.options[chosen]}”</em> — the correct answer is
          <em>“{question.help.options[question.answer]}”</em>.
        </p>
      {/if}
      <p>{@html explanationHtml(question.help.explanation)}</p>
    </div>
  {/if}
{/snippet}

<div class="ebt">
  {#if phase === 'setup'}
    <section class="card panel">
      <h2>Test einrichten</h2>

      <label class="field">
        <span class="field-label">In welchem Bundesland wohnst du?</span>
        <select bind:value={stateCode}>
          <option value="" disabled>Bundesland wählen …</option>
          {#each STATE_CODES as code}
            <option value={code}>{STATES[code]}</option>
          {/each}
        </select>
        <span class="field-hint">Davon hängen die 3 Landesfragen ab (10 mögliche pro Bundesland).</span>
      </label>

      <fieldset class="field">
        <legend class="field-label">Wie viele Fragen?</legend>
        <label class="choice">
          <input type="radio" bind:group={lengthMode} value="official" />
          <span>
            <strong>Testsimulation — 33 Fragen</strong>
            <span class="choice-sub">30 allgemeine + 3 Landesfragen, 60 Minuten, bestanden ab 17 richtigen Antworten</span>
          </span>
        </label>
        <label class="choice">
          <input type="radio" bind:group={lengthMode} value="custom" />
          <span>
            <strong>Eigene Anzahl</strong>
            <span class="choice-sub">ohne Zeitlimit</span>
          </span>
        </label>
        {#if lengthMode === 'custom'}
          <div class="custom">
            <div class="chips">
              {#each PRESETS as p}
                <button type="button" class="chip" class:active={count === p} onclick={() => (customCount = p)}>
                  {p === MAX_QUESTIONS ? `Alle (${p})` : p}
                </button>
              {/each}
            </div>
            <label class="count-input">
              <span>Anzahl</span>
              <input type="number" min="1" max={MAX_QUESTIONS} bind:value={customCount} />
            </label>
            <p class="field-hint">
              {split.general} allgemeine + {split.state} {split.state === 1 ? 'Landesfrage' : 'Landesfragen'} ·
              bestanden ab {passMark(count)} von {count}
            </p>
          </div>
        {/if}
      </fieldset>

      <fieldset class="field">
        <legend class="field-label">Lösungen anzeigen</legend>
        <label class="choice">
          <input type="radio" bind:group={feedback} value="end" />
          <span><strong>Am Ende</strong> <span class="choice-sub">wie in der echten Prüfung</span></span>
        </label>
        <label class="choice">
          <input type="radio" bind:group={feedback} value="instant" />
          <span><strong>Nach jeder Frage</strong> <span class="choice-sub">Übungsmodus</span></span>
        </label>
      </fieldset>

      <div class="actions">
        <button type="button" class="btn btn-primary" disabled={!stateCode} onclick={startNew}>Test starten</button>
        {#if stateCode && weakForState.length > 0}
          <button type="button" class="btn btn-secondary" onclick={() => startRetry(weakForState)}>
            Schwache Fragen üben ({weakForState.length})
          </button>
        {/if}
      </div>
      {#if !stateCode}<p class="field-hint">Wähle zuerst dein Bundesland.</p>{/if}
    </section>

    {#if history.length > 0}
      <section class="card panel">
        <h2>Deine Ergebnisse</h2>
        {#if officialRuns.length > 0}
          <p class="summary">
            Testsimulationen: <strong>{officialPassed} von {officialRuns.length}</strong> bestanden
          </p>
        {/if}
        <ul class="history">
          {#each recent as a}
            <li>
              <span class="h-date">{fmtDate(a.at)}</span>
              <span class="h-kind">{KIND_LABEL[a.kind]} · {a.state}</span>
              <span class="h-score">{a.correct}/{a.total}</span>
              <span class="badge" class:pass={a.passed} class:fail={!a.passed}>
                {a.passed ? 'bestanden' : 'nicht bestanden'}
              </span>
            </li>
          {/each}
        </ul>
      </section>
    {/if}

  {:else if phase === 'exam' && item && q}
    <section class="card panel exam">
      <div class="exam-bar">
        <span class="exam-progress">Frage {current + 1} von {items.length}</span>
        <span class="exam-clock" class:low={timed && remaining < 300}>
          {timed ? `⏱ ${formatMMSS(remaining)}` : formatMMSS(elapsed)}
        </span>
      </div>
      <div class="bar" aria-hidden="true"><span style:width={`${(answeredCount / items.length) * 100}%`}></span></div>

      {@render questionHead(q)}

      {#if q.help}
        <button type="button" class="help-toggle" aria-expanded={helpOpen} onclick={() => (helpOpen = !helpOpen)}>
          {helpOpen ? 'Englische Hilfe ausblenden' : 'Englische Hilfe'}
        </button>
        {#if helpOpen}{@render helpPanel(q)}{/if}
      {/if}

      <div class="options" class:img-grid={q.imageMode === 'options'} role="radiogroup" aria-label="Antworten">
        {#each item.order as original, pos (original)}
          <button
            type="button"
            role="radio"
            aria-checked={chosen === original}
            class="option"
            class:selected={chosen === original && !revealed}
            class:correct={revealed && original === q.answer}
            class:wrong={revealed && chosen === original && original !== q.answer}
            disabled={revealed}
            onclick={() => choose(pos)}
          >
            {@render optionBody(q, original, pos, helpOpen || revealed)}
          </button>
        {/each}
      </div>

      {#if revealed}
        <p class="verdict" class:ok={chosen === q.answer} role="status">
          {chosen === q.answer ? 'Richtig!' : 'Leider falsch.'}
        </p>
        {@render explain(q, chosen)}
      {/if}

      <div class="nav">
        <button type="button" class="btn btn-ghost" disabled={current === 0} onclick={() => go(-1)}>← Zurück</button>
        {#if current < items.length - 1}
          <button type="button" class="btn btn-primary" onclick={() => go(1)}>Weiter →</button>
        {:else}
          <button type="button" class="btn btn-primary" onclick={requestSubmit}>Test abgeben</button>
        {/if}
      </div>

      <details class="jump">
        <summary>Übersicht · {answeredCount} von {items.length} beantwortet</summary>
        <div class="dots">
          {#each items as it, i}
            {@const ans = answers[i]}
            {@const instantOk = feedback === 'instant' && ans !== null ? ans === byId.get(it.id)?.answer : null}
            <button
              type="button"
              class="dot"
              class:current={i === current}
              class:done={ans !== null && instantOk === null}
              class:ok={instantOk === true}
              class:bad={instantOk === false}
              aria-label={`Frage ${i + 1}${ans !== null ? ', beantwortet' : ''}`}
              onclick={() => jumpTo(i)}
            >{i + 1}</button>
          {/each}
        </div>
        <div class="jump-actions">
          <button type="button" class="btn btn-sm btn-secondary" onclick={requestSubmit}>Jetzt abgeben</button>
          <button type="button" class="btn btn-sm btn-ghost" onclick={() => { if (confirm('Test abbrechen? Das Ergebnis wird nicht gespeichert.')) backToSetup(); }}>
            Abbrechen
          </button>
        </div>
      </details>
      <p class="kbd-hint">Tastatur: 1–4 oder A–D wählen · ← → blättern · Enter weiter · E Englisch</p>
    </section>

  {:else if phase === 'result' && result}
    <section class="card panel result" class:passed={result.passed}>
      <p class="r-lead">{KIND_LABEL[kind]}{isStateCode(stateCode) ? ` · ${STATES[stateCode]}` : ''}</p>
      <p class="r-score"><strong>{result.correct}</strong> von {result.total} richtig</p>
      <p class="r-verdict">
        {#if result.passed}✅ Bestanden{:else}❌ Nicht bestanden{/if}
        <span class="r-mark">
          ({kind === 'official' ? 'Bestehensgrenze' : 'entspricht'} {result.passMark} von {result.total}{kind === 'official' ? '' : ' — wie 17 von 33'})
        </span>
      </p>
      <p class="r-time">Zeit: {formatMMSS(Math.floor((now - startedAt) / 1000))}</p>
      <div class="actions">
        {#if result.wrongIds.length > 0}
          <button type="button" class="btn btn-primary" onclick={() => startRetry(result!.wrongIds)}>
            Falsche Fragen wiederholen ({result.wrongIds.length})
          </button>
        {/if}
        <button type="button" class="btn btn-secondary" onclick={startNew}>Neuer Test</button>
        <button type="button" class="btn btn-ghost" onclick={backToSetup}>Einstellungen</button>
      </div>
    </section>

    <section class="card panel">
      <div class="review-head">
        <h2>{showAll ? 'Alle Fragen' : 'Falsch beantwortet'}</h2>
        <label class="toggle"><input type="checkbox" bind:checked={showAll} /> alle zeigen</label>
      </div>
      {#if !showAll && result.wrongIds.length === 0}
        <p class="field-hint">Alles richtig — sehr gut! 🎉</p>
      {/if}
      <ol class="review">
        {#each items as it, i}
          {@const rq = byId.get(it.id)}
          {@const ans = answers[i]}
          {#if rq && (showAll || ans !== rq.answer)}
            <li class="review-item">
              <p class="review-num">Frage {i + 1}</p>
              {@render questionHead(rq)}
              <div class="options compact" class:img-grid={rq.imageMode === 'options'}>
                {#each it.order as original, pos (original)}
                  <div
                    class="option static"
                    class:correct={original === rq.answer}
                    class:wrong={ans === original && original !== rq.answer}
                  >
                    {@render optionBody(rq, original, pos, original === rq.answer || original === ans)}
                    {#if original === rq.answer}<span class="tag">richtig</span>
                    {:else if ans === original}<span class="tag">deine Antwort</span>{/if}
                  </div>
                {/each}
              </div>
              {#if ans === null}<p class="field-hint">Nicht beantwortet.</p>{/if}
              {@render explain(rq, ans)}
            </li>
          {/if}
        {/each}
      </ol>
    </section>
  {/if}
</div>

<style>
  .ebt { display: flex; flex-direction: column; gap: var(--space-5); max-width: 44rem; }
  .panel { padding: var(--space-6); display: flex; flex-direction: column; gap: var(--space-4); }
  .panel h2 { margin: 0; font-size: var(--text-lg); }
  @media (max-width: 600px) { .panel { padding: var(--space-4); } }

  /* setup */
  .field { display: flex; flex-direction: column; gap: var(--space-2); border: 0; margin: 0; padding: 0; min-width: 0; }
  .field-label { font-weight: 650; color: var(--text); padding: 0; }
  .field-hint { margin: 0; font-size: var(--text-sm); color: var(--text-faint); }
  select, input[type='number'] {
    font: inherit; padding: 0.5rem 0.75rem; border-radius: var(--radius);
    border: 1.5px solid var(--border-input); background: var(--surface); color: var(--text); max-width: 100%;
  }
  .choice {
    display: flex; gap: var(--space-3); align-items: flex-start; padding: 0.6rem 0.8rem;
    border: 1.5px solid var(--border); border-radius: var(--radius); cursor: pointer;
  }
  .choice:has(input:checked) { border-color: var(--brand-400); background: var(--brand-50); }
  .choice input { margin-top: 0.3rem; accent-color: var(--brand-600); }
  .choice-sub { display: block; font-size: var(--text-sm); color: var(--text-muted); }
  .custom { display: flex; flex-direction: column; gap: var(--space-3); padding-left: var(--space-2); }
  .chips { display: flex; flex-wrap: wrap; gap: var(--space-2); }
  .chip {
    font: inherit; font-size: var(--text-sm); padding: 0.3rem 0.8rem; border-radius: var(--radius-pill);
    border: 1.5px solid var(--border-strong); background: var(--surface); color: var(--text); cursor: pointer;
  }
  .chip.active { border-color: var(--brand-600); background: var(--brand-600); color: var(--text-invert); }
  .count-input { display: flex; align-items: center; gap: var(--space-2); }
  .count-input input { width: 6rem; }
  .actions { display: flex; flex-wrap: wrap; gap: var(--space-3); }

  .summary { margin: 0; color: var(--text-muted); }
  .history { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
  .history li {
    display: grid; grid-template-columns: auto 1fr auto auto; gap: var(--space-3); align-items: center;
    padding: 0.45rem 0; border-top: 1px solid var(--border); font-size: var(--text-sm);
  }
  .h-date { color: var(--text-faint); font-variant-numeric: tabular-nums; }
  .h-kind { color: var(--text-muted); min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .h-score { font-weight: 700; font-variant-numeric: tabular-nums; }
  .badge { font-size: var(--text-xs); font-weight: 700; padding: 0.1rem 0.5rem; border-radius: var(--radius-pill); }
  .badge.pass { background: var(--ok-bg); color: var(--ok-fg); }
  .badge.fail { background: var(--err-bg); color: var(--err-fg); }

  /* exam */
  .exam-bar { display: flex; justify-content: space-between; align-items: baseline; }
  .exam-progress { font-size: var(--text-sm); color: var(--text-faint); text-transform: uppercase; letter-spacing: 0.04em; font-weight: 700; }
  .exam-clock { font-variant-numeric: tabular-nums; color: var(--text-muted); font-weight: 650; }
  .exam-clock.low { color: var(--err-fg); }
  .bar { height: 4px; background: var(--surface-3); border-radius: var(--radius-pill); overflow: hidden; }
  .bar span { display: block; height: 100%; background: var(--brand-500); transition: width var(--transition); }

  .q-tag { margin: 0; display: flex; justify-content: space-between; gap: var(--space-3); font-size: var(--text-xs); font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: var(--brand-700); }
  .q-num { color: var(--text-faint); }
  .q-text { margin: 0; font-size: var(--text-lg); font-weight: 650; color: var(--text); line-height: var(--leading-snug); }
  .stem-fig { margin: 0; display: flex; flex-direction: column; align-items: flex-start; gap: var(--space-1); }
  .stem-fig img { max-width: min(100%, 26rem); height: auto; border-radius: var(--radius); background: var(--surface-2); }
  .stem-fig figcaption { font-size: var(--text-xs); color: var(--text-faint); }

  .options { display: flex; flex-direction: column; gap: var(--space-2); }
  .options.img-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .option {
    display: flex; align-items: center; gap: var(--space-3); text-align: left; padding: 0.65rem 0.9rem;
    font: inherit; font-size: var(--text-base); border: 1.5px solid var(--border-strong); border-radius: var(--radius);
    background: var(--surface); color: var(--text); cursor: pointer;
    transition: background var(--transition), border-color var(--transition);
  }
  .img-grid .option { flex-direction: column; align-items: stretch; }
  .option:hover:not(:disabled):not(.static) { background: var(--surface-hover); border-color: var(--brand-400); }
  .option:disabled, .option.static { cursor: default; }
  .option.selected { border-color: var(--brand-600); background: var(--brand-50); box-shadow: 0 0 0 1px var(--brand-600); }
  .option.correct { background: var(--ok-bg); border-color: var(--ok-border); color: var(--ok-fg); font-weight: 600; }
  .option.wrong { background: var(--err-bg); border-color: var(--err-border); color: var(--err-fg); }
  .letter {
    flex-shrink: 0; display: grid; place-items: center; width: 1.6rem; height: 1.6rem; border-radius: 50%;
    font-size: var(--text-sm); font-weight: 700; background: var(--surface-3); color: var(--text-muted);
  }
  .option.selected .letter { background: var(--brand-600); color: var(--text-invert); }
  .opt-text { flex: 1 1 0; min-width: 0; overflow-wrap: break-word; hyphens: auto; }
  .opt-img { display: block; width: 100%; height: 8rem; object-fit: contain; background: var(--surface); border-radius: var(--radius-sm); }
  .compact .opt-img { height: 5.5rem; }
  .tag { margin-left: auto; font-size: var(--text-xs); font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; }
  .img-grid .tag { margin-left: 0; }
  @media (max-width: 600px) {
    .option.static:not(.img-grid .option) { flex-wrap: wrap; }
    .option.static .tag { margin-left: 2.35rem; flex-basis: 100%; }
  }

  .verdict { margin: 0; font-weight: 700; color: var(--err-fg); }
  .verdict.ok { color: var(--ok-fg); }
  .nav { display: flex; justify-content: space-between; gap: var(--space-3); }

  .jump summary { cursor: pointer; font-size: var(--text-sm); color: var(--text-muted); }
  .dots { display: flex; flex-wrap: wrap; gap: 0.35rem; margin-top: var(--space-3); }
  .dot {
    width: 2.1rem; height: 2.1rem; border-radius: var(--radius-sm); font: inherit; font-size: var(--text-xs);
    border: 1.5px solid var(--border); background: var(--surface); color: var(--text-muted); cursor: pointer;
  }
  .dot.done { background: var(--brand-100); border-color: var(--brand-300); color: var(--brand-800); }
  .dot.ok { background: var(--ok-bg); border-color: var(--ok-border); color: var(--ok-fg); }
  .dot.bad { background: var(--err-bg); border-color: var(--err-border); color: var(--err-fg); }
  .dot.current { outline: 2px solid var(--brand-600); outline-offset: 1px; }
  .jump-actions { display: flex; gap: var(--space-2); margin-top: var(--space-3); }
  .kbd-hint { margin: 0; font-size: var(--text-xs); color: var(--text-faint); }
  @media (hover: none) { .kbd-hint { display: none; } }

  /* result */
  .result { border-top: 4px solid var(--err-border); }
  .result.passed { border-top-color: var(--ok-border); }
  .r-lead { margin: 0; font-size: var(--text-sm); color: var(--text-faint); text-transform: uppercase; letter-spacing: 0.04em; font-weight: 700; }
  .r-score { margin: 0; font-size: var(--text-xl); color: var(--text); }
  .r-score strong { font-size: var(--text-3xl); }
  .r-verdict { margin: 0; font-size: var(--text-lg); font-weight: 700; }
  .r-mark { font-size: var(--text-sm); font-weight: 400; color: var(--text-muted); }
  .r-time { margin: 0; font-size: var(--text-sm); color: var(--text-faint); }

  .review-head { display: flex; justify-content: space-between; align-items: center; gap: var(--space-3); flex-wrap: wrap; }
  .toggle { font-size: var(--text-sm); color: var(--text-muted); display: flex; gap: var(--space-2); align-items: center; }
  .review { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--space-5); }
  .review-item { display: flex; flex-direction: column; gap: var(--space-3); padding-top: var(--space-4); border-top: 1px solid var(--border); }
  .review-num { margin: 0; font-size: var(--text-xs); color: var(--text-faint); }

  /* English help */
  .term {
    font: inherit; color: inherit; background: none; border: 0; padding: 0; cursor: help;
    text-decoration: underline dotted var(--brand-400); text-decoration-thickness: 2px; text-underline-offset: 0.2em;
  }
  .term:hover, .term.on { color: var(--brand-700); text-decoration-style: solid; }
  .term-card {
    margin: 0; padding: 0.45rem 0.75rem; border-radius: var(--radius); font-size: var(--text-sm);
    background: var(--info-bg); border: 1px solid var(--info-border); color: var(--info-fg);
  }
  .term-note { color: var(--text-muted); }
  .help-toggle {
    align-self: flex-start; font: inherit; font-size: var(--text-sm); font-weight: 600; cursor: pointer;
    padding: 0.3rem 0.8rem; border-radius: var(--radius-pill);
    border: 1.5px solid var(--border-strong); background: var(--surface); color: var(--text-muted);
  }
  .help-toggle[aria-expanded='true'] { border-color: var(--brand-400); color: var(--brand-700); background: var(--brand-50); }
  .help { display: flex; flex-direction: column; gap: var(--space-2); padding: var(--space-3) var(--space-4); border-left: 3px solid var(--brand-300); background: var(--surface-2); border-radius: 0 var(--radius) var(--radius) 0; }
  .help-q { margin: 0; font-style: italic; color: var(--text-muted); }
  .help-words { display: flex; flex-wrap: wrap; gap: var(--space-2); align-items: center; }
  .help-label { font-size: var(--text-xs); font-weight: 700; color: var(--text-faint); text-transform: uppercase; letter-spacing: 0.04em; }
  .word-chip {
    font: inherit; font-size: var(--text-sm); cursor: pointer; padding: 0.15rem 0.6rem; border-radius: var(--radius-pill);
    border: 1px solid var(--border-strong); background: var(--surface); color: var(--text);
  }
  .word-chip.on { border-color: var(--brand-600); background: var(--brand-50); color: var(--brand-700); }
  .opt-en { display: block; margin-top: 0.15rem; font-size: var(--text-sm); font-weight: 400; font-style: italic; color: var(--text-muted); }
  .explain {
    display: flex; flex-direction: column; gap: var(--space-2); padding: var(--space-3) var(--space-4);
    border-radius: var(--radius); background: var(--info-bg); border: 1px solid var(--info-border); color: var(--text);
    font-size: var(--text-sm); line-height: var(--leading-normal);
  }
  .explain p { margin: 0; }
  .explain :global(strong) { color: var(--info-fg); }
</style>
