// Pure helpers for the <audio-play> element (web/src/scripts/audio-play.js), kept
// here so they can be unit-tested without a DOM (issue #483).

/** Speeds offered by the speed button, slowest first. */
export const PLAYBACK_RATES = [0.75, 1, 1.25] as const;
export type PlaybackRate = (typeof PLAYBACK_RATES)[number];
export const DEFAULT_RATE: PlaybackRate = 1;

/** localStorage key for the learner's chosen speed (follows the gl:v1:* scheme). */
export const RATE_KEY = 'gl:v1:audio:rate';

/** Replays allowed per clip in exam blocks and the exam simulator. */
export const EXAM_REPLAY_LIMIT = 2;

/** A stored value back to a valid rate; anything unknown falls back to 1×. */
export function normaliseRate(value: unknown): PlaybackRate {
  const n = typeof value === 'string' ? Number(value) : value;
  return (PLAYBACK_RATES as readonly unknown[]).includes(n) ? (n as PlaybackRate) : DEFAULT_RATE;
}

/** The speed after `rate` when cycling 0,75× → 1× → 1,25× → 0,75×. */
export function nextRate(rate: number): PlaybackRate {
  const i = PLAYBACK_RATES.indexOf(normaliseRate(rate));
  return PLAYBACK_RATES[(i + 1) % PLAYBACK_RATES.length];
}

/** "0,75×" — German decimal comma. */
export function formatRate(rate: number): string {
  return `${String(rate).replace('.', ',')}×`;
}

/** Seconds as m:ss ("1:05"); unknown or invalid durations show "–:––". */
export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '–:––';
  const s = Math.floor(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Status text for the replay counter. */
export function replayInfoText(remaining: number): string {
  if (remaining <= 0) return 'Keine Wiederholung mehr';
  return remaining === 1 ? 'Noch 1 Wiederholung' : `Noch ${remaining} Wiederholungen`;
}

/** data-* attributes for an exercise's <audio-play>: free practice (replay as often
 *  as you like, seek, change speed) or exam conditions (limited replays, no
 *  seeking, normal speed). */
export function audioPlayAttrs(exam: boolean): Record<string, string> {
  return exam
    ? { 'data-enable-replay': '1', 'data-replay-limit': String(EXAM_REPLAY_LIMIT), 'data-enable-speed': '0' }
    : { 'data-enable-replay': '1', 'data-enable-seeking': '1' };
}
