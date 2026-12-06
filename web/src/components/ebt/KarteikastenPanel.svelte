<script lang="ts">
  // The Karteikasten (Leitner boxes) at a glance: how many of the learner's questions
  // sit in each Fach, what's due today, Problemfragen, the optional test date and the
  // start button. Read-only; the parent owns the numbers and the session.
  import { BOX_DAYS, LEARNED_BOX, PROBLEM_LAPSES, RELEARN_STREAK, type Coverage } from '@core/engine/einbuergerung-learn';
  import { isoDate } from '@core/engine/sm2';

  let {
    coverage,
    due,
    examDate,
    onStart,
    onExamDate,
  }: {
    coverage: Coverage;
    due: number;
    examDate: string | null;
    onStart: () => void;
    onExamDate: (date: string | null) => void;
  } = $props();

  const FACH = ['Lernfach', 'Fach 1', 'Fach 2', 'Fach 3', 'Fach 4', 'Fach 5'];
  const wait = (b: number) => (b === 0 ? 'bis 2× richtig' : `alle ${BOX_DAYS[b]} ${BOX_DAYS[b] === 1 ? 'Tag' : 'Tage'}`);
  const max = $derived(Math.max(1, ...coverage.boxes));
  const today = isoDate(new Date());
  const daysLeft = $derived(examDate ? Math.round((Date.parse(examDate) - Date.parse(today)) / 86_400_000) : null);
  let showHow = $state(false);
</script>

<section class="card kasten" aria-label="Karteikasten">
  <div class="head">
    <h2>🗃️ Karteikasten</h2>
    <button type="button" class="how" aria-expanded={showHow} onclick={() => (showHow = !showHow)}>So funktioniert’s</button>
  </div>

  {#if showHow}
    <div class="explain">
      <p>
        Jede Frage, die du beantwortest, kommt in ein Fach. Richtig beim ersten Mal → <strong>Fach 1</strong>.
        Ist sie fällig und du antwortest wieder richtig, rückt sie ein Fach weiter — mit immer längeren Pausen
        (1 → 3 → 7 Tage). Ab <strong>Fach {LEARNED_BOX}</strong> gilt sie als gemeistert und kommt nur noch zur Kontrolle
        (nach 21 und 60 Tagen), damit es kein Zufallstreffer war.
      </p>
      <p>
        Eine falsche Antwort schickt die Frage zurück ins <strong>Lernfach</strong>. Dort kommt sie in derselben Runde
        nach ein paar anderen Fragen wieder, bis du sie {RELEARN_STREAK}× hintereinander richtig hast.
        Wer {PROBLEM_LAPSES}× zurückfällt, wird zur <strong>Problemfrage</strong>.
      </p>
      <p class="en" lang="en">
        Leitner boxes: right answers move a question up one box at growing intervals; a wrong answer sends it back to the
        learning box, where it repeats within the session until you get it right twice in a row. Box {LEARNED_BOX}+ counts as learned.
      </p>
    </div>
  {/if}

  <ol class="boxes">
    {#each coverage.boxes as n, b}
      <li class:learn={b === 0} class:done={b >= LEARNED_BOX}>
        <span class="bar" aria-hidden="true"><span style:height={`${(n / max) * 100}%`}></span></span>
        <strong class="n">{n}</strong>
        <span class="name">{FACH[b]}</span>
        <span class="wait">{wait(b)}</span>
      </li>
    {/each}
  </ol>

  <p class="summary">
    <span><strong>{due}</strong> heute fällig</span>
    <span>{coverage.mastered} gemeistert</span>
    <span>{coverage.total - coverage.seen} noch nie gesehen</span>
    {#if coverage.problems > 0}<span class="problem">⚠ {coverage.problems} {coverage.problems === 1 ? 'Problemfrage' : 'Problemfragen'}</span>{/if}
  </p>

  <div class="row">
    <button type="button" class="btn btn-primary" disabled={due === 0} onclick={onStart}>
      {due > 0 ? `Fällige Fragen lernen (${due})` : 'Heute nichts fällig 🎉'}
    </button>
    <label class="date">
      <span>Prüfungstermin</span>
      <input
        type="date"
        min={today}
        value={examDate ?? ''}
        onchange={e => onExamDate((e.currentTarget as HTMLInputElement).value || null)}
      />
    </label>
  </div>
  {#if daysLeft !== null && daysLeft >= 0}
    <p class="hint">Noch {daysLeft} {daysLeft === 1 ? 'Tag' : 'Tage'} — keine Wiederholung wird nach dem Vortag der Prüfung eingeplant.</p>
  {:else if due === 0 && coverage.seen < coverage.total}
    <p class="hint">Neue Fragen kommen über „Nur neue Fragen“, den Endlos-Modus oder eine Testsimulation in den Kasten.</p>
  {/if}
</section>

<style>
  .kasten { padding: var(--space-5) var(--space-6); display: flex; flex-direction: column; gap: var(--space-4); }
  @media (max-width: 600px) { .kasten { padding: var(--space-4); } }
  .head { display: flex; justify-content: space-between; align-items: center; gap: var(--space-3); }
  h2 { margin: 0; font-size: var(--text-lg); }
  .how {
    font: inherit; font-size: var(--text-sm); cursor: pointer; padding: 0.2rem 0.7rem; border-radius: var(--radius-pill);
    border: 1.5px solid var(--border-strong); background: var(--surface); color: var(--text-muted);
  }
  .explain { padding: var(--space-3) var(--space-4); border-radius: var(--radius); background: var(--info-bg); border: 1px solid var(--info-border); font-size: var(--text-sm); }
  .explain p { margin: 0 0 0.5rem; }
  .explain p:last-child { margin: 0; }
  .en { font-style: italic; color: var(--text-muted); }
  .boxes { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: var(--space-2); }
  .boxes li { display: flex; flex-direction: column; align-items: center; gap: 0.15rem; padding: 0.5rem 0.25rem; border-radius: var(--radius); background: var(--surface-2); text-align: center; min-width: 0; }
  .bar { width: 1.4rem; height: 3.5rem; display: flex; align-items: flex-end; background: var(--surface-3); border-radius: 4px; overflow: hidden; }
  .bar span { display: block; width: 100%; background: var(--brand-300); transition: height var(--transition); }
  .learn .bar span { background: var(--err-border); }
  .done .bar span { background: var(--ok-border); }
  .n { font-size: var(--text-lg); font-variant-numeric: tabular-nums; color: var(--text); }
  .name { font-size: var(--text-xs); font-weight: 700; color: var(--text); }
  .wait { font-size: 0.68rem; color: var(--text-faint); line-height: 1.2; }
  .summary { margin: 0; display: flex; flex-wrap: wrap; gap: 0.25rem var(--space-4); font-size: var(--text-sm); color: var(--text-muted); }
  .summary strong { color: var(--text); }
  .problem { color: var(--warn-fg); font-weight: 650; }
  .row { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: var(--space-3); }
  .date { display: flex; flex-direction: column; gap: 0.2rem; font-size: var(--text-sm); color: var(--text-muted); }
  .date input { font: inherit; padding: 0.35rem 0.5rem; border-radius: var(--radius); border: 1.5px solid var(--border-strong); background: var(--surface); color: var(--text); }
  .hint { margin: 0; font-size: var(--text-sm); color: var(--text-muted); }
</style>
