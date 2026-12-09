/**
 * <audio-play> custom element.
 *
 * Attribute: data-src — path relative to the Astro BASE_URL,
 * e.g. "audio/A1/01-erste-kontakte/dialog1_a.mp3"
 *
 * Optional data attributes:
 * - data-enable-replay="1"   : show the "von vorn" (restart) button
 * - data-replay-limit="2"    : allowed replays (integer) — exam conditions only.
 *                              Omitted or empty => unlimited.
 * - data-enable-seeking="1"  : ±seek buttons, click-to-seek progress bar, ←/→ keys
 * - data-seek-step="5"       : seek step in seconds (default 5)
 * - data-enable-speed="0"    : hide the speed button and play at 1× (exam conditions).
 *                              Shown by default; the chosen speed (0,75× / 1× / 1,25×)
 *                              is remembered in localStorage and shared by all players.
 *
 * Every player shows a progress bar and a "0:12 / 1:05" time readout.
 * Inner text (optional) is shown as a label beside ▶.
 * One-active-clip policy via "audio-play:stop" document event.
 */

import {
  RATE_KEY,
  DEFAULT_RATE,
  normaliseRate,
  nextRate,
  formatRate,
  formatTime,
  replayInfoText,
} from '../core/engine/audio-player';
import { LocalStorageStorage } from '../core/services/storage';

// import.meta.env.BASE_URL is replaced by Vite at build time.
const BASE = import.meta.env.BASE_URL.replace(/\/$/, '');
const storage = new LocalStorageStorage();
const RATE_EVENT = 'audio-play:rate';

function loadRate() {
  try { return normaliseRate(storage.get(RATE_KEY)); } catch { return DEFAULT_RATE; }
}

function saveRate(rate) {
  try { storage.set(RATE_KEY, rate); } catch { /* storage full or blocked — keep the session value */ }
}

function button(className, text, ariaLabel) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = className;
  b.textContent = text;
  b.setAttribute('aria-label', ariaLabel);
  b.title = ariaLabel;
  return b;
}

class AudioPlayElement extends HTMLElement {
  #audio = null;
  #label = '';
  #btn = null;
  #progress = null;
  #progressInner = null;
  #time = null;
  #restartBtn = null;
  #speedBtn = null;
  #replayInfo = null;

  // config
  #enableReplay = false;
  #replayLimit = null; // null = unlimited
  #remainingReplays = null;
  #enableSeeking = false;
  #enableSpeed = true;
  #seekStep = 5;

  // state
  #rate = DEFAULT_RATE;
  #playedOnce = false;
  #ended = false;
  #onStop = (e) => { if (e.detail !== this) this.#pause(); };
  #onRate = (e) => { if (this.#enableSpeed) this.#applyRate(e.detail); };

