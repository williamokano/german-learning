<script lang="ts">
  import { createTrainerService } from '@core/index';
  import type { TrainerMode } from '@core/engine/trainer';
  import { STEP_NAME, buildCard, hatVorsilbe, isPerfekt, isPraet, isStark, type VergPattern } from '@core/engine/trainers/perfekt';
  import TrainerShell from '../TrainerShell.svelte';
  import Spickzettel from './Spickzettel.svelte';

  let { patterns }: { patterns: VergPattern[] } = $props();

  const service = createTrainerService('perfekt');
  const modes: TrainerMode<VergPattern>[] = [
    { id: 'hilfsverb', title: 'haben oder sein?', desc: 'Nur das Hilfsverb: ich habe oder ich bin', filter: isPerfekt, schedule: false },
    { id: 'stark', title: 'Starke Verben', desc: 'Neuer Stamm: getrunken, gegangen, gebracht', filter: isStark },
    { id: 'vorsilben', title: 'Trennbar & untrennbar', desc: 'eingekauft, aber verkauft und studiert', filter: hatVorsilbe },
    { id: 'partizip', title: 'Nur Partizip', desc: 'Das Hilfsverb steht da, du bildest das Partizip II', filter: isPerfekt, schedule: false },
    { id: 'praeteritum', title: 'Präteritum', desc: 'war, hatte, konnte, ging, fand, gab', filter: isPraet },
    { id: 'endlos', title: 'Endlos', desc: 'Alles gemischt, bis du aufhörst', endless: true },
  ];
</script>

<TrainerShell {service} {patterns} {modes} stepNames={STEP_NAME} {buildCard} sheetDesc="Regeln und alle Verben mit Stammformen">
  {#snippet sheet(stats, onExit)}<Spickzettel {patterns} {stats} {onExit} />{/snippet}
</TrainerShell>
