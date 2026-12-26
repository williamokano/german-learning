<script lang="ts">
  // Reference sheet, generated from the same patterns and declension code as the exercises.
  import { GENUS_NAME, KASUS_NAME, declineDeterminer, type Genus, type Kasus } from '@core/engine/deklination';
  import { boxOf, type QuestionStat } from '@core/engine/einbuergerung-learn';
  import { ARTICLES, examples, isKind, type ArtikelPattern, type Reliability } from '@core/engine/trainers/artikel';

  let { patterns, stats, onExit }: { patterns: ArtikelPattern[]; stats: Record<string, QuestionStat>; onExit: () => void } = $props();

  const NAME = { der: 'maskulin', die: 'feminin', das: 'neutral' } as const;
  const RANK: Record<Reliability, number> = { immer: 0, 'fast immer': 1, meistens: 2 };
  const GENERA: Genus[] = ['m', 'f', 'n'];
  const KASUS: Kasus[] = ['nom', 'akk', 'dat'];
  const DETS = [
    { title: 'der, die, das', det: 'der' },
    { title: 'ein, mein, kein', det: 'ein' },
  ];

  const rules = $derived(patterns.filter(isKind('regel')).toSorted((a, b) => RANK[a.reliability!] - RANK[b.reliability!]));
  const homonyms = $derived(patterns.filter(isKind('bedeutung')));
  const words = $derived(patterns.filter(isKind('wort')));

  let query = $state('');
  const shown = $derived.by(() => {
    const q = query.trim().toLowerCase();
    return q ? words.filter(p => `${p.article} ${p.title} ${p.plural ?? ''} ${p.en} ${p.topic}`.toLowerCase().includes(q)) : words;
  });
</script>

<div class="sheet">
  <button type="button" class="btn btn-ghost btn-sm back" onclick={onExit}>← Zurück</button>

  {#each ARTICLES as a (a)}
    <section class="card panel">
      <h2>{a} <small>{NAME[a]}</small></h2>
      <div class="scroll">
        <table>
          <thead><tr><th scope="col">Signal</th><th scope="col">Wie sicher?</th><th scope="col">Beispiele</th><th scope="col">Aber</th></tr></thead>
          <tbody>
            {#each rules.filter(r => r.article === a) as r (r.id)}
              <tr><th scope="row">{r.title}</th><td>{r.reliability}</td><td>{examples(r).join(', ')}</td><td>{r.except ?? '–'}</td></tr>
            {/each}
          </tbody>
        </table>
      </div>
    </section>
  {/each}

  <section class="card panel">
    <h2>Noch mehr Regeln</h2>
    <p><strong>Zusammengesetzte Nomen:</strong> Der letzte Teil entscheidet. Das Haus + <strong>die Tür</strong> = <strong>die</strong> Haustür.</p>
    <p><strong>Andere Nomen auf -er:</strong> meistens <strong>der</strong> (der Teller, der Koffer). Aber: das Zimmer, das Fenster, das Wasser, das Messer, die Butter, die Nummer, die Mauer.</p>
    <p><strong>Familie:</strong> Der Artikel passt zur Person: <strong>der</strong> Onkel, <strong>die</strong> Tante.</p>
    <p><strong>Fester Artikel:</strong> <strong>die</strong> Person, <strong>der</strong> Mensch, <strong>der</strong> Gast, <strong>das</strong> Kind, <strong>das</strong> Mitglied, egal wer gemeint ist.</p>
  </section>

  <section class="card panel">
    <h2>Der Artikel im Satz</h2>
    {#each DETS as t (t.det)}
      <h3>{t.title}</h3>
      <div class="scroll">
        <table>
          <thead><tr><th scope="col"><span class="sr">Kasus</span></th>{#each GENERA as g (g)}<th scope="col">{GENUS_NAME[g]}</th>{/each}</tr></thead>
          <tbody>
            {#each KASUS as k (k)}
              <tr><th scope="row">{KASUS_NAME[k]}</th>{#each GENERA as g (g)}<td>{declineDeterminer(t.det, g, k)}</td>{/each}</tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/each}
    <p>Im Akkusativ ändert sich nur maskulin: der → <strong>den</strong>. Im Dativ sind maskulin und neutral gleich: <strong>dem</strong>.</p>
  </section>

  <section class="card panel">
    <h2>Gleiches Wort, andere Bedeutung</h2>
    <div class="scroll">
      <table>
        <thead><tr><th scope="col">Nomen</th><th scope="col">Bedeutung</th></tr></thead>
        <tbody>
          {#each homonyms as p (p.id)}
            {#each p.meanings as m (m.article)}
              <tr><td><strong>{m.article}</strong> {p.title}</td><td>{m.text}</td></tr>
            {/each}
          {/each}
        </tbody>
      </table>
    </div>
  </section>

  <section class="card panel">
    <h2>Alltagswörter</h2>
    <input type="search" bind:value={query} placeholder="Suchen: Löffel, Küche, spoon …" aria-label="Wörter durchsuchen" />
    <p class="muted" role="status">{shown.length} von {words.length}</p>
    <div class="scroll">
      <table>
        <thead><tr><th scope="col">Nomen</th><th scope="col">Plural</th><th scope="col">Thema</th><th scope="col">Fach</th></tr></thead>
        <tbody>
          {#each shown as p (p.id)}
            {@const s = stats[p.id]}
            <tr>
              <td><strong>{p.article}</strong> {p.title}<span class="en" lang="en">{p.en}</span></td>
              <td>{p.plural ? `die ${p.plural}` : '–'}</td>
              <td>{p.topic}</td>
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
  h2 small { font-size: var(--text-sm); font-weight: 500; color: var(--text-muted); }
  h3 { margin: var(--space-2) 0 0; font-size: var(--text-md); }
  p { margin: 0; max-width: 70ch; }
  .scroll { overflow-x: auto; }
  table { border-collapse: collapse; width: 100%; font-size: var(--text-sm); }
  th, td { text-align: left; vertical-align: top; padding: 0.4rem 0.7rem 0.4rem 0; border-bottom: 1px solid var(--border); }
  thead th { color: var(--text-muted); font-weight: 600; }
  .en { display: block; font-style: italic; color: var(--text-muted); }
  .muted { color: var(--text-muted); font-size: var(--text-sm); }
  input { font: inherit; font-size: var(--text-md); padding: 0.5rem 0.8rem; border-radius: var(--radius); border: 1.5px solid var(--border-input); background: var(--surface); color: var(--text); }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
</style>
