<script lang="ts">
  // Offline status on /sicherung/: is the service worker running, what's stored for
  // offline use (pages, audio, the Einbürgerungstest), how much space it takes, and
  // whether the browser keeps the data permanently.
  import { onMount } from 'svelte';

  let { base }: { base: string } = $props();

  type Sw = 'unsupported' | 'insecure' | 'dev' | 'installing' | 'active';
  let sw: Sw = $state('installing');
  let ebt = $state(false);
  let pages = $state(0);
  let audio = $state(0);
  let usedMb: number | null = $state(null);
  let persisted: boolean | null = $state(null);
  let busy = $state(false);

  async function count(prefix: string): Promise<number> {
    let n = 0;
    for (const name of await caches.keys()) if (name.startsWith(prefix)) n += (await (await caches.open(name)).keys()).length;
    return n;
  }

  async function refresh(): Promise<void> {
    if ('caches' in window) {
      ebt = !!(await caches.match(`${base}/einbuergerungstest/`));
      pages = await count('pages-');
      audio = await count('audio');
    }
    const est = await navigator.storage?.estimate?.();
    usedMb = est?.usage != null ? est.usage / 1_048_576 : null;
    persisted = (await navigator.storage?.persisted?.()) ?? null;
  }

  onMount(() => {
    if (!('serviceWorker' in navigator)) sw = 'unsupported';
    else if (!window.isSecureContext) sw = 'insecure';
    else if (import.meta.env.DEV) sw = 'dev';
    else {
      navigator.serviceWorker.ready.then(() => { sw = 'active'; refresh(); });
      if (navigator.serviceWorker.controller) sw = 'active';
    }
    refresh();
  });

  async function persist(): Promise<void> {
    persisted = (await navigator.storage?.persist?.()) ?? false;
  }

  async function clearOffline(): Promise<void> {
    if (!confirm('Gespeicherte Seiten und Audiodateien löschen? Dein Lernfortschritt bleibt erhalten.')) return;
    busy = true;
    for (const name of await caches.keys()) if (name.startsWith('pages-') || name === 'audio') await caches.delete(name);
    await refresh();
    busy = false;
  }

  const SW_TEXT: Record<Sw, string> = {
    unsupported: 'Dieser Browser unterstützt keinen Offline-Modus.',
    insecure: 'Offline-Modus braucht eine sichere Verbindung (https://).',
    dev: 'Im Entwicklungsmodus ausgeschaltet.',
    installing: 'Wird eingerichtet …',
    active: 'Aktiv',
  };
</script>

<section class="card offline" aria-label="Offline-Modus">
  <h2>📶 Offline lernen</h2>
  <p class="lead">
    Die App speichert sich selbst im Browser. Der Einbürgerungstest ist komplett offline verfügbar; Lektionen und
    Karteikarten, sobald du sie einmal geöffnet hast, und Hörtexte, sobald du sie einmal abgespielt hast.
  </p>
  <dl>
    <div><dt>Offline-Modus</dt><dd class:ok={sw === 'active'}>{SW_TEXT[sw]}</dd></div>
    {#if sw === 'active'}
      <div><dt>Einbürgerungstest</dt><dd class:ok={ebt}>{ebt ? '✓ offline verfügbar' : 'wird geladen …'}</dd></div>
      <div><dt>Gespeicherte Seiten</dt><dd>{pages}</dd></div>
      <div><dt>Gespeicherte Hörtexte</dt><dd>{audio}</dd></div>
    {/if}
    {#if usedMb !== null}<div><dt>Belegter Speicher</dt><dd>{usedMb < 1 ? '< 1' : Math.round(usedMb)} MB</dd></div>{/if}
    {#if persisted !== null}
      <div>
        <dt>Dauerhaft gespeichert</dt>
        <dd class:ok={persisted}>
          {#if persisted}✓ ja — der Browser löscht deine Daten nicht von selbst
          {:else}nein — der Browser darf sie bei Platzmangel löschen
            <button type="button" class="btn btn-sm btn-secondary" onclick={persist}>Dauerhaft speichern</button>
          {/if}
        </dd>
      </div>
    {/if}
  </dl>
  {#if sw === 'active' && (pages > 0 || audio > 0)}
    <div><button type="button" class="btn btn-sm btn-ghost" disabled={busy} onclick={clearOffline}>Offline-Daten löschen</button></div>
  {/if}
  <p class="hint">Tipp: Über „Zum Startbildschirm hinzufügen“ (Handy) oder das Installieren-Symbol in der Adressleiste wird die Seite zur App.</p>
</section>

<style>
  .offline { padding: var(--space-5) var(--space-6); display: flex; flex-direction: column; gap: var(--space-3); margin-top: var(--space-5); }
  @media (max-width: 600px) { .offline { padding: var(--space-4); } }
  h2 { margin: 0; font-size: var(--text-lg); }
  .lead, .hint { margin: 0; color: var(--text-muted); font-size: var(--text-sm); }
  dl { margin: 0; display: flex; flex-direction: column; gap: 0.35rem; }
  dl div { display: flex; flex-wrap: wrap; gap: 0.2rem var(--space-3); align-items: baseline; }
  dt { min-width: 11rem; font-weight: 650; color: var(--text); }
  dd { margin: 0; color: var(--text-muted); display: flex; flex-wrap: wrap; gap: var(--space-2); align-items: center; }
  dd.ok { color: var(--ok-fg); }
</style>
