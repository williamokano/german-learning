// Build-time only (Astro frontmatter, tests): reads trainer content from TRAINER/ at the repo root.

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/** `readTrainerFile('konnektoren/muster.txt')`; works from the repo root and from web/. */
export function readTrainerFile(path: string): string {
  const root = existsSync(join(process.cwd(), 'TRAINER')) ? process.cwd() : join(process.cwd(), '..');
  return readFileSync(join(root, 'TRAINER', path), 'utf8');
}
