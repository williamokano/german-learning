<script lang="ts">
  import { createTrainerService } from '@core/index';
  import { MODES, STEP_NAMES, buildCard, type RelPattern } from '@core/engine/trainers/relativsaetze';
  import TrainerShell from '../TrainerShell.svelte';
  import Spickzettel from './Spickzettel.svelte';

  let { patterns }: { patterns: RelPattern[] } = $props();
  const service = createTrainerService('relativsaetze');
</script>

<TrainerShell
  {service} {patterns} modes={MODES} stepNames={STEP_NAMES}
  buildCard={(p, seen, mode) => buildCard(p, seen, { mode })}
  sheetDesc="Tabelle der Pronomen, drei Fragen, was/wo, Komma und Verb"
>
  {#snippet sheet(_stats, onExit)}<Spickzettel {onExit} />{/snippet}
</TrainerShell>
