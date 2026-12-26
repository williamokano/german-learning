<script lang="ts">
  import { createTrainerService } from '@core/index';
  import { MODES, STEP_NAME, buildCard, type SatzPattern } from '@core/engine/trainers/satzbau';
  import TrainerShell from '../TrainerShell.svelte';
  import Spickzettel from './Spickzettel.svelte';

  let { patterns }: { patterns: SatzPattern[] } = $props();
  const service = createTrainerService('satzbau');
</script>

<TrainerShell
  {service} {patterns} modes={MODES} stepNames={STEP_NAME}
  buildCard={(p, seen) => buildCard(p, seen)}
  sheetDesc="Felder im Satz, Reihenfolge und „nicht“ auf einen Blick"
>
  {#snippet sheet(stats, onExit)}<Spickzettel {patterns} {stats} {onExit} />{/snippet}
</TrainerShell>
