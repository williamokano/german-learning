<script lang="ts">
  // Reference sheet. Every form comes from the same code as the exercises.
  import { ERSATZ, FORM_ROWS, WER, da, pronounFor, wo, type DaWoPattern } from '@core/engine/trainers/da-wo';

  let { patterns, onExit }: { patterns: DaWoPattern[]; onExit: () => void } = $props();

  interface Verb { key: string; word: string; prep: string; en: string; wo: string; da: string; person: string }

  /** One row per verb, although it can have a pattern for questions, answers and clauses. */
  const verbs = $derived.by(() => {
    const rows: Record<string, Verb> = {};
    for (const p of patterns) {
      if (!['frage', 'antwort', 'satz'].includes(p.group)) continue;
      const k = p.kasus === 'dat' ? 'dat' : 'akk';
      const key = `${p.word} ${p.prep}`;
      rows[key] = { key, word: p.word, prep: p.prep, en: p.en, wo: wo(p.prep), da: da(p.prep), person: `${p.prep} ${WER[k]} / ${p.prep} ${pronounFor('m')[k]}` };
    }
    const name = (v: Verb) => v.word.replace(/^(sich|es) /, '');
    return Object.values(rows).sort((a, b) => name(a).localeCompare(name(b), 'de'));
  });
  const phrases = $derived(patterns.filter(p => p.group === 'wendung'));

  let query = $state('');
  const shown = $derived.by(() => {
    const q = query.trim().toLowerCase();
    return q ? verbs.filter(v => `${v.key} ${v.en} ${v.wo} ${v.da}`.toLowerCase().includes(q)) : verbs;
  });
</script>

