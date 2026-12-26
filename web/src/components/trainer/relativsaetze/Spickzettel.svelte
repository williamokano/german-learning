<script lang="ts">
  // Reference sheet; the table comes from the same function as the exercises.
  import { GENUS_NAME, KASUS_NAME, type Genus, type Kasus } from '@core/engine/deklination';
  import { relativePronoun } from '@core/engine/trainers/relativsaetze';

  let { onExit }: { onExit: () => void } = $props();

  const GENERA: Genus[] = ['m', 'n', 'f', 'p'];
  const KASUS: Kasus[] = ['nom', 'akk', 'dat', 'gen'];
  /** Forms that differ from the definite article. */
  const SPECIAL = ['denen', 'dessen', 'deren'];
  const WORDS = [
    ['alles, nichts, etwas, vieles, das', 'was', 'Das ist alles, was ich weiß.'],
    ['Superlativ ohne Nomen, das Erste, das Einzige', 'was', 'Das ist das Beste, was mir passiert ist.'],
    ['Nomen (auch mit Superlativ)', 'der, die, das …', 'Das ist das beste Eis, das ich kenne.'],
    ['der ganze Satz davor', 'was', 'Er kommt zu spät, was mich nervt.'],
    ['Pronomen oder ganzer Satz + Präposition', 'worüber, womit …', 'Es gibt nichts, wovor du Angst haben musst.'],
    ['Ort (Wo?)', 'wo oder in dem / in der', 'Das ist das Café, wo wir uns treffen.'],
    ['Stadt, Land, dort, überall (Wo?)', 'wo', 'Sie lebt in Leipzig, wo sie studiert.'],
  ];
</script>

<div class="sheet">
  <button type="button" class="btn btn-ghost btn-sm back" onclick={onExit}>← Zurück</button>

  <section class="card panel">
    <h2>Drei Fragen</h2>
    <ol>
      <li><strong>Welches Wort ist gemeint?</strong> Das Bezugswort bestimmt Genus und Zahl: die Frau → feminin.</li>
      <li><strong>Welche Rolle hat es im Relativsatz?</strong> Nur der Relativsatz bestimmt den Kasus, nicht der Hauptsatz: Ich helfe der Frau → Dativ.</li>
      <li><strong>Welches Pronomen?</strong> Feminin + Dativ → <strong>der</strong>: Die Frau, <strong>der</strong> ich helfe, ist neu hier.</li>
    </ol>
  </section>

  <section class="card panel">
    <h2>Relativpronomen</h2>
    <div class="scroll">
      <table>
        <thead><tr><th scope="col"><span class="sr">Kasus</span></th>{#each GENERA as g (g)}<th scope="col">{GENUS_NAME[g]}</th>{/each}</tr></thead>
        <tbody>
          {#each KASUS as k (k)}
            <tr>
              <th scope="row">{KASUS_NAME[k]}</th>
              {#each GENERA as g (g)}{@const w = relativePronoun(g, k)}<td>{#if SPECIAL.includes(w)}<mark>{w}</mark>{:else}{w}{/if}</td>{/each}
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
    <p>Fast wie der bestimmte Artikel. Nur die markierten Formen sind anders: <strong>denen</strong>, <strong>dessen</strong>, <strong>deren</strong>.</p>
    <p><strong>welcher, welche, welches</strong> sind auch richtig, aber klingen formeller. Im Genitiv gibt es nur dessen und deren.</p>
  </section>

  <section class="card panel">
    <h2>Welcher Kasus?</h2>
    <dl>
      <div><dt>Nominativ</dt><dd>Das Subjekt fehlt: der Mann, <strong>der</strong> dort steht</dd></div>
      <div><dt>Akkusativ</dt><dd>Wen oder was? Der Mann, <strong>den</strong> ich kenne</dd></div>
      <div><dt>Dativ</dt><dd>Wem? Der Mann, <strong>dem</strong> ich helfe (danken, gehören, gefallen, antworten …)</dd></div>
      <div><dt>Genitiv</dt><dd>Wessen? Der Mann, <strong>dessen</strong> Auto hier steht. Danach kommt kein Artikel.</dd></div>
      <div><dt>Präposition</dt><dd>Sie steht vor dem Pronomen und bestimmt den Kasus: der Bus, <strong>auf den</strong> ich warte</dd></div>
    </dl>
  </section>

  <section class="card panel">
    <h2>was, wo oder das?</h2>
    <div class="scroll">
      <table>
        <thead><tr><th scope="col">Bezug</th><th scope="col">Relativwort</th><th scope="col">Beispiel</th></tr></thead>
        <tbody>{#each WORDS as [a, b, c] (a)}<tr><td>{a}</td><td><strong>{b}</strong></td><td>{c}</td></tr>{/each}</tbody>
      </table>
    </div>
    <p>Nach <strong>etwas</strong> ist auch <strong>das</strong> richtig: etwas, das mir gefällt.</p>
    <p>„Der Mann, wo dort steht“ hört man in manchen Regionen. In der Standardsprache ist es falsch.</p>
  </section>

  <section class="card panel">
    <h2>Komma und Verb</h2>
    <p>Vor dem Relativsatz steht immer ein Komma. Geht der Hauptsatz danach weiter, steht auch am Ende eins: Der Film<strong>,</strong> den wir gesehen haben<strong>,</strong> war gut.</p>
    <p>Das konjugierte Verb steht ganz am Ende:</p>
    <ul>
      <li>Perfekt: das Buch, das ich gelesen <strong>habe</strong></li>
      <li>Modalverb: das Buch, das ich lesen <strong>muss</strong></li>
      <li>Trennbares Verb: der Gast, den ich <strong>abhole</strong> (zusammengeschrieben)</li>
    </ul>
    <p>Das Pronomen kommt nur einmal vor: der Gast, den ich abhole (nicht: „den ich ihn abhole“).</p>
  </section>
</div>

<style>
  .sheet { display: flex; flex-direction: column; gap: var(--space-4); }
  .back { align-self: flex-start; }
  .panel { padding: var(--space-5); display: flex; flex-direction: column; gap: var(--space-3); min-width: 0; }
  @media (max-width: 600px) { .panel { padding: var(--space-4); } }
  h2 { margin: 0; font-size: var(--text-lg); }
  p { margin: 0; max-width: 70ch; }
  ol, ul { margin: 0; padding-left: 1.3rem; display: flex; flex-direction: column; gap: var(--space-2); max-width: 70ch; }
  dl { margin: 0; display: flex; flex-direction: column; gap: var(--space-2); }
  dt { font-weight: 650; }
  dd { margin: 0; color: var(--text-muted); }
  .scroll { overflow-x: auto; }
  table { border-collapse: collapse; width: 100%; font-size: var(--text-sm); }
  th, td { text-align: left; vertical-align: top; padding: 0.4rem 0.7rem 0.4rem 0; border-bottom: 1px solid var(--border); }
  /* All four columns fit on a phone: Plural holds the forms to remember. */
  @media (max-width: 600px) { table { font-size: var(--text-xs); } th, td { padding-right: 0.3rem; } }
  thead th { color: var(--text-muted); font-weight: 600; }
  mark { padding: 0 0.25rem; border-radius: var(--radius-sm); background: var(--info-bg); color: var(--info-fg); font-weight: 650; }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
</style>
