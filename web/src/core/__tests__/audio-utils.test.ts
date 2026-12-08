import { describe, it, expect } from 'vitest';
import { RATES, nextRate, parseRate, rateLabel, formatTime, replayInfoText } from '../../scripts/audio-utils';

describe('audio player helpers (#483)', () => {
  it('offers 0.75×, 1× and 1.25× and cycles 1 → 1.25 → 0.75 → 1', () => {
    expect([...RATES]).toEqual([0.75, 1, 1.25]);
    expect(nextRate(1)).toBe(1.25);
    expect(nextRate(1.25)).toBe(0.75);
    expect(nextRate(0.75)).toBe(1);
    expect(nextRate(3)).toBe(0.75); // unknown speed: starts the cycle
  });

  it('reads only supported speeds back from storage', () => {
    expect(parseRate('0.75')).toBe(0.75);
    expect(parseRate('1.25')).toBe(1.25);
    expect(parseRate(null)).toBe(1);
    expect(parseRate('2')).toBe(1);
    expect(parseRate('abc')).toBe(1);
  });

  it('labels speeds with a German decimal comma', () => {
    expect(rateLabel(0.75)).toBe('0,75×');
    expect(rateLabel(1)).toBe('1×');
  });

  it('formats times as m:ss', () => {
    expect(formatTime(0)).toBe('0:00');
    expect(formatTime(5.9)).toBe('0:05');
    expect(formatTime(65)).toBe('1:05');
    expect(formatTime(NaN)).toBe('0:00');
    expect(formatTime(Infinity)).toBe('0:00');
  });

  it('counts exam replays in German', () => {
    expect(replayInfoText(2)).toBe('Noch 2 Wiederholungen');
    expect(replayInfoText(1)).toBe('Noch 1 Wiederholung');
    expect(replayInfoText(0)).toBe('Keine Wiederholung mehr');
  });
});
