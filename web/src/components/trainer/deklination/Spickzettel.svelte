<script lang="ts">
  // Reference sheet. Every table comes from the same code as the exercises.
  import { explanationHtml } from '@core/content/einbuergerung';
  import { GENUS_NAME, KASUS_NAME, type Genus, type Kasus } from '@core/engine/deklination';
  import { boxOf, type QuestionStat } from '@core/engine/einbuergerung-learn';
  import { PERS, PERSON_LABEL, adjEnding, declineDet, declineIndef, solvedSentence, type DeklPattern } from '@core/engine/trainers/deklination';

  let { patterns, stats, onExit }: { patterns: DeklPattern[]; stats: Record<string, QuestionStat>; onExit: () => void } = $props();

  const GENERA: Genus[] = ['m', 'n', 'f', 'p'];
  const KASUS: Kasus[] = ['nom', 'akk', 'dat', 'gen'];
  const withAdj = (det: Record<Genus, string | null>) => (g: Genus, k: Kasus) =>
    [det[g] && declineDet(det[g], g, k), `neu${adjEnding(det[g], g, k)}`].filter(Boolean).join(' ');
  const TABLES: { title: string; text: string; cell: (g: Genus, k: Kasus) => string; cases?: Kasus[] }[] = [
    { title: 'Nach der, dieser, jeder, welcher, alle', text: 'Das Artikelwort zeigt den Kasus. Das Adjektiv hat nur -e oder -en.', cell: withAdj({ m: 'der', n: 'das', f: 'die', p: 'die' }) },
    { title: 'Nach ein, kein, mein, dein …', text: 'Hat das Artikelwort keine Endung (ein, mein), zeigt das Adjektiv den Kasus: ein neuer, ein neues.', cell: withAdj({ m: 'mein', n: 'mein', f: 'meine', p: 'meine' }) },
    { title: 'Ohne Artikel, nach viele, einige, zwei', text: 'Das Adjektiv hat die Endung von der, die, das. Ausnahme: Genitiv maskulin und neutral mit -en.', cell: withAdj({ m: null, n: null, f: null, p: null }) },
    { title: 'einer, keiner, meiner (ohne Nomen)', text: 'Immer mit Endung. Im Neutrum kurz: eins, keins, meins.', cell: (g, k) => declineIndef('mein', g, k), cases: ['nom', 'akk', 'dat'] },
  ];
  const PERSONS = Object.keys(PERS);

  const verbs = (kind: DeklPattern['kind']) => patterns.filter(p => p.kind === kind).toSorted((a, b) => a.name.localeCompare(b.name, 'de'));
  const VERB_LISTS = $derived([
    { title: 'Verben mit Dativ (Wem?)', text: 'Diese Liste musst du lernen. Die meisten anderen Verben haben den Akkusativ.', list: verbs('dativ') },
    { title: 'Verben mit Dativ und Akkusativ', text: 'Die Person steht im Dativ, die Sache im Akkusativ: Ich gebe **dem Kind** (Wem?) **einen Apfel** (Was?).', list: verbs('beide') },
    { title: 'Akkusativ, auch wenn es nach „wem“ klingt', text: 'Hier ist auch die Person ein direktes Objekt (Wen?).', list: verbs('akk') },
  ]);
</script>

