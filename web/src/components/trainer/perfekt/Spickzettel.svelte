<script lang="ts">
  // Reference sheet. Verb table and Präteritum endings come from the same code as the exercises.
  import { boxOf, type QuestionStat } from '@core/engine/einbuergerung-learn';
  import { PERSONEN, TYP_LABEL, auxOf, conjugate, isPerfekt, typOf, type Person, type Typ, type VergPattern } from '@core/engine/trainers/perfekt';

  let { patterns, stats, onExit }: { patterns: VergPattern[]; stats: Record<string, QuestionStat>; onExit: () => void } = $props();

  const TYPEN: [Typ, string, string][] = [
    ['ge-t', 'regelmäßige Verben', 'gekauft, gearbeitet, geöffnet'],
    ['ge-en', 'starke Verben', 'getrunken, gegangen, geschrieben'],
    ['gemischt', 'gemischte Verben', 'gebracht, gedacht, gewusst, gekannt'],
    ['mitte', 'trennbare Vorsilbe: ab-, an-, auf-, aus-, ein-, mit-, zu-, zurück- …', 'eingekauft, aufgestanden, mitgebracht'],
    ['ohne', 'be-, emp-, ent-, er-, ge-, ver-, zer- und Verben auf -ieren (nicht verlieren: das hat ver-)', 'besucht, verstanden, studiert'],
  ];
  const PERSON_NAME: Record<Person, string> = { ich: 'ich, er/sie/es', du: 'du', wir: 'wir, sie/Sie', ihr: 'ihr' };
  const BEISPIELE = ['machte', 'konnte', 'hatte', 'war', 'ging'];

  let query = $state('');
  const verben = $derived(
    patterns.filter(isPerfekt).toSorted((a, b) => a.word.replace(/^sich /, '').localeCompare(b.word.replace(/^sich /, ''), 'de')),
  );
  const shown = $derived.by(() => {
    const q = query.trim().toLowerCase();
    return q ? verben.filter(p => `${p.word} ${p.praet} ${auxOf(p) === 'sein' ? 'ist' : 'hat'} ${p.part} ${p.en}`.toLowerCase().includes(q)) : verben;
  });
</script>

