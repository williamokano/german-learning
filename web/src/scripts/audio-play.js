/**
 * <audio-play> custom element.
 *
 * Attribute: data-src — path relative to the Astro BASE_URL,
 * e.g. "audio/A1/01-erste-kontakte/dialog1_a.mp3"
 *
 * New optional data attributes (all optional; default preserves existing behavior):
 * - data-enable-replay="1"         : show restart button / replay UI
 * - data-replay-limit="2"         : number of allowed replays (integer). If omitted or empty => unlimited.
 *                                   Exam players only; they also get no speed control (#483).
 * - data-enable-seeking="1"        : show seek back/forward buttons, progress bar and time
 * - data-seek-step="5"            : seek step in seconds (default 5)
 *
 * Any player with controls and no replay limit gets a speed button (0,75× / 1× / 1,25×).
 * The chosen speed is stored and applies to every player on every page.
 *
 * Inner text (optional) is shown as a label beside ▶.
 * One-active-clip policy via "audio-play:stop" document event.
 */

import { RATE_KEY, nextRate, parseRate, rateLabel, formatTime, replayInfoText } from './audio-utils';

// import.meta.env.BASE_URL is replaced by Vite at build time.
const BASE = import.meta.env.BASE_URL.replace(/\/$/, '');

class AudioPlayElement extends HTMLElement {
  #audio = null;
  #btn = null;
  #controls = null;
  #progress = null;
  #progressInner = null;
  #restartBtn = null;
  #backBtn = null;
  #forwardBtn = null;
  #replayInfo = null;
  #rateBtn = null;
  #time = null;

  // config
  #enableReplay = false;
  #replayLimit = null; // null = unlimited
  #remainingReplays = null;
  #enableSeeking = false;
  #seekStep = 5;

  // state
  #playedOnce = false;
  #ended = false;
  #label = '';

