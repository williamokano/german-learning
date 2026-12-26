<script lang="ts">
  // Reference sheet. The ending tables come from the same declension code as the exercises.
  import type { PraepPattern } from '@core/content/praepositionen';
  import { GENUS_NAME, KASUS_NAME, declinePhrase, type Genus, type Kasus } from '@core/engine/deklination';
  import { boxOf, type QuestionStat } from '@core/engine/einbuergerung-learn';
  import { NUR_AKKUSATIV, NUR_DATIV, NUR_GENITIV, WECHSEL, solvedSentence } from '@core/engine/praepositionen';

  let { patterns, stats, onExit }: { patterns: PraepPattern[]; stats: Record<string, QuestionStat>; onExit: () => void } = $props();

  const GENERA: Genus[] = ['m', 'n', 'f', 'p'];
  const KASUS: Kasus[] = ['nom', 'akk', 'dat', 'gen'];
  const TABLES: { title: string; det: Record<Genus, string | null> }[] = [
    { title: 'Mit der, die, das', det: { m: 'der', n: 'das', f: 'die', p: 'die' } },
    { title: 'Mit mein, kein, ein', det: { m: 'mein', n: 'mein', f: 'meine', p: 'meine' } },
    { title: 'Ohne Artikel', det: { m: null, n: null, f: null, p: null } },
  ];
  const PAIRS = [
    ['liegen, lag, gelegen', 'legen, legte, gelegt'],
    ['stehen, stand, gestanden', 'stellen, stellte, gestellt'],
    ['sitzen, saß, gesessen', '(sich) setzen, setzte, gesetzt'],
    ['hängen, hing, gehangen', 'hängen, hängte, gehängt'],
  ];

  let query = $state('');
  const combos = $derived(
    patterns
      .filter(p => p.kind === 'verb' || p.kind === 'nomen' || p.kind === 'adjektiv')
      .toSorted((a, b) => a.word.replace(/^sich /, '').localeCompare(b.word.replace(/^sich /, ''), 'de')),
  );
  const shown = $derived.by(() => {
    const q = query.trim().toLowerCase();
    return q ? combos.filter(p => `${p.word} ${p.prep} ${p.en}`.toLowerCase().includes(q)) : combos;
  });
</script>

<div class="sheet">
  <button type="button" class="btn btn-ghost btn-sm back" onclick={onExit}>← Zurück</button>

  <section class="card panel">
    <h2>Welcher Kasus?</h2>
    <dl class="cases">
      <div><dt>Immer Dativ</dt><dd>{NUR_DATIV.join(', ')}</dd></div>
      <div><dt>Immer Akkusativ</dt><dd>{NUR_AKKUSATIV.join(', ')}</dd></div>
      <div><dt>Genitiv</dt><dd>{NUR_GENITIV.join(', ')}</dd></div>
      <div><dt>Wechselpräpositionen</dt><dd>{WECHSEL.join(', ')}</dd></div>
    </dl>
  </section>

  <section class="card panel">
    <h2>Wo oder wohin?</h2>
    <p><strong>Wo?</strong> → Dativ: Ich bin <strong>im</strong> Park. <strong>Wohin?</strong> → Akkusativ: Ich gehe <strong>in den</strong> Park. <strong>Wann?</strong> → Dativ: <strong>in einer</strong> Woche.</p>
    <p>Bewegung allein reicht nicht. „Ich laufe <strong>im</strong> Park“ heißt: Ich bin schon dort (Wo?). Entscheidend ist, ob es ein neues Ziel gibt.</p>
    <div class="scroll">
      <table>
        <thead><tr><th scope="col">Zustand: Wo? + Dativ</th><th scope="col">Bewegung: Wohin? + Akkusativ</th></tr></thead>
        <tbody>{#each PAIRS as [a, b] (a)}<tr><td>{a}</td><td>{b}</td></tr>{/each}</tbody>
      </table>
    </div>
    <p>Bei festen Verbindungen (warten <strong>auf</strong>, denken <strong>an</strong>) hilft die Wo/Wohin-Frage nicht. Faustregel: <strong>auf</strong> und <strong>über</strong> stehen dann meistens mit Akkusativ, <strong>vor</strong> mit Dativ.</p>
  </section>

  <section class="card panel">
    <h2>Endungen</h2>
    {#each TABLES as t (t.title)}
      <h3>{t.title}</h3>
      <div class="scroll">
        <table>
          <thead><tr><th scope="col"><span class="sr">Kasus</span></th>{#each GENERA as g (g)}<th scope="col">{GENUS_NAME[g]}</th>{/each}</tr></thead>
          <tbody>
            {#each KASUS as k (k)}
              <tr><th scope="row">{KASUS_NAME[k]}</th>{#each GENERA as g (g)}<td>{declinePhrase(t.det[g], 'neu', g, k)}</td>{/each}</tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/each}
    <p>Im Dativ Plural bekommt auch das Nomen ein <strong>-n</strong>: mit den Kinder<strong>n</strong> (nicht nach -n oder -s). Im Genitiv maskulin und neutral ein <strong>-(e)s</strong>: wegen des Regen<strong>s</strong>.</p>
    <p>Kurzformen: im, ins, am, ans, zum, zur, vom, beim.</p>
  </section>

  <section class="card panel">
    <h2>Verben, Nomen und Adjektive mit Präposition</h2>
    <input type="search" bind:value={query} placeholder="Suchen: warten, auf, afraid …" aria-label="Verbindungen durchsuchen" />
    <p class="muted" role="status">{shown.length} von {combos.length}</p>
    <div class="scroll">
      <table>
        <thead><tr><th scope="col">Verbindung</th><th scope="col">Kasus</th><th scope="col">Beispiel</th><th scope="col">Fach</th></tr></thead>
        <tbody>
          {#each shown as p (p.id)}
            {@const s = stats[p.id]}
            <tr>
              <td>{p.word} <strong>{p.prep}</strong><span class="en" lang="en">{p.en}</span></td>
              <td>{KASUS_NAME[p.kasus]}</td>
              <td>{solvedSentence(p.sentences[0]!, p.kasus)}</td>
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
  input { font: inherit; font-size: var(--text-md); padding: 0.5rem 0.8rem; border-radius: var(--radius); border: 1.5px solid var(--border-input); background: var(--surface); color: var(--text); }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
</style>
