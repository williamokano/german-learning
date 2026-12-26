<script lang="ts">
  // Reference sheet. Every verb form comes from the same verb table as the exercises.
  import { passivGroup } from '@core/engine/trainers/verbformen';
  import { VERBS, konjunktiv2, praeteritum, verb } from '@core/engine/trainers/verbformen-verben';

  let { onExit }: { onExit: () => void } = $props();

  const OWN = [...VERBS.values()].filter(v => v.own !== 'nie');
  const rep = verb('reparieren');
  const line = (g: { fin: string; rest: string }) => `${g.fin} ${g.rest}`;
  const both = (...a: Parameters<typeof passivGroup>) => ({ sg: line(passivGroup(a[0], a[1], 'er', a[3])), pl: line(passivGroup(a[0], a[1], 'sie', a[3])) });
  const sein = verb('sein');
  const PASSIV = [
    { name: 'Präsens', ...both(rep, 'präs', 'er') },
    { name: 'Präteritum', ...both(rep, 'prät', 'er') },
    { name: 'Perfekt', ...both(rep, 'perf', 'er') },
    { name: 'Plusquamperfekt', sg: `${praeteritum(sein, 'er')} ${rep.part} worden`, pl: `${praeteritum(sein, 'sie')} ${rep.part} worden` },
    { name: 'mit Modalverb', ...both(rep, 'präs', 'er', 'müssen') },
    { name: 'Modalverb, früher', ...both(rep, 'prät', 'er', 'müssen') },
    { name: 'Zustand jetzt', ...both(rep, 'zust', 'er') },
    { name: 'Zustand früher', ...both(rep, 'zustprät', 'er') },
  ];
</script>