  connectedCallback() {
    const label = this.textContent.trim();
    this.#label = label;
    this.innerHTML = '';

    // read configuration from data- attributes (strings)
    this.#enableReplay = this.dataset.enableReplay === '1' || this.dataset.enableReplay === 'true';
    this.#enableSeeking = this.dataset.enableSeeking === '1' || this.dataset.enableSeeking === 'true';
    this.#seekStep = Number(this.dataset.seekStep) || this.#seekStep;

    if (this.dataset.replayLimit != null && this.dataset.replayLimit !== '') {
      const n = Number(this.dataset.replayLimit);
      this.#replayLimit = Number.isFinite(n) && n >= 0 ? Math.floor(n) : null;
    } else {
      this.#replayLimit = null;
    }
    this.#remainingReplays = this.#replayLimit;

    if (label) {
      const span = document.createElement('span');
      span.className = 'audio-label';
      span.textContent = label;
      this.appendChild(span);
    }

    // main play/pause button (keeps original look)
    this.#btn = document.createElement('button');
    this.#btn.type = 'button';
    this.#btn.className = 'audio-btn';
    this.#btn.innerHTML = '&#9654;'; // ▶
    this.appendChild(this.#btn);
    this.#setPlayingUi(false);

    // optional controls container (seek/restart/progress)
    if (this.#enableSeeking || this.#enableReplay) {
      this.#controls = document.createElement('div');
      this.#controls.className = 'audio-controls';

      if (this.#enableSeeking) {
        // back button
        this.#backBtn = document.createElement('button');
        this.#backBtn.type = 'button';
        this.#backBtn.className = 'audio-seek-back';
        this.#backBtn.innerHTML = '&#9198;'; // small back icon (fallback)
        this.#backBtn.title = `${this.#seekStep} s zurück`;
        this.#backBtn.setAttribute('aria-label', `${this.#seekStep} Sekunden zurück`);
        this.#controls.appendChild(this.#backBtn);

        // forward button
        this.#forwardBtn = document.createElement('button');
        this.#forwardBtn.type = 'button';
        this.#forwardBtn.className = 'audio-seek-forward';
        this.#forwardBtn.innerHTML = '&#9197;'; // small forward icon (fallback)
        this.#forwardBtn.title = `${this.#seekStep} s vor`;
        this.#forwardBtn.setAttribute('aria-label', `${this.#seekStep} Sekunden vor`);
        this.#controls.appendChild(this.#forwardBtn);
      }

      if (this.#enableReplay) {
        // restart button
        this.#restartBtn = document.createElement('button');
        this.#restartBtn.type = 'button';
        this.#restartBtn.className = 'audio-restart';
        this.#restartBtn.innerHTML = '&#8634;'; // ↺
        this.#restartBtn.title = 'Von vorn';
        this.#restartBtn.setAttribute('aria-label', 'Von vorn abspielen');
        this.#controls.appendChild(this.#restartBtn);

        // replay info
        this.#replayInfo = document.createElement('span');
        this.#replayInfo.className = 'audio-replay-info';
        this.#controls.appendChild(this.#replayInfo);
        this.#updateReplayInfo();
      }

      // progress bar (click-to-seek) if seeking enabled
      if (this.#enableSeeking) {
        this.#progress = document.createElement('div');
        this.#progress.className = 'audio-progress';
        this.#progress.setAttribute('role', 'progressbar');
        this.#progress.setAttribute('aria-valuemin', '0');
        this.#progress.setAttribute('aria-valuemax', '100');
        this.#progress.setAttribute('aria-label', 'Fortschritt');
        this.#progressInner = document.createElement('div');
        this.#progressInner.className = 'audio-progress-inner';
        this.#progress.appendChild(this.#progressInner);
        this.#controls.appendChild(this.#progress);

        // elapsed / total, e.g. "0:12 / 1:05"
        this.#time = document.createElement('span');
        this.#time.className = 'audio-time';
        this.#time.textContent = formatTime(0);
        this.#controls.appendChild(this.#time);
      }

      // speed: practice players only; exam players play at normal speed
      if (this.#replayLimit == null) {
        this.#rateBtn = document.createElement('button');
        this.#rateBtn.type = 'button';
        this.#rateBtn.className = 'audio-rate';
        this.#controls.appendChild(this.#rateBtn);
        this.#showRate(this.#storedRate());
      }

      this.appendChild(this.#controls);
    }

    // events
    this.#btn.addEventListener('click', () => this.#toggle());
    document.addEventListener('audio-play:stop', (e) => {
      if (e.detail !== this) this.#pause();
    });

    // keyboard: space toggles when focus is on this element; left/right seek when seeking enabled
    this.tabIndex = 0;
    this.addEventListener('keydown', (ev) => {
      if (ev.code === 'Space' || ev.key === ' ') {
        ev.preventDefault();
        this.#toggle();
      } else if (this.#enableSeeking && (ev.code === 'ArrowLeft' || ev.code === 'ArrowRight')) {
        ev.preventDefault();
        const dir = ev.code === 'ArrowLeft' ? -1 : 1;
        this.#seekBy(dir * this.#seekStep);
      }
    });

    if (this.#backBtn) this.#backBtn.addEventListener('click', () => this.#seekBy(-this.#seekStep));
    if (this.#forwardBtn) this.#forwardBtn.addEventListener('click', () => this.#seekBy(this.#seekStep));
    if (this.#restartBtn) this.#restartBtn.addEventListener('click', () => this.#restart());
    if (this.#rateBtn) {
      this.#rateBtn.addEventListener('click', () => {
        const rate = nextRate(this.#storedRate());
        try { localStorage.setItem(RATE_KEY, String(rate)); } catch { /* storage blocked: this page only */ }
        document.dispatchEvent(new CustomEvent('audio-play:rate', { detail: rate }));
      });
      document.addEventListener('audio-play:rate', (e) => this.#showRate(e.detail));
    }

    if (this.#progress) {
      this.#progress.addEventListener('click', (e) => {
        const rect = this.#progress.getBoundingClientRect();
        const x = (e.clientX - rect.left) / rect.width;
        this.#seekToPercent(x);
      });
    }
  }

  #createAudioIfNeeded() {
    if (!this.#audio) {
      const src = `${BASE}/${this.dataset.src}`;
      this.#audio = new Audio(src);
      this.#audio.preload = 'metadata';
      if (this.#rateBtn) this.#applyRate(this.#storedRate());
      this.#audio.addEventListener('loadedmetadata', () => this.#onTimeUpdate());
      this.#audio.addEventListener('ended', () => {
        this.#ended = true;
        this.#pause();
      });
      this.#audio.addEventListener('timeupdate', () => this.#onTimeUpdate());
      this.#audio.addEventListener('play', () => {
        // mark that we've started playback at least once
        if (!this.#playedOnce) this.#playedOnce = true;
      });
    }
  }

  #toggle() {
    // create audio object lazily
    this.#createAudioIfNeeded();

