import { describe, it, expect } from 'vitest';
import {
  PLAYBACK_RATES,
  RATE_KEY,
  normaliseRate,
  nextRate,
  formatRate,
  formatTime,
  replayInfoText,
  audioPlayAttrs,
} from '@core/engine/audio-player';

describe('audio player helpers (#483)', () => {
  it('offers 0.75×, 1× and 1.25×', () => {
    expect([...PLAYBACK_RATES]).toEqual([0.75, 1, 1.25]);
  });

  it('stores the speed under the gl:v1 namespace', () => {
    expect(RATE_KEY.startsWith('gl:v1:')).toBe(true);
  });

  it('normalises stored speeds, falling back to 1×', () => {
    expect(normaliseRate(0.75)).toBe(0.75);
    expect(normaliseRate('1.25')).toBe(1.25);
    expect(normaliseRate(null)).toBe(1);
    expect(normaliseRate(2)).toBe(1);
    expect(normaliseRate('fast')).toBe(1);
    expect(normaliseRate({})).toBe(1);
  });

  it('cycles 0.75 → 1 → 1.25 → 0.75', () => {
    expect(nextRate(0.75)).toBe(1);
    expect(nextRate(1)).toBe(1.25);
    expect(nextRate(1.25)).toBe(0.75);
    expect(nextRate(3)).toBe(1.25); // unknown counts as 1×
  });

  it('formats speeds with a German decimal comma', () => {
    expect(formatRate(0.75)).toBe('0,75×');
    expect(formatRate(1)).toBe('1×');
    expect(formatRate(1.25)).toBe('1,25×');
  });

  it('formats times as m:ss and unknown durations as –:––', () => {
    expect(formatTime(0)).toBe('0:00');
    expect(formatTime(5.9)).toBe('0:05');
    expect(formatTime(65)).toBe('1:05');
    expect(formatTime(600)).toBe('10:00');
    expect(formatTime(NaN)).toBe('–:––');
    expect(formatTime(Infinity)).toBe('–:––');
    expect(formatTime(-1)).toBe('–:––');
  });

  it('words the replay counter in German', () => {
    expect(replayInfoText(2)).toBe('Noch 2 Wiederholungen');
    expect(replayInfoText(1)).toBe('Noch 1 Wiederholung');
    expect(replayInfoText(0)).toBe('Keine Wiederholung mehr');
  });

  it('limits replays and seeking only under exam conditions', () => {
    const practice = audioPlayAttrs(false);
    expect(practice['data-replay-limit']).toBeUndefined();
    expect(practice['data-enable-seeking']).toBe('1');
    expect(practice['data-enable-speed']).toBeUndefined();

    const exam = audioPlayAttrs(true);
    expect(exam['data-replay-limit']).toBe('2');
    expect(exam['data-enable-seeking']).toBeUndefined();
    expect(exam['data-enable-speed']).toBe('0');
  });
});
