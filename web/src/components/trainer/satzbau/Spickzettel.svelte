<script lang="ts">
  // Reference sheet. The field tables are computed from the trainer's own sentences.
  import { boxOf, type QuestionStat } from '@core/engine/einbuergerung-learn';
  import { MODES, fieldsOf, sentenceText, type SatzPattern } from '@core/engine/trainers/satzbau';

  let { patterns, stats, onExit }: { patterns: SatzPattern[]; stats: Record<string, QuestionStat>; onExit: () => void } = $props();

  const rowsOf = (ids: string[]) => ids.flatMap(id => {
    const p = patterns.find(x => x.id === id);
    return p ? [{ id, ...fieldsOf(p, p.sentences[0]!) }] : [];
  });
  const main = $derived(rowsOf(['v2-frei', 'v2-zeit', 'v2-wfrage', 'kl-trennbar', 'kl-modal', 'kl-perfekt', 'kl-passiv', 'v2-nebensatz', 'v1-frage', 'v1-imperativ']));
  const sub = $derived(rowsOf(['nb-weil', 'nb-trennbar', 'nb-modal', 'nb-perfekt', 'nb-passiv', 'nb-ersatz', 'nb-umzu']));
  const groups = $derived(MODES.filter(m => m.filter).map(m => ({ title: m.title, patterns: patterns.filter(m.filter!) })));
</script>

<div class="sheet">
  <button type="button" class="btn btn-ghost btn-sm back" onclick={onExit}>← Zurück</button>

  <section class="card panel">
    <h2>Hauptsatz und Fragen</h2>
    <p>Im Vorfeld steht <strong>genau ein</strong> Satzteil, dann kommt das konjugierte Verb. Bei Ja/Nein-Fragen und im Imperativ bleibt das Vorfeld leer.</p>
    <div class="scroll">
      <table>
        <thead><tr><th scope="col">Vorfeld</th><th scope="col">Verb</th><th scope="col">Mittelfeld</th><th scope="col">Ende</th></tr></thead>
        <tbody>{#each main as r (r.id)}<tr><td>{r.vorfeld || '–'}</td><td><strong>{r.verb}</strong></td><td>{r.mittel || '–'}</td><td><strong>{r.ende || '–'}</strong></td></tr>{/each}</tbody>
      </table>
    </div>
    <p>und, aber, oder, denn, sondern zählen nicht mit (Position 0). deshalb, trotzdem und dann stehen im Vorfeld.</p>
  </section>

  <section class="card panel">
    <h2>Nebensatz</h2>
    <p>Das konjugierte Verb steht ganz am Ende, hinter Infinitiv oder Partizip. Ausnahme: <strong>haben</strong> steht vor zwei Infinitiven.</p>
    <div class="scroll">
      <table>
        <thead><tr><th scope="col">Anfang</th><th scope="col">Mittelfeld</th><th scope="col">Ende</th></tr></thead>
        <tbody>{#each sub as r (r.id)}<tr><td>{r.verb}</td><td>{r.mittel}</td><td><strong>{r.ende}</strong></td></tr>{/each}</tbody>
      </table>
    </div>
    <p>Steht der Nebensatz vorn, ist er Position 1. Nach dem Komma kommt sofort das Verb: Wenn es regnet, <strong>bleiben wir</strong> zu Hause.</p>
  </section>

  <section class="card panel">
    <h2>Reihenfolge im Mittelfeld</h2>
    <ol>
      <li><strong>Pronomen zuerst:</strong> Subjekt (er), dann Akkusativ und sich (es, sich), dann Dativ (ihm): Morgen gibt er es ihm.</li>
      <li><strong>Zwei Nomen: Dativ vor Akkusativ:</strong> Ich schenke meiner Schwester ein Buch.</li>
      <li><strong>Te-Ka-Mo-Lo:</strong> Zeit (wann?), Grund (warum?), Art und Weise (wie?), Ort (wo? wohin?): Ich fahre morgen wegen der Kälte mit dem Auto zur Arbeit.</li>
      <li><strong>Neues nach der Zeit:</strong> Ich habe gestern einen Film gesehen.</li>
      <li><strong>Was eng zum Verb gehört, zuletzt:</strong> Richtung und Adjektiv.</li>
    </ol>
    <p>Das ist die neutrale Reihenfolge. Wer etwas betonen will, darf oft tauschen oder es ins Vorfeld stellen.</p>
  </section>

  <section class="card panel">
    <h2>Wo steht „nicht“?</h2>
    <dl class="cases">
      <div><dt>Am Ende, nach Zeit und Akkusativ</dt><dd>Ich brauche das Auto morgen <strong>nicht</strong>.</dd></div>
      <div><dt>Vor dem zweiten Verbteil</dt><dd>Ich habe den Brief <strong>nicht</strong> gelesen.</dd></div>
      <div><dt>Vor Adjektiv, Richtung, Präposition</dt><dd>Das Hotel ist <strong>nicht</strong> teuer. Ich gehe <strong>nicht</strong> ins Kino.</dd></div>
      <div><dt>Vor einem anderen Wort: nur das ist verneint</dt><dd>Ich komme <strong>nicht</strong> heute, sondern morgen.</dd></div>
    </dl>
  </section>

  <section class="card panel">
    <h2>Alle Muster</h2>
    {#each groups as g (g.title)}
      <h3>{g.title}</h3>
      <div class="scroll">
        <table>
          <thead><tr><th scope="col">Muster</th><th scope="col">Beispiel</th><th scope="col">Fach</th></tr></thead>
          <tbody>
            {#each g.patterns as p (p.id)}
              {@const s = stats[p.id]}
              <tr><td>{p.title}<span class="rule">{p.rule}</span></td><td>{sentenceText(p.sentences[0]!)}</td><td>{s ? boxOf(s) || 'Lernen' : 'neu'}</td></tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/each}
  </section>
</div>

<style>
  .sheet { display: flex; flex-direction: column; gap: var(--space-4); }
  .back { align-self: flex-start; }
  .panel { padding: var(--space-5); display: flex; flex-direction: column; gap: var(--space-3); min-width: 0; }
  @media (max-width: 600px) { .panel { padding: var(--space-4); } }
  h2 { margin: 0; font-size: var(--text-lg); }
  h3 { margin: var(--space-2) 0 0; font-size: var(--text-md); }
  p { margin: 0; max-width: 70ch; }
  ol { margin: 0; padding-left: 1.3rem; display: flex; flex-direction: column; gap: var(--space-2); max-width: 70ch; }
  .cases { margin: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(15rem, 1fr)); gap: var(--space-3); }
  .cases dt { font-weight: 650; }
  .cases dd { margin: 0; color: var(--text-muted); }
  .scroll { overflow-x: auto; }
  table { border-collapse: collapse; width: 100%; font-size: var(--text-sm); }
  th, td { text-align: left; vertical-align: top; padding: 0.4rem 0.7rem 0.4rem 0; border-bottom: 1px solid var(--border); }
  thead th { color: var(--text-muted); font-weight: 600; }
  .rule { display: block; color: var(--text-muted); }
</style>