    if (this.#btn.dataset.playing === '1') {
      this.#pause();
    } else {
      // if replay limit exists and this play qualifies as a replay, enforce it
      if (this.#enableReplay && this.#replayLimit != null && this.#isReplayAttempt()) {
        if (this.#remainingReplays !== null && this.#remainingReplays <= 0) {
          // show a small UI hint (could be tooltip; for now update info text)
          this.#showReplayBlocked();
          return;
        }
        // consume one replay
        if (this.#remainingReplays !== null) this.#remainingReplays--;
        this.#updateReplayInfo();
      }

      document.dispatchEvent(new CustomEvent('audio-play:stop', { detail: this }));
      // If the audio was ended and the user hits play, resume from 0 (most likely)
      if (this.#ended) {
        try { this.#audio.currentTime = 0; } catch { /* ignore */ }
        this.#ended = false;
      }
      this.#audio.play().catch(() => {});
      this.#setPlayingUi(true);
    }
  }

  #pause() {
    this.#audio?.pause();
    if (this.#btn) this.#setPlayingUi(false);
    // keep element around for seeking / replay UI; do not null out
  }

  #restart() {
    // restart = set to 0 and play
    this.#createAudioIfNeeded();

    // enforce replay policy
    if (this.#enableReplay && this.#replayLimit != null) {
      if (this.#remainingReplays !== null && this.#remainingReplays <= 0) {
        this.#showReplayBlocked();
        return;
      }
      if (this.#remainingReplays !== null) this.#remainingReplays--;
      this.#updateReplayInfo();
    }

    try { this.#audio.currentTime = 0; } catch { /* ignore */ }
    this.#ended = false;
    document.dispatchEvent(new CustomEvent('audio-play:stop', { detail: this }));
    this.#audio.play().catch(() => {});
    this.#setPlayingUi(true);
    this.#playedOnce = true;
  }

  #isReplayAttempt() {
    // heuristics: a replay is when a play is attempted after we've already played
    // at least once and we're starting from near the beginning (currentTime < 1s)
    // or when the audio had ended and we're starting again.
    if (!this.#playedOnce) return false;
    if (!this.#audio) return true; // creating a new audio to play again -> treat as replay
    if (this.#ended) return true;
    try {
      const t = this.#audio.currentTime || 0;
      return t < 1.0;
    } catch {
      return true;
    }
  }

  #showReplayBlocked() {
    if (this.#replayInfo) {
      this.#replayInfo.textContent = replayInfoText(0);
    } else {
      // quick visual feedback by disabling restart button if present
      if (this.#restartBtn) this.#restartBtn.disabled = true;
    }
  }

  #updateReplayInfo() {
    if (!this.#replayInfo) return;
    if (this.#replayLimit == null) {
      this.#replayInfo.textContent = '';
      return;
    }
    this.#replayInfo.textContent = replayInfoText(this.#remainingReplays);
    if (this.#remainingReplays !== null && this.#remainingReplays <= 0 && this.#restartBtn) {
      this.#restartBtn.disabled = true;
    }
  }

  #seekBy(deltaSeconds) {
    this.#createAudioIfNeeded();
    if (!this.#audio) return;
    try {
      let t = this.#audio.currentTime || 0;
      t = Math.max(0, Math.min(this.#audio.duration || Infinity, t + deltaSeconds));
      this.#audio.currentTime = t;
      // if seeking while paused, leave paused; if playing, continue playing
    } catch { /* ignore */ }
  }

  #seekToPercent(pct) {
    this.#createAudioIfNeeded();
    if (!this.#audio || !this.#progress) return;
    try {
      const dur = this.#audio.duration || 0;
      const t = Math.max(0, Math.min(dur, pct * dur));
      this.#audio.currentTime = t;
    } catch { /* ignore */ }
  }

  #onTimeUpdate() {
    if (!this.#audio || !this.#progressInner) return;
    const dur = this.#audio.duration || 0;
    const pos = this.#audio.currentTime || 0;
    const pct = dur > 0 ? Math.round((pos / dur) * 100) : 0;
    this.#progressInner.style.width = `${pct}%`;
    this.#progress.setAttribute('aria-valuenow', String(pct));
    this.#progress.setAttribute('aria-valuetext', `${formatTime(pos)} von ${formatTime(dur)}`);
    if (this.#time) this.#time.textContent = `${formatTime(pos)} / ${formatTime(dur)}`;
  }

  #setPlayingUi(playing) {
    this.#btn.innerHTML = playing ? '&#9646;&#9646;' : '&#9654;'; // ⏸ / ▶
    this.#btn.dataset.playing = playing ? '1' : '0';
    const what = this.#label || 'Audio';
    this.#btn.setAttribute('aria-label', playing ? `${what} pausieren` : `${what} abspielen`);
  }

  #storedRate() {
    try { return parseRate(localStorage.getItem(RATE_KEY)); } catch { return 1; }
  }

  #applyRate(rate) {
    if (this.#audio) this.#audio.playbackRate = rate;
  }

  #showRate(rate) {
    if (!this.#rateBtn) return;
    this.#rateBtn.textContent = rateLabel(rate);
    this.#rateBtn.setAttribute('aria-label', `Tempo ${rateLabel(rate)}, ändern`);
    this.#rateBtn.title = 'Tempo ändern';
    this.#applyRate(rate);
  }
}

customElements.define('audio-play', AudioPlayElement);
