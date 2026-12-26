<script lang="ts">
  import { createTrainerService } from '@core/index';
  import type { TrainerMode } from '@core/engine/trainer';
  import { STEP_NAME, buildCard, inTrack, type DeklPattern } from '@core/engine/trainers/deklination';
  import TrainerShell from '../TrainerShell.svelte';
  import Spickzettel from './Spickzettel.svelte';

  let { patterns }: { patterns: DeklPattern[] } = $props();

  const service = createTrainerService('deklination');
  const modes: TrainerMode<DeklPattern>[] = [
    { id: 'verben', title: 'Wen oder wem?', desc: 'Subjekt, Objekt und Verben mit Dativ: helfen, gefallen, geben', filter: inTrack('verben') },
    { id: 'adjektive', title: 'Adjektivendungen', desc: 'der neue, ein neuer, neue: Wer zeigt den Kasus?', filter: inTrack('adjektive') },
    { id: 'pronomen', title: 'Pronomen & Artikelwörter', desc: 'mich/mir, sich, einer/keiner, dieser/jeder', filter: inTrack('pronomen') },
    { id: 'genitiv', title: 'Genitiv & n-Deklination', desc: 'das Auto meines Bruders, dem Kollegen', filter: inTrack('genitiv') },
    { id: 'form', title: 'Nur Formen', desc: 'Kasus und Genus stehen da, du bildest die Form', schedule: false },
    { id: 'endlos', title: 'Endlos', desc: 'Alles gemischt, bis du aufhörst', endless: true },
  ];
</script>

<TrainerShell
  {service} {patterns} {modes} stepNames={STEP_NAME}
  buildCard={(p, seen, mode) => buildCard(p, seen, { formOnly: mode === 'form' })}
  sheetDesc="Tabellen, Verben mit Dativ und n-Deklination zum Nachschlagen"
>
  {#snippet sheet(stats, onExit)}<Spickzettel {patterns} {stats} {onExit} />{/snippet}
</TrainerShell>
