/**
 * Pure helpers for the <audio-play> element (audio-play.js), kept apart so they
 * can be unit-tested without a DOM.
 */

/** Playback speeds offered, slowest first. 0.75× is the usual listening aid at A1/A2. */
export const RATES = [0.75, 1, 1.25] as const;
export type Rate = (typeof RATES)[number];

/** localStorage key for the learner's chosen speed; it applies to every player. */
export const RATE_KEY = 'audioRate';

/** Next speed when the speed button is pressed: 1× → 1.25× → 0.75× → 1×. */
export function nextRate(rate: number): Rate {
  const i = RATES.indexOf(rate as Rate);
  return RATES[(i + 1) % RATES.length] ?? 1;
}

/** A stored value back to a supported speed; anything else is 1×. */
export function parseRate(stored: string | null): Rate {
  const n = Number(stored);
  return (RATES as readonly number[]).includes(n) ? (n as Rate) : 1;
}

/** "0.75×" → "0,75×" (German decimal comma). */
export function rateLabel(rate: number): string {
  return `${String(rate).replace('.', ',')}×`;
}

/** Seconds → "m:ss"; unknown or invalid durations show "0:00". */
export function formatTime(seconds: number): string {
  const s = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Replay counter text for exam players with a replay limit. */
export function replayInfoText(remaining: number): string {
  if (remaining <= 0) return 'Keine Wiederholung mehr';
  return remaining === 1 ? 'Noch 1 Wiederholung' : `Noch ${remaining} Wiederholungen`;
}