<div class="sheet">
  <button type="button" class="btn btn-ghost btn-sm back" onclick={onExit}>← Zurück</button>

  <section class="card panel">
    <h2>Welcher Kasus?</h2>
    <dl class="cases">
      <div><dt>Nominativ: Wer? Was?</dt><dd>Subjekt, und nach sein, werden, bleiben: Das ist <strong>mein</strong> Bruder.</dd></div>
      <div><dt>Akkusativ: Wen? Was?</dt><dd>Direktes Objekt, es gibt, Zeit ohne Präposition: <strong>jeden</strong> Tag.</dd></div>
      <div><dt>Dativ: Wem?</dt><dd>Person bei geben, zeigen, sagen; helfen, danken, gefallen …</dd></div>
      <div><dt>Genitiv: Wessen?</dt><dd>Nomen, das ein anderes Nomen erklärt: das Auto <strong>meines</strong> Bruders.</dd></div>
    </dl>
    <p>Die Position hilft nicht: <strong>Den Mann</strong> kenne ich. Hier steht das Objekt vor dem Verb, das Subjekt ist „ich“.</p>
  </section>

  <section class="card panel">
    <h2>Endungen</h2>
    <p>Eine Regel für alles: Der Kasus muss <strong>einmal</strong> sichtbar sein. Zeigt ihn das Artikelwort, hat das Adjektiv nur -e oder -en. Sonst zeigt ihn das Adjektiv.</p>
    {#each TABLES as t (t.title)}
      <h3>{t.title}</h3>
      <p class="muted">{t.text}</p>
      <div class="scroll">
        <table>
          <thead><tr><th scope="col"><span class="sr">Kasus</span></th>{#each GENERA as g (g)}<th scope="col">{GENUS_NAME[g]}</th>{/each}</tr></thead>
          <tbody>
            {#each t.cases ?? KASUS as k (k)}
              <tr><th scope="row">{KASUS_NAME[k]}</th>{#each GENERA as g (g)}<td>{t.cell(g, k)}</td>{/each}</tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/each}
    <p>Das Nomen ändert sich selten: Dativ Plural mit <strong>-n</strong> (den Kinder<strong>n</strong>, aber: den Autos), Genitiv maskulin und neutral mit <strong>-(e)s</strong> (des Film<strong>s</strong>, des Haus<strong>es</strong>).</p>
  </section>

  <section class="card panel">
    <h2>n-Deklination</h2>
    <p>Manche maskulinen Nomen haben überall <strong>-(e)n</strong>, nur nicht im Nominativ Singular: der Kollege, den Kollege<strong>n</strong>, dem Kollege<strong>n</strong>, des Kollege<strong>n</strong>.</p>
    <dl class="cases">
      <div><dt>Männlich auf -e</dt><dd>Kollege, Kunde, Junge, Neffe, Zeuge, Experte, Löwe</dd></div>
      <div><dt>-ent, -ant, -ist</dt><dd>Student, Patient, Präsident, Elefant, Polizist, Tourist</dd></div>
      <div><dt>Einzelne Wörter</dt><dd>Herr (den Herr<strong>n</strong>), Nachbar, Mensch, Bär</dd></div>
      <div><dt>Genitiv mit -ns</dt><dd>der Name, des Name<strong>ns</strong>; der Gedanke, des Gedanke<strong>ns</strong></dd></div>
    </dl>
  </section>

  <section class="card panel">
    <h2>Personalpronomen und Reflexivpronomen</h2>
    <div class="scroll">
      <table>
        <thead><tr><th scope="col">Nominativ</th><th scope="col">Akkusativ</th><th scope="col">Dativ</th></tr></thead>
        <tbody>{#each PERSONS as p (p)}<tr><th scope="row">{PERSON_LABEL[p] ?? p}</th><td>{PERS[p]!.akk}</td><td>{PERS[p]!.dat}</td></tr>{/each}</tbody>
      </table>
    </div>
    <p>Reflexiv bei er, sie, es, Sie: immer <strong>sich</strong>. Sonst dieselben Formen: Ich wasche <strong>mich</strong>. Gibt es noch ein Akkusativobjekt, steht der Dativ: Ich wasche <strong>mir</strong> die Hände.</p>
  </section>

  <section class="card panel">
    <h2>Welches Verb hat welchen Kasus?</h2>
    {#each VERB_LISTS as v (v.title)}
      <h3>{v.title}</h3>
      <!-- eslint-disable-next-line svelte/no-at-html-tags -- explanationHtml escapes everything first -->
      <p class="muted">{@html explanationHtml(v.text)}</p>
      <div class="scroll">
        <table>
          <thead><tr><th scope="col">Verb</th><th scope="col">Beispiel</th><th scope="col">Fach</th></tr></thead>
          <tbody>
            {#each v.list as p (p.id)}
              {@const s = stats[p.id]}
              <tr>
                <td>{p.name}<span class="en" lang="en">{p.text}</span></td>
                <!-- eslint-disable-next-line svelte/no-at-html-tags -- explanationHtml escapes everything first -->
                <td>{@html explanationHtml(solvedSentence(p.sentences[0]!))}</td>
                <td>{s ? boxOf(s) || 'Lernen' : 'neu'}</td>
              </tr>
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
  .cases { margin: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr)); gap: var(--space-3); }
  .cases dt { font-weight: 650; }
  .cases dd { margin: 0; color: var(--text-muted); }
  .scroll { overflow-x: auto; }
  table { border-collapse: collapse; width: 100%; font-size: var(--text-sm); }
  th, td { text-align: left; vertical-align: top; padding: 0.4rem 0.7rem 0.4rem 0; border-bottom: 1px solid var(--border); }
  thead th { color: var(--text-muted); font-weight: 600; }
  .en { display: block; font-style: italic; color: var(--text-muted); }
  .muted { color: var(--text-muted); font-size: var(--text-sm); }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
</style>
