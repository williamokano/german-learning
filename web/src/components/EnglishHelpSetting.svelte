<script lang="ts">
  // "Englische Hilfe" setting on /sicherung/ (#484): automatic (per level), always
  // on or always off. The top-bar EN button switches the same setting.
  import { onMount } from 'svelte';
  import { englishHelp } from '@core/index';
  import { applyEnglishHelp, ENGLISH_HELP_EVENT, type EnglishHelpPref } from '@core/services/english-help';

  type Choice = 'auto' | EnglishHelpPref;
  let choice: Choice = $state('auto');

  const OPTIONS: { value: Choice; label: string; en: string }[] = [
    { value: 'auto', label: 'Automatisch', en: 'On for A1–A2, off from B1' },
    { value: 'on', label: 'An', en: 'Always show English help' },
    { value: 'off', label: 'Aus', en: 'Never show English help' },
  ];

  onMount(() => {
    choice = englishHelp.get() ?? 'auto';
    const sync = (e: Event) => { choice = (e as CustomEvent<EnglishHelpPref | null>).detail ?? 'auto'; };
    document.addEventListener(ENGLISH_HELP_EVENT, sync);
    return () => document.removeEventListener(ENGLISH_HELP_EVENT, sync);
  });

  function pick(value: Choice): void {
    const pref = value === 'auto' ? null : value;
    englishHelp.set(pref);
    applyEnglishHelp(document, pref);
  }
</script>

<section class="card panel">
  <h2 id="english-help-heading">Englische Hilfe</h2>
  <p>
    Englische Übersetzungen der Aufgabenstellungen und der Lektionstexte. Automatisch sind sie
    bei A1 und A2 sichtbar und ab B1 ausgeblendet. Auch oben über den Knopf <strong>EN</strong> umschaltbar.
  </p>
  <p class="en">English translations of exercise instructions and lesson texts. Also switchable with the EN button at the top.</p>
  <div class="choices" role="radiogroup" aria-labelledby="english-help-heading">
    {#each OPTIONS as o (o.value)}
      <label class="choice" class:selected={choice === o.value}>
        <input
          type="radio"
          name="english-help"
          value={o.value}
          checked={choice === o.value}
          onchange={() => pick(o.value)}
        />
        <span class="choice-label">{o.label}</span>
        <span class="choice-en">{o.en}</span>
      </label>
    {/each}
  </div>
</section>

<style>
  .panel { padding: var(--space-5); max-width: var(--prose-max); margin-bottom: var(--space-4); }
  .panel h2 { margin: 0 0 var(--space-2); font-size: var(--text-lg); }
  .panel p { margin: 0 0 var(--space-3); color: var(--text-muted); }
  .panel .en { font-size: var(--text-sm); color: var(--text-subtle); }
  .choices { display: flex; flex-wrap: wrap; gap: var(--space-2); }
  .choice {
    position: relative;
    display: grid;
    gap: 0.1rem;
    padding: var(--space-2) var(--space-3);
    border: 1px solid var(--border-input);
    border-radius: var(--radius);
    cursor: pointer;
    min-width: 10rem;
  }
  .choice.selected { border-color: var(--brand-500); background: var(--info-bg); }
  .choice input { position: absolute; opacity: 0; pointer-events: none; }
  .choice:focus-within { box-shadow: 0 0 0 3px var(--focus-ring); }
  .choice-label { font-weight: 650; color: var(--text); }
  .choice-en { font-size: var(--text-sm); color: var(--text-subtle); }
</style>
