<script lang="ts">
  // Reference sheet. Groups, meanings and examples come from the same data as the exercises.
  import { explanationHtml } from '@core/content/einbuergerung';
  import { boxOf, type QuestionStat } from '@core/engine/einbuergerung-learn';
  import { KLASSEN, RELATIONEN, klasseOf, showWord, solvedSentence, type Klasse, type KonnPattern } from '@core/engine/trainers/konnektoren';

  let { patterns, stats, onExit }: { patterns: KonnPattern[]; stats: Record<string, QuestionStat>; onExit: () => void } = $props();

  const groups = $derived(
    (Object.keys(KLASSEN) as Klasse[]).map(k => ({ id: k, ...KLASSEN[k], patterns: patterns.filter(p => klasseOf(p.word) === k) })),
  );
  const SAME = [
    ['Nebensatz', 'Ich bleibe zu Hause, **weil** ich heute krank **bin**.'],
    ['Position 0', 'Ich bleibe zu Hause, **denn** ich **bin** heute krank.'],
    ['Position 1', 'Ich bin heute krank, **deshalb bleibe** ich zu Hause.'],
    ['zu + Infinitiv', 'Ich bleibe zu Hause, **um** gesund **zu werden**.'],
  ];
  const PAIRS = [
    ['weil / deshalb', 'Nach **weil** kommt der Grund, nach **deshalb** die Folge.'],
    ['obwohl / trotzdem', 'Nach **obwohl** kommt der Gegengrund, nach **trotzdem** das überraschende Ergebnis.'],
    ['als / wenn / wann', '**als**: einmal in der Vergangenheit. **wenn**: immer wieder, Zukunft oder Bedingung. **wann**: Frage nach der Zeit.'],
    ['dass / das', '**das** kann man durch „dieses“ oder „welches“ ersetzen, **dass** nicht.'],
    ['dass / ob', '**dass**: eine Aussage. **ob**: eine offene Ja/Nein-Frage.'],
    ['ob / wenn', 'Beides heißt auf Englisch „if“. **ob**: Ja/Nein-Frage. **wenn**: Bedingung.'],
    ['damit / um … zu', 'Zwei verschiedene Subjekte: nur **damit**. Dasselbe Subjekt: am besten **um … zu**.'],
    ['damit / sodass', '**damit**: Das ist das Ziel. **sodass**: Das ist das Ergebnis.'],
    ['aber / sondern', '**sondern** korrigiert nach „nicht“ oder „kein“: nicht A, sondern B. Bei **aber** gelten beide Teile.'],
    ['bevor / nachdem', 'Nach **bevor** steht, was später passiert. Nach **nachdem** steht, was zuerst passiert.'],
    ['nachdem / danach', '**nachdem** braucht das Verb am Ende, **danach** direkt dahinter.'],
    ['seit / bis', '**seit** nennt den Anfang, **bis** das Ende.'],
  ];
</script>

<!-- eslint-disable svelte/no-at-html-tags -- explanationHtml escapes everything first -->
<div class="sheet">
  <button type="button" class="btn btn-ghost btn-sm back" onclick={onExit}>← Zurück</button>

  <section class="card panel">
    <h2>Wo steht das Verb?</h2>
    <div class="scroll">
      <table>
        <thead><tr><th scope="col">Gruppe</th><th scope="col">Beispiel</th></tr></thead>
        <tbody>{#each SAME as [name, ex] (name)}<tr><th scope="row">{name}</th><td>{@html explanationHtml(ex!)}</td></tr>{/each}</tbody>
      </table>
    </div>
    <p>Steht der Nebensatz vorn, beginnt der Hauptsatz mit dem Verb: <strong>Weil</strong> ich krank <strong>bin, bleibe</strong> ich zu Hause.</p>
    <p>Vor allen Konnektoren steht ein Komma. Nur vor <strong>und</strong> und <strong>oder</strong> braucht man keins.</p>
  </section>

  {#each groups as g (g.id)}
    <section class="card panel">
      <h2>{g.title}</h2>
      <p>{g.rule}</p>
      <div class="scroll">
        <table>
          <thead><tr><th scope="col">Konnektor</th><th scope="col">Bedeutung</th><th scope="col">Beispiel</th><th scope="col">Fach</th></tr></thead>
          <tbody>
            {#each g.patterns as p (p.id)}
              {@const s = stats[p.id]}
              <tr>
                <th scope="row">{showWord(p.word)}<span class="en" lang="en">{p.gloss}</span></th>
                <td>{RELATIONEN[p.relation][0]}</td>
                <td>{@html explanationHtml(solvedSentence(p, p.sentences[0]!))}</td>
                <td>{s ? boxOf(s) || 'Lernen' : 'neu'}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    </section>
  {/each}

  <section class="card panel">
    <h2>Leicht zu verwechseln</h2>
    <dl class="pairs">
      {#each PAIRS as [pair, text] (pair)}<div><dt>{pair}</dt><dd>{@html explanationHtml(text!)}</dd></div>{/each}
    </dl>
  </section>

  <section class="card panel">
    <h2>nachdem und die Zeitform</h2>
    <p>Der Satz mit <strong>nachdem</strong> liegt immer eine Stufe weiter zurück.</p>
    <p>Präsens + Perfekt: Wir gehen spazieren, nachdem wir <strong>gegessen haben</strong>.</p>
    <p>Vergangenheit + Plusquamperfekt: Wir gingen spazieren, nachdem wir <strong>gegessen hatten</strong>.</p>
  </section>
</div>

<style>
  .sheet { display: flex; flex-direction: column; gap: var(--space-4); }
  .back { align-self: flex-start; }
  .panel { padding: var(--space-5); display: flex; flex-direction: column; gap: var(--space-3); min-width: 0; }
  @media (max-width: 600px) { .panel { padding: var(--space-4); } }
  h2 { margin: 0; font-size: var(--text-lg); }
  p { margin: 0; max-width: 70ch; }
  .pairs { margin: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(min(18rem, 100%), 1fr)); gap: var(--space-3) var(--space-5); }
  .pairs dt { font-weight: 650; }
  .pairs dd { margin: 0; color: var(--text-muted); }
  .scroll { overflow-x: auto; }
  table { border-collapse: collapse; width: 100%; font-size: var(--text-sm); }
  th, td { text-align: left; vertical-align: top; padding: 0.4rem 0.7rem 0.4rem 0; border-bottom: 1px solid var(--border); }
  thead th { color: var(--text-muted); font-weight: 600; }
  .en { display: block; font-weight: 400; font-style: italic; color: var(--text-muted); }
</style>
