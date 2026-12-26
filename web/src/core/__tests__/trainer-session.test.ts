import { describe, expect, it } from 'vitest';
import { SESSION_SIZE, buildSession, type TrainerPattern } from '@core/engine/trainer';

const patterns = (level: TrainerPattern['level'], n: number): TrainerPattern[] =>
  Array.from({ length: n }, (_, i) => ({ id: `${level}-${i}`, level }));

describe('buildSession', () => {
  it('starts mostly easy, but reaches higher levels even when there are many A1 patterns', () => {
    const session = buildSession([...patterns('B1', 100), ...patterns('A1', 90)], {});
    expect(new Set(session).size).toBe(SESSION_SIZE);
    expect(session.filter(id => id.startsWith('A1')).length).toBeGreaterThanOrEqual(Math.ceil((SESSION_SIZE * 2) / 3));

    // Random picks, so look at 20 sessions together.
    const seen = Array.from({ length: 20 }, () => buildSession([...patterns('B1', 100), ...patterns('A1', 90)], {})).flat();
    expect(seen.some(id => id.startsWith('B1'))).toBe(true);
  });

  it('uses every pattern of a small pool once', () => {
    expect(buildSession(patterns('A2', 3), {}).sort()).toEqual(['A2-0', 'A2-1', 'A2-2']);
  });
});