<div class="sheet">
  <button type="button" class="btn btn-ghost btn-sm back" onclick={onExit}>← Zurück</button>

  <section class="card panel">
    <h2>haben oder sein?</h2>
    <dl class="cases">
      <div><dt>sein: neuer Ort</dt><dd>gehen, kommen, fahren, fliegen, ankommen, umziehen</dd></div>
      <div><dt>sein: neuer Zustand</dt><dd>aufwachen, einschlafen, werden, wachsen, sterben</dd></div>
      <div><dt>sein: einfach merken</dt><dd>sein, bleiben, passieren, geschehen, gelingen</dd></div>
      <div><dt>haben: alles andere</dt><dd>mit Akkusativobjekt, mit <strong>sich</strong>, Zustände ohne Änderung, Wetter</dd></div>
    </dl>
    <p>Aufpassen: Ich <strong>bin</strong> nach Köln gefahren (Ziel), aber ich <strong>habe</strong> das Auto gefahren (Akkusativobjekt). Wir <strong>sind</strong> umgezogen (neue Wohnung), aber ich <strong>habe</strong> mich umgezogen (andere Kleidung).</p>
    <p><strong>anfangen, beginnen, aufhören, zunehmen, abnehmen, heiraten</strong> stehen mit haben, obwohl sich etwas ändert.</p>
    <p><strong>stehen, sitzen, liegen</strong>: im Standarddeutschen mit haben (ich habe gestanden). In Süddeutschland, Österreich und der Schweiz sagt man auch „ich bin gestanden“. Dort ist das richtig.</p>
  </section>

  <section class="card panel">
    <h2>Partizip II</h2>
    <div class="scroll">
      <table>
        <thead><tr><th scope="col">Form</th><th scope="col">Welche Verben?</th><th scope="col">Beispiele</th></tr></thead>
        <tbody>{#each TYPEN as [t, wer, bsp] (t)}<tr><th scope="row">{TYP_LABEL[t]}</th><td>{wer}</td><td>{bsp}</td></tr>{/each}</tbody>
      </table>
    </div>
    <p>Betonung hilft: <strong>ein</strong>kaufen (Vorsilbe betont) ist trennbar → ein<strong>ge</strong>kauft. Ver<strong>kau</strong>fen (Vorsilbe nicht betont) ist untrennbar → verkauft.</p>
    <p><strong>über-, unter-, wieder-</strong> gibt es in beiden Gruppen. Untrennbar sind zum Beispiel übernachten, überweisen, unterschreiben und wiederholen.</p>
    <p>Endet der Stamm auf -t oder -d, kommt ein <strong>-e-</strong> dazu: gearbeit<strong>e</strong>t. Ebenso: geöffnet, geregnet.</p>
    <p>ss nach kurzem Vokal: gegessen, gelassen, gewusst, geschlossen, gemessen. ß nach langem Vokal: aß, ließ, maß, saß.</p>
  </section>

  <section class="card panel">
    <h2>Wortstellung</h2>
    <p>Hauptsatz: Hilfsverb auf Position 2, Partizip am Ende. Gestern <strong>habe</strong> ich lange <strong>gearbeitet</strong>.</p>
    <p>Nebensatz: erst das Partizip, dann das Hilfsverb. …, weil ich lange <strong>gearbeitet habe</strong>.</p>
  </section>

  <section class="card panel">
    <h2>Modalverben im Perfekt</h2>
    <p>Mit einem zweiten Verb stehen zwei Infinitive am Ende, immer mit <strong>haben</strong>: Ich <strong>habe</strong> nicht <strong>kommen können</strong>. Sie <strong>hat</strong> lange <strong>arbeiten müssen</strong>.</p>
    <p>Ebenso bei <strong>lassen</strong>: Ich habe mein Rad <strong>reparieren lassen</strong>.</p>
    <p>Im Nebensatz steht haben vor den zwei Infinitiven: …, weil ich nicht <strong>habe kommen können</strong>.</p>
    <p>Ohne zweites Verb gibt es ein normales Partizip: Das habe ich nicht <strong>gewollt</strong>.</p>
    <p>Einfacher und viel häufiger ist das Präteritum: Ich <strong>konnte</strong> nicht kommen.</p>
  </section>

  <section class="card panel">
    <h2>Präteritum</h2>
    <div class="scroll">
      <table>
        <thead><tr><th scope="col"><span class="sr">Person</span></th>{#each BEISPIELE as b (b)}<th scope="col">{b}</th>{/each}</tr></thead>
        <tbody>
          {#each PERSONEN as p (p)}<tr><th scope="row">{PERSON_NAME[p]}</th>{#each BEISPIELE as b (b)}<td>{conjugate(b, p)}</td>{/each}</tr>{/each}
        </tbody>
      </table>
    </div>
    <p>ich und er/sie/es haben immer dieselbe Form: ich ging, er ging.</p>
    <p>Beim Sprechen benutzt man meistens das Perfekt. Bei <strong>sein, haben</strong> und den Modalverben ist aber das Präteritum üblich: ich war, ich hatte, ich musste. In Berichten, Nachrichten und Geschichten steht oft das Präteritum, und im Norden hört man es auch beim Sprechen öfter.</p>
  </section>

  <section class="card panel">
    <h2>Alle Verben</h2>
    <input type="search" bind:value={query} placeholder="Suchen: gehen, ist, forget …" aria-label="Verben durchsuchen" />
    <p class="muted" role="status">{shown.length} von {verben.length}</p>
    <div class="scroll">
      <table>
        <thead><tr><th scope="col">Infinitiv</th><th scope="col">Präteritum</th><th scope="col">Perfekt</th><th scope="col">Bildung</th><th scope="col">Fach</th></tr></thead>
        <tbody>
          {#each shown as p (p.id)}
            {@const s = stats[p.id]}
            <tr>
              <td>{p.word}<span class="en" lang="en">{p.en}</span></td>
              <td>{p.praet}</td>
              <td>{auxOf(p) === 'sein' ? 'ist' : 'hat'} <strong>{p.part}</strong></td>
              <td>{TYP_LABEL[typOf(p)]}</td>
              <td>{s ? boxOf(s) || 'Lernen' : 'neu'}</td>
            </tr>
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
  .cases { margin: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr)); gap: var(--space-3); }
  .cases dt { font-weight: 650; }
  .cases dd { margin: 0; color: var(--text-muted); }
  .scroll { overflow-x: auto; }
  table { border-collapse: collapse; width: 100%; font-size: var(--text-sm); }
  th, td { text-align: left; vertical-align: top; padding: 0.4rem 0.7rem 0.4rem 0; border-bottom: 1px solid var(--border); }
  thead th { color: var(--text-muted); font-weight: 600; }
  .en { display: block; font-style: italic; color: var(--text-muted); }
  .muted { color: var(--text-muted); font-size: var(--text-sm); }
  input { font: inherit; font-size: var(--text-md); padding: 0.5rem 0.8rem; border-radius: var(--radius); border: 1.5px solid var(--border-input); background: var(--surface); color: var(--text); }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
</style>