<div class="sheet">
  <button type="button" class="btn btn-ghost btn-sm back" onclick={onExit}>← Zurück</button>

  <section class="card panel">
    <h2>Konjunktiv II: Wann?</h2>
    <dl class="cases">
      <div><dt>Höfliche Bitte</dt><dd>Könnten Sie mir helfen? Ich hätte gern …</dd></div>
      <div><dt>Wunsch</dt><dd>Ich wäre gern am Meer. Wenn ich doch nur Zeit hätte!</dd></div>
      <div><dt>Rat</dt><dd>Du solltest zum Arzt gehen. An deiner Stelle würde ich warten.</dd></div>
      <div><dt>Irreale Bedingung</dt><dd>Wenn ich Zeit hätte, würde ich kommen. (Ich habe aber keine.)</dd></div>
      <div><dt>Irrealer Vergleich</dt><dd>Er tut so, als ob er alles wüsste.</dd></div>
      <div><dt>Kein Konjunktiv</dt><dd>Wenn es morgen regnet, bleiben wir zu Hause. (Das ist möglich.)</dd></div>
    </dl>
  </section>

  <section class="card panel">
    <h2>Konjunktiv II: Welche Bauart?</h2>
    <p><strong>Jetzt, die meisten Verben:</strong> würde + Infinitiv. Ich <strong>würde</strong> das Auto <strong>kaufen</strong>.</p>
    <p><strong>Jetzt, sein, haben, Modalverben:</strong> eigene Form. Ich <strong>wäre</strong>, ich <strong>hätte</strong>, ich <strong>könnte</strong>.</p>
    <p><strong>Früher:</strong> hätte oder wäre + Partizip II, wie im Perfekt. Ich habe gewusst → ich <strong>hätte gewusst</strong>. Ich bin gekommen → ich <strong>wäre gekommen</strong>.</p>
    <p><strong>Früher mit Modalverb:</strong> hätte + zwei Infinitive. Du <strong>hättest</strong> mich <strong>anrufen können</strong>.</p>
  </section>

  <section class="card panel">
    <h2>Verben mit eigener Form</h2>
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div class="scroll" role="region" aria-label="Konjunktiv-II-Formen" tabindex="0">
      <table>
        <thead><tr><th scope="col">Verb</th><th scope="col">Präteritum</th><th scope="col">ich, er/sie/es</th><th scope="col">du</th><th scope="col">wir, sie, Sie</th><th scope="col">ihr</th></tr></thead>
        <tbody>
          {#each OWN as v (v.inf)}
            <tr>
              <th scope="row">{v.inf}{#if v.own === 'beide'}<span class="mark" title="auch mit würde">*</span>{/if}</th>
              <td>{v.pret}</td>
              <td><strong>{konjunktiv2(v, 'er')}</strong></td>
              <td>{konjunktiv2(v, 'du')}</td>
              <td>{konjunktiv2(v, 'wir')}</td>
              <td>{konjunktiv2(v, 'ihr')}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
    <p>* „würde kommen“, „würde finden“ usw. sind genauso richtig. Bei du und ihr fällt das -e- oft weg: du kämst.</p>
    <p>Regelmäßige Verben haben keine besondere Form: „ich kaufte“ sieht aus wie das Präteritum, deshalb sagt man „ich würde kaufen“.</p>
  </section>

  <section class="card panel">
    <h2>Passiv in allen Zeiten</h2>
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div class="scroll" role="region" aria-label="Passivformen" tabindex="0">
      <table>
        <thead><tr><th scope="col"><span class="sr">Zeit</span></th><th scope="col">das Auto …</th><th scope="col">die Autos …</th></tr></thead>
        <tbody>{#each PASSIV as t (t.name)}<tr><th scope="row">{t.name}</th><td>{t.sg}</td><td>{t.pl}</td></tr>{/each}</tbody>
      </table>
    </div>
    <p>Im Passiv heißt es <strong>worden</strong>: Das Auto ist repariert <strong>worden</strong>. „Geworden“ gehört zum Vollverb: Sie ist Ärztin <strong>geworden</strong>.</p>
    <p><strong>Vorgang</strong> (werden): Die Tür wird gerade geschlossen, jemand macht es. <strong>Zustand</strong> (sein): Die Tür ist seit gestern geschlossen, man sieht nur das Ergebnis.</p>
  </section>

  <section class="card panel">
    <h2>Aktiv → Passiv</h2>
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div class="scroll" role="region" aria-label="Aktiv und Passiv im Vergleich" tabindex="0">
      <table>
        <thead><tr><th scope="col">Aktiv</th><th scope="col">Passiv</th></tr></thead>
        <tbody>
          <tr><td>Akkusativ-Objekt: Er repariert <strong>den Wagen</strong>.</td><td>Subjekt: <strong>Der Wagen</strong> wird repariert.</td></tr>
          <tr><td>Dativ-Objekt: Er hilft <strong>mir</strong>.</td><td>bleibt Dativ: <strong>Mir</strong> wird geholfen.</td></tr>
          <tr><td>beide: Er schenkt <strong>dem Kind</strong> <strong>einen Ball</strong>.</td><td><strong>Dem Kind</strong> wird <strong>ein Ball</strong> geschenkt.</td></tr>
          <tr><td>kein Objekt: Alle tanzen.</td><td>Es <strong>wird</strong> getanzt. Hier <strong>wird</strong> getanzt.</td></tr>
          <tr><td>Subjekt: <strong>Der Mechaniker</strong> repariert den Wagen.</td><td>oft weg, sonst: <strong>vom Mechaniker</strong></td></tr>
        </tbody>
      </table>
    </div>
    <p>Ohne Nominativ steht das Verb immer in der 3. Person Singular: Den Kindern <strong>wird</strong> geholfen.</p>
    <p><strong>von + Dativ</strong>: Wer macht es? von meiner Oma. <strong>durch + Akkusativ</strong>: Wodurch? durch einen Neustart.</p>
    <p><strong>Kein Passiv</strong> bei haben, bekommen, kosten, gehören, enthalten, kennen und bei Verben wie passieren, entstehen, verschwinden: Was <strong>ist</strong> passiert?</p>
    <p><strong>Statt Passiv</strong> geht oft „man“: Hier spricht <strong>man</strong> Deutsch.</p>
  </section>
</div>

<style>
  .sheet { display: flex; flex-direction: column; gap: var(--space-4); }
  .back { align-self: flex-start; }
  .panel { padding: var(--space-5); display: flex; flex-direction: column; gap: var(--space-3); min-width: 0; }
  @media (max-width: 600px) { .panel { padding: var(--space-4); } }
  h2 { margin: 0; font-size: var(--text-lg); }
  p { margin: 0; max-width: 70ch; }
  .cases { margin: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr)); gap: var(--space-3); }
  .cases dt { font-weight: 650; }
  .cases dd { margin: 0; color: var(--text-muted); }
  .scroll { overflow-x: auto; }
  table { border-collapse: collapse; width: 100%; font-size: var(--text-sm); }
  th, td { text-align: left; vertical-align: top; padding: 0.4rem 0.7rem 0.4rem 0; border-bottom: 1px solid var(--border); }
  thead th { color: var(--text-muted); font-weight: 600; }
  .mark { color: var(--text-muted); }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
</style>
