<script lang="ts">
  import { praepositionen as service } from '@core/index';
  import type { PraepPattern } from '@core/content/praepositionen';
  import { STEP_NAME, buildCard, inTrack } from '@core/engine/praepositionen';
  import type { TrainerMode } from '@core/engine/trainer';
  import Spickzettel from './praep/Spickzettel.svelte';
  import TrainerShell from './trainer/TrainerShell.svelte';

  let { patterns }: { patterns: PraepPattern[] } = $props();

  const modes: TrainerMode<PraepPattern>[] = [
    { id: 'verben', title: 'Verben & Co.', desc: 'warten auf, Angst vor, stolz auf', filter: inTrack('verben') },
    { id: 'wechsel', title: 'Wo oder wohin?', desc: 'Wechselpräpositionen: liegen/legen, im/in den', filter: inTrack('wechsel') },
    { id: 'fest', title: 'Feste Präpositionen', desc: 'mit, seit, für, ohne, wegen: immer derselbe Kasus', filter: inTrack('fest') },
    { id: 'form', title: 'Nur Deklination', desc: 'Der Kasus steht da, du bildest die Form', schedule: false },
    { id: 'endlos', title: 'Endlos', desc: 'Alles gemischt, bis du aufhörst', endless: true },
  ];
</script>

<TrainerShell
  {service} {patterns} {modes} stepNames={STEP_NAME}
  buildCard={(p, seen, mode) => buildCard(p, seen, { formOnly: mode === 'form' })}
  sheetDesc="Alle Regeln, Endungen und Verben zum Nachschlagen"
>
  {#snippet sheet(stats, onExit)}<Spickzettel {patterns} {stats} {onExit} />{/snippet}
</TrainerShell>
