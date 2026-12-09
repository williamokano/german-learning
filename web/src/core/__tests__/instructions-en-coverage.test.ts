import { describe, it, expect } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parse } from 'yaml';

// #484: every curriculum exercise (A1–C1) that has German instructions also has
// an English line, so the "Englische Hilfe" setting has something to show.
const REPO = resolve(__dirname, '../../../..');
const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1'];

describe('instructionsEn coverage', () => {
  it('every A1–C1 exercise with instructions has instructionsEn', () => {
    const missing: string[] = [];
    let checked = 0;
    for (const level of LEVELS) {
      for (const lesson of readdirSync(join(REPO, level))) {
        const file = join(REPO, level, lesson, 'exercises.yml');
        if (!existsSync(file)) continue;
        const data = parse(readFileSync(file, 'utf8')) as { exercises: Array<Record<string, unknown>> };
        for (const ex of data.exercises) {
          if (!ex.instructions) continue;
          checked++;
          if (typeof ex.instructionsEn !== 'string' || ex.instructionsEn.trim() === '') {
            missing.push(`${level}/${lesson} ${String(ex.id)}`);
          }
        }
      }
    }
    expect(checked).toBeGreaterThan(1000);
    expect(missing).toEqual([]);
  });
});