<div class="sheet">
  <button type="button" class="btn btn-ghost btn-sm back" onclick={onExit}>← Zurück</button>

  <section class="card panel">
    <h2>Person oder Sache?</h2>
    <div class="scroll">
      <table>
        <thead><tr><th scope="col">Es geht um …</th><th scope="col">Frage</th><th scope="col">Antwort</th></tr></thead>
        <tbody>
          <tr><th scope="row">eine Sache oder Idee</th><td><strong>{wo('auf')}</strong> wartest du?</td><td>Ich warte <strong>{da('auf')}</strong>.</td></tr>
          <tr><th scope="row">eine Person</th><td><strong>auf {WER.akk}</strong> wartest du?</td><td>Ich warte <strong>auf {pronounFor('m').akk}</strong>.</td></tr>
        </tbody>
      </table>
    </div>
    <p>Beginnt die Präposition mit einem Vokal, kommt ein <strong>r</strong> dazwischen: wo<strong>r</strong>auf, da<strong>r</strong>über. Sonst nicht: wofür, damit.</p>
    <p>„Auf was wartest du?“ und „drauf, dran, drüber“ hörst du oft. Das ist umgangssprachlich; in der Prüfung schreibst du <em>worauf, darauf, daran, darüber</em>.</p>
    <p>Bei konkreten Sachen sagen manche auch „Ich kümmere mich um sie“ (die Getränke). Mit <em>darum</em> bist du im Standard immer richtig.</p>
    <p>Bei Tieren und Gruppen (Team, Familie, Firma) sind oft beide Formen möglich.</p>
  </section>

  <section class="card panel">
    <h2>Alle Formen</h2>
    <div class="scroll">
      <table>
        <thead><tr><th scope="col">Präposition</th><th scope="col">Frage: Sache</th><th scope="col">Antwort: Sache</th><th scope="col">Frage: Person</th><th scope="col">Kasus</th></tr></thead>
        <tbody>
          {#each FORM_ROWS as r (r.prep)}
            <tr><th scope="row">{r.prep}</th><td>{r.wo}</td><td>{r.da}</td><td>{r.wen}</td><td>{r.kasus}</td></tr>
          {/each}
        </tbody>
      </table>
    </div>
    <p>Nur mit da-: <strong>{da('neben')}, {da('hinter')}, {da('zwischen')}</strong>. Danach fragst du mit „Wo?“.</p>
  </section>

  <section class="card panel">
    <h2>darauf, dass …</h2>
    <p>Kommt nach dem Verb ein ganzer Satz, zeigt das da-Wort auf ihn. Davor steht immer ein Komma.</p>
    <ul>
      <li><strong>dass</strong>, wenn es eine Aussage ist: Ich freue mich darauf, <strong>dass</strong> du kommst.</li>
      <li><strong>ob</strong>, wenn es offen ist: Es hängt davon ab, <strong>ob</strong> es regnet oder nicht.</li>
      <li><strong>wie, wer, wann …</strong> bei einer W-Frage: Es geht darum, <strong>wer</strong> die Küche putzt.</li>
      <li><strong>zu + Infinitiv</strong>, wenn das Subjekt gleich bleibt: Ich freue mich darauf, dich <strong>zu sehen</strong>.</li>
    </ul>
    <p>Bei manchen Verben darf das da-Wort fehlen: Ich freue mich (darüber), dass du da bist. Bei anderen muss es stehen: Es hängt <strong>davon</strong> ab, ob …</p>
    <p>Auch indirekte Fragen beginnen mit dem wo-Wort, aber das Verb steht am Ende: Weißt du, <strong>worauf</strong> er <strong>wartet</strong>?</p>
  </section>

  <section class="card panel">
    <h2>Ohne da- und wo-</h2>
    <p><strong>ohne, außer, gegenüber</strong>: immer mit Pronomen, auch bei Sachen: ohne ihn, außer ihr, ihm gegenüber. Bei einer ganzen Aussage: ohne das.</p>
    <div class="scroll">
      <table>
        <thead><tr><th scope="col">Präposition</th><th scope="col">Eigenes Wort</th></tr></thead>
        <tbody>{#each Object.entries(ERSATZ) as [prep, word] (prep)}<tr><th scope="row">{prep}</th><td>{word}</td></tr>{/each}</tbody>
      </table>
    </div>
    <p>Nach der Zeit fragst du mit <strong>seit wann</strong>, nach dem Grund mit <strong>warum</strong> oder <strong>weswegen</strong>.</p>
  </section>

  <section class="card panel">
    <h2>Orte und damit</h2>
    <p><strong>darin, darauf, darunter, daneben</strong>: die genaue Lage bei einem Gegenstand. <strong>dort</strong> (Wo?) und <strong>dorthin</strong> (Wohin?): Städte, Länder und Orte allgemein.</p>
    <p><strong>damit</strong> = mit der Sache: Hier ist der Schlüssel. Damit <strong>kannst</strong> du die Tür öffnen. (Verb auf Position 2)</p>
    <p><strong>damit</strong> = Ziel: Ich schreibe es auf, damit ich es nicht <strong>vergesse</strong>. (Verb am Ende)</p>
  </section>

  <section class="card panel">
    <h2>Feste Wendungen</h2>
    <div class="scroll">
      <table>
        <thead><tr><th scope="col">Wendung</th><th scope="col">Englisch</th></tr></thead>
        <tbody>{#each phrases as p (p.id)}<tr><td>{p.word}</td><td class="en" lang="en">{p.en}</td></tr>{/each}</tbody>
      </table>
    </div>
  </section>

  <section class="card panel">
    <h2>Verben in diesem Trainer</h2>
    <input type="search" bind:value={query} placeholder="Suchen: warten, worauf, afraid …" aria-label="Verben durchsuchen" />
    <p class="muted" role="status">{shown.length} von {verbs.length}</p>
    <div class="scroll">
      <table>
        <thead><tr><th scope="col">Verb</th><th scope="col">Sache</th><th scope="col">Person</th></tr></thead>
        <tbody>
          {#each shown as v (v.key)}
            <tr><td>{v.word} <strong>{v.prep}</strong><span class="en" lang="en">{v.en}</span></td><td>{v.wo} / {v.da}</td><td>{v.person}</td></tr>
          {/each}
        </tbody>
      </table>
    </div>
  </section>
</div>

<style>
  .sheet { display: flex; flex-direction: column; gap: var(--space-4); }
  .back { align-self: flex-start; }
  .panel { padding: var(--space-5); display: flex; flex-direction: column; gap: var(--space-3); min-width: 0; }
  @media (max-width: 600px) { .panel { padding: var(--space-4); } }
  h2 { margin: 0; font-size: var(--text-lg); }
  p { margin: 0; max-width: 70ch; }
  .scroll { overflow-x: auto; }
  table { border-collapse: collapse; width: 100%; font-size: var(--text-sm); }
  th, td { text-align: left; vertical-align: top; padding: 0.4rem 0.7rem 0.4rem 0; border-bottom: 1px solid var(--border); }
  thead th { color: var(--text-muted); font-weight: 600; }
  .en { display: block; font-style: italic; color: var(--text-muted); }
  .muted { color: var(--text-muted); font-size: var(--text-sm); }
  input { font: inherit; font-size: var(--text-md); padding: 0.5rem 0.8rem; border-radius: var(--radius); border: 1.5px solid var(--border-input); background: var(--surface); color: var(--text); }
  ul { margin: 0; padding-left: 1.2rem; }
</style>
