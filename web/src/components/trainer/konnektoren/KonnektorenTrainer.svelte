<script lang="ts">
  import { createTrainerService } from '@core/index';
  import { STEP_NAME, buildCard, canRecognise, inThema, type KonnPattern, type View } from '@core/engine/trainers/konnektoren';
  import type { TrainerMode } from '@core/engine/trainer';
  import TrainerShell from '../TrainerShell.svelte';
  import Spickzettel from './Spickzettel.svelte';

  let { patterns }: { patterns: KonnPattern[] } = $props();

  const service = createTrainerService('konnektoren');
  const VIEW: Record<string, View> = { nebensatz: 'erkennen', satzbau: 'satzbau' };

  const modes: TrainerMode<KonnPattern>[] = [
    { id: 'nebensatz', title: 'Nebensatz oder nicht?', desc: 'weil, denn oder deshalb? Die Wortstellung entscheidet', filter: canRecognise, schedule: false },
    { id: 'grund', title: 'Grund & Folge', desc: 'weil, denn, deshalb, sodass, damit, um … zu', filter: inThema('grund') },
    { id: 'gegensatz', title: 'Gegensatz', desc: 'obwohl, trotzdem, aber, sondern, statt … zu', filter: inThema('gegensatz') },
    { id: 'zeit', title: 'Zeit', desc: 'als/wenn/wann, bevor/nachdem, seit/bis', filter: inThema('zeit') },
    { id: 'satzbau', title: 'Nur Wortstellung', desc: 'Der Konnektor steht da, du setzt das Verb richtig', schedule: false },
    { id: 'endlos', title: 'Endlos', desc: 'Alles gemischt, bis du aufhörst', endless: true },
  ];
</script>

<TrainerShell
  {service} {patterns} {modes} stepNames={STEP_NAME}
  buildCard={(p, seen, mode) => buildCard(p, seen, { view: VIEW[mode] })}
  sheetDesc="Vier Gruppen von Konnektoren, Wortstellung und typische Paare"
>
  {#snippet sheet(stats, onExit)}<Spickzettel {patterns} {stats} {onExit} />{/snippet}
</TrainerShell>
