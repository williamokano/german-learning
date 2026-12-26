<script lang="ts">
  import { createTrainerService } from '@core/index';
  import { FILTER, STEP_NAME, buildCard, type VfPattern } from '@core/engine/trainers/verbformen';
  import type { TrainerMode } from '@core/engine/trainer';
  import TrainerShell from '../TrainerShell.svelte';
  import Spickzettel from './Spickzettel.svelte';

  let { patterns }: { patterns: VfPattern[] } = $props();

  const service = createTrainerService('verbformen');

  const modes: TrainerMode<VfPattern>[] = [
    { id: 'hoeflich', title: 'Höflich & Wünsche', desc: 'könnten Sie, hätte gern, du solltest', filter: FILTER.hoeflich },
    { id: 'bedingung', title: 'Irreale Bedingungen', desc: 'Wenn ich Zeit hätte … oder doch real?', filter: FILTER.bedingung },
    { id: 'damals', title: 'Vergangenheit', desc: 'hätte gewusst, wäre gekommen, hätte sagen sollen (B2)', filter: FILTER.damals },
    { id: 'zeiten', title: 'Passiv: Zeiten', desc: 'wird, wurde, ist … worden; Vorgang oder Zustand', filter: FILTER.zeiten },
    { id: 'umform', title: 'Aktiv → Passiv', desc: 'Der Wagen wird repariert, mir wird geholfen, von/durch', filter: FILTER.umform },
    { id: 'formen', title: 'Nur Formen', desc: 'Nur der letzte Schritt: die Verbform', filter: FILTER.formen, schedule: false },
    { id: 'endlos', title: 'Endlos', desc: 'Alles gemischt, bis du aufhörst', endless: true },
  ];
</script>

<TrainerShell
  {service} {patterns} {modes} stepNames={STEP_NAME}
  buildCard={(p, seen, mode) => buildCard(p, seen, { formOnly: mode === 'formen' })}
  sheetDesc="Konjunktiv-II-Formen, Passiv in allen Zeiten, Aktiv → Passiv"
>
  {#snippet sheet(_stats, onExit)}<Spickzettel {onExit} />{/snippet}
</TrainerShell>