  connectedCallback() {
    if (this.#btn) {
      // re-attached (moved in the DOM): just re-subscribe
      this.#subscribe();
      return;
    }
    this.#label = this.textContent.trim();
    this.innerHTML = '';

    const flag = (v) => v === '1' || v === 'true';
    this.#enableReplay = flag(this.dataset.enableReplay);
    this.#enableSeeking = flag(this.dataset.enableSeeking);
    this.#enableSpeed = !(this.dataset.enableSpeed === '0' || this.dataset.enableSpeed === 'false');
    this.#seekStep = Number(this.dataset.seekStep) || this.#seekStep;

    if (this.dataset.replayLimit != null && this.dataset.replayLimit !== '') {
      const n = Number(this.dataset.replayLimit);
      this.#replayLimit = Number.isFinite(n) && n >= 0 ? Math.floor(n) : null;
    }
    this.#remainingReplays = this.#replayLimit;
    this.#rate = this.#enableSpeed ? loadRate() : DEFAULT_RATE;

    if (this.#label) {
      const span = document.createElement('span');
      span.className = 'audio-label';
      span.textContent = this.#label;
      this.appendChild(span);
    }

    // main play/pause button
    this.#btn = button('audio-btn', '', '');
    this.#setPlayingUi(false);
    this.appendChild(this.#btn);

    const controls = document.createElement('div');
    controls.className = 'audio-controls';

    let backBtn = null;
    let forwardBtn = null;
    if (this.#enableSeeking) {
      backBtn = button('audio-seek audio-seek-back', `−${this.#seekStep} s`, `${this.#seekStep} Sekunden zurück`);
      forwardBtn = button('audio-seek audio-seek-forward', `+${this.#seekStep} s`, `${this.#seekStep} Sekunden vor`);
      controls.append(backBtn, forwardBtn);
    }

    if (this.#enableReplay) {
      this.#restartBtn = button('audio-restart', '↺', 'Von vorn abspielen');
      controls.appendChild(this.#restartBtn);
    }

    if (this.#enableSpeed) {
      this.#speedBtn = button('audio-speed', '', '');
      this.#updateSpeedUi();
      controls.appendChild(this.#speedBtn);
    }

    // progress bar — click-to-seek only when seeking is allowed
    this.#progress = document.createElement('div');
    this.#progress.className = 'audio-progress';
    this.#progress.setAttribute('role', 'progressbar');
    this.#progress.setAttribute('aria-label', 'Fortschritt');
    this.#progress.setAttribute('aria-valuemin', '0');
    this.#progress.setAttribute('aria-valuemax', '100');
    this.#progress.setAttribute('aria-valuenow', '0');
    if (this.#enableSeeking) this.#progress.dataset.seekable = '1';
    const track = document.createElement('div');
    track.className = 'audio-progress-track';
    this.#progressInner = document.createElement('div');
    this.#progressInner.className = 'audio-progress-inner';
    track.appendChild(this.#progressInner);
    this.#progress.appendChild(track);
    controls.appendChild(this.#progress);

    this.#time = document.createElement('span');
    this.#time.className = 'audio-time';
    controls.appendChild(this.#time);
    this.#updateTime();

    if (this.#replayLimit != null) {
      this.#replayInfo = document.createElement('span');
      this.#replayInfo.className = 'audio-replay-info';
      this.#replayInfo.setAttribute('aria-live', 'polite');
      controls.appendChild(this.#replayInfo);
      this.#updateReplayInfo();
    }

    this.appendChild(controls);

    // events
    this.#btn.addEventListener('click', () => this.#toggle());
    backBtn?.addEventListener('click', () => this.#seekBy(-this.#seekStep));
    forwardBtn?.addEventListener('click', () => this.#seekBy(this.#seekStep));
    this.#restartBtn?.addEventListener('click', () => this.#restart());
    this.#speedBtn?.addEventListener('click', () => {
      const rate = nextRate(this.#rate);
      saveRate(rate);
      document.dispatchEvent(new CustomEvent(RATE_EVENT, { detail: rate }));
    });
    if (this.#enableSeeking) {
      this.#progress.addEventListener('click', (e) => {
        const rect = this.#progress.getBoundingClientRect();
        this.#seekToPercent((e.clientX - rect.left) / rect.width);
      });
    }

    // keyboard on the element itself (not on its inner buttons, which handle
    // their own Space/Enter): Space toggles; ←/→ seek when seeking is allowed.
    this.tabIndex = 0;
    this.addEventListener('keydown', (ev) => {
      if (ev.target !== this) return;
      if (ev.code === 'Space' || ev.key === ' ') {
        ev.preventDefault();
        this.#toggle();
      } else if (this.#enableSeeking && (ev.code === 'ArrowLeft' || ev.code === 'ArrowRight')) {
        ev.preventDefault();
        this.#seekBy((ev.code === 'ArrowLeft' ? -1 : 1) * this.#seekStep);
      }
    });

    this.#subscribe();
  }

  disconnectedCallback() {
    document.removeEventListener('audio-play:stop', this.#onStop);
    document.removeEventListener(RATE_EVENT, this.#onRate);
    this.#pause();
  }

  #subscribe() {
    document.addEventListener('audio-play:stop', this.#onStop);
    document.addEventListener(RATE_EVENT, this.#onRate);
  }

  #createAudioIfNeeded() {
    if (this.#audio) return;
    this.#audio = new Audio(`${BASE}/${this.dataset.src}`);
    this.#audio.preload = 'metadata';
    this.#audio.playbackRate = this.#rate;
    this.#audio.addEventListener('ended', () => {
      this.#ended = true;
      this.#pause();
    });
    this.#audio.addEventListener('timeupdate', () => this.#updateTime());
    this.#audio.addEventListener('durationchange', () => this.#updateTime());
    this.#audio.addEventListener('play', () => { this.#playedOnce = true; });
  }

  #applyRate(rate) {
    this.#rate = normaliseRate(rate);
    if (this.#audio) this.#audio.playbackRate = this.#rate;
    this.#updateSpeedUi();
  }

  #updateSpeedUi() {
    if (!this.#speedBtn) return;
    const label = formatRate(this.#rate);
    this.#speedBtn.textContent = label;
    this.#speedBtn.dataset.rate = String(this.#rate);
    this.#speedBtn.setAttribute('aria-label', `Geschwindigkeit ${label} – ändern`);
    this.#speedBtn.title = 'Geschwindigkeit ändern (0,75× / 1× / 1,25×)';
  }

  #setPlayingUi(playing) {
    this.#btn.textContent = playing ? '▮▮' : '▶';
    this.#btn.dataset.playing = playing ? '1' : '0';
    const what = this.#label || 'Audio';
    this.#btn.setAttribute('aria-label', playing ? `${what} pausieren` : `${what} abspielen`);
    this.#btn.title = playing ? 'Pause' : 'Abspielen';
  }

  #toggle() {
    this.#createAudioIfNeeded();

    if (this.#btn.dataset.playing === '1') {
      this.#pause();
      return;
    }
    // a play from the start after a first listen counts as a replay
    if (this.#replayLimit != null && this.#isReplayAttempt() && !this.#consumeReplay()) return;
    if (this.#ended) {
      try { this.#audio.currentTime = 0; } catch { /* ignore */ }
      this.#ended = false;
    }
    this.#play();
  }

  #play() {
    document.dispatchEvent(new CustomEvent('audio-play:stop', { detail: this }));
    this.#audio.playbackRate = this.#rate;
    this.#audio.play().catch(() => {});
    this.#setPlayingUi(true);
  }

  #pause() {
    this.#audio?.pause();
    if (this.#btn) this.#setPlayingUi(false);
  }

  #restart() {
    this.#createAudioIfNeeded();
    if (this.#replayLimit != null && this.#playedOnce && !this.#consumeReplay()) return;
    try { this.#audio.currentTime = 0; } catch { /* ignore */ }
    this.#ended = false;
    this.#play();
  }

  /** Spend one replay; false (and nothing spent) when none are left. */
  #consumeReplay() {
    if (this.#remainingReplays <= 0) {
      this.#updateReplayInfo();
      return false;
    }
    this.#remainingReplays--;
    this.#updateReplayInfo();
    return true;
  }

  #isReplayAttempt() {
    // a replay is a play after at least one listen that starts from (near) the
    // beginning — i.e. after the clip ended or before it got past the first second
    if (!this.#playedOnce) return false;
    if (this.#ended) return true;
    return (this.#audio.currentTime || 0) < 1.0;
  }

  #updateReplayInfo() {
    if (!this.#replayInfo) return;
    this.#replayInfo.textContent = replayInfoText(this.#remainingReplays);
    if (this.#remainingReplays <= 0 && this.#restartBtn) this.#restartBtn.disabled = true;
  }

  #seekBy(deltaSeconds) {
    this.#createAudioIfNeeded();
    try {
      const dur = this.#audio.duration;
      const t = Math.max(0, (this.#audio.currentTime || 0) + deltaSeconds);
      this.#audio.currentTime = Number.isFinite(dur) ? Math.min(dur, t) : t;
      if (this.#ended && t < dur) this.#ended = false;
    } catch { /* ignore */ }
  }

  #seekToPercent(pct) {
    this.#createAudioIfNeeded();
    const dur = this.#audio.duration;
    if (!Number.isFinite(dur) || dur <= 0) return; // metadata not loaded yet
    try {
      this.#audio.currentTime = Math.max(0, Math.min(dur, pct * dur));
      this.#ended = false;
    } catch { /* ignore */ }
  }

  #updateTime() {
    const dur = this.#audio ? this.#audio.duration : NaN;
    const pos = this.#audio ? this.#audio.currentTime || 0 : 0;
    const pct = Number.isFinite(dur) && dur > 0 ? Math.min(100, (pos / dur) * 100) : 0;
    this.#progressInner.style.width = `${pct}%`;
    this.#progress.setAttribute('aria-valuenow', String(Math.round(pct)));
    this.#progress.setAttribute('aria-valuetext', `${formatTime(pos)} von ${formatTime(dur)}`);
    this.#time.textContent = `${formatTime(pos)} / ${formatTime(dur)}`;
  }
}

customElements.define('audio-play', AudioPlayElement);
