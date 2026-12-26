<script lang="ts">
  import { createTrainerService } from '@core/index';
  import { STEP_NAME, buildCard, isKind, parseArtikel, type ArtikelPattern, type ArtikelTexts } from '@core/engine/trainers/artikel';
  import type { TrainerMode } from '@core/engine/trainer';
  import TrainerShell from '../TrainerShell.svelte';
  import Spickzettel from './Spickzettel.svelte';

  let { texts }: { texts: ArtikelTexts } = $props();

  const service = createTrainerService('artikel');
  const patterns = $derived(parseArtikel(texts));

  const modes: TrainerMode<ArtikelPattern>[] = [
    { id: 'regeln', title: 'Endungen & Regeln', desc: '-ung, -chen, -er, Wochentage, zusammengesetzte Nomen', filter: isKind('regel') },
    { id: 'ausnahmen', title: 'Ausnahmen', desc: 'das Fenster, der Käse, die Butter', filter: isKind('ausnahme') },
    { id: 'woerter', title: 'Alltagswörter', desc: 'Häufige Nomen ohne sichere Regel, mit Plural', filter: isKind('wort') },
    { id: 'bedeutung', title: 'Gleiches Wort, andere Bedeutung', desc: 'der See oder die See?', filter: isKind('bedeutung') },
    { id: 'artikel', title: 'Nur Artikel', desc: 'Schnell: der, die oder das?', schedule: false },
    { id: 'endlos', title: 'Endlos', desc: 'Alles gemischt, bis du aufhörst', endless: true },
  ];
</script>

<TrainerShell
  {service} {patterns} {modes} stepNames={STEP_NAME}
  buildCard={(p, seen, mode) => buildCard(p, seen, { articleOnly: mode === 'artikel' })}
  sheetDesc="Alle Regeln mit Ausnahmen und die Wörterliste"
>
  {#snippet sheet(stats, onExit)}<Spickzettel {patterns} {stats} {onExit} />{/snippet}
</TrainerShell>
