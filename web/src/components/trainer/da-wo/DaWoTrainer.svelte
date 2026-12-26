<script lang="ts">
  import { createTrainerService } from '@core/index';
  import type { TrainerMode } from '@core/engine/trainer';
  import { STEP_NAME, buildCard, inGroups, type DaWoPattern } from '@core/engine/trainers/da-wo';
  import TrainerShell from '../TrainerShell.svelte';
  import Spickzettel from './Spickzettel.svelte';

  let { patterns }: { patterns: DaWoPattern[] } = $props();

  const service = createTrainerService('da-wo');
  const modes: TrainerMode<DaWoPattern>[] = [
    { id: 'fragen', title: 'Fragen', desc: 'worauf oder auf wen?', filter: inGroups('frage') },
    { id: 'antworten', title: 'Antworten', desc: 'darauf oder auf ihn?', filter: inGroups('antwort') },
    { id: 'satz', title: 'darauf, dass …', desc: 'Das Wort zeigt auf den Nebensatz: dass, ob oder zu + Infinitiv', filter: inGroups('satz') },
    { id: 'spezial', title: 'Besondere Fälle', desc: 'ohne ihn, seitdem, darin, dort, nichts dagegen, damit', filter: inGroups('ohne', 'ersatz', 'lage', 'dort', 'wendung', 'damit') },
    { id: 'form', title: 'Nur Formen', desc: 'Verb und Präposition stehen da, du bildest die Form', filter: inGroups('frage', 'antwort'), schedule: false },
    { id: 'endlos', title: 'Endlos', desc: 'Alles gemischt, bis du aufhörst', endless: true },
  ];
</script>

<TrainerShell
  {service} {patterns} {modes} stepNames={STEP_NAME}
  buildCard={(p, seen, mode) => buildCard(p, seen, { formOnly: mode === 'form' })}
  sheetDesc="Die Regel, alle Formen und die Verben zum Nachschlagen"
>
  {#snippet sheet(_stats, onExit)}<Spickzettel {patterns} {onExit} />{/snippet}
</TrainerShell>
