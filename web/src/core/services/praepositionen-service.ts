// PraepositionenService — Karteikasten state per pattern, accuracy per step, daily log and
// settings of the Präpositionen trainer. Everything sits under gl:v1:praepositionen:* so the
// Sicherung backup picks it up automatically.

import type { StorageService } from '@core/services/storage';
import { PRAEP_LEVELS, type PraepLevel } from '@core/content/praepositionen';
import { nextStat, type DayLog, type QuestionStat } from '@core/engine/einbuergerung-learn';
import type { StepKind } from '@core/engine/praepositionen';
import { isoDate } from '@core/engine/sm2';

const STATS_KEY = 'gl:v1:praepositionen:stats';
const STEPS_KEY = 'gl:v1:praepositionen:steps';
const DAYS_KEY = 'gl:v1:praepositionen:days';
const PREFS_KEY = 'gl:v1:praepositionen:prefs';

export const PRAEP_GOALS = [10, 20, 30, 50] as const;

export interface StepTally {
  right: number;
  total: number;
}
export type StepTallies = Record<StepKind, StepTally>;
export interface StepResult {
  kind: StepKind;
  ok: boolean;
}

export interface PraepPrefs {
  level: PraepLevel;
  /** How the last step is answered. */
  input: 'choice' | 'type';
  /** Sentences per day. */
  dailyGoal: number;
}

const DEFAULT_PREFS: PraepPrefs = { level: 'B1', input: 'choice', dailyGoal: 20 };
const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

export class PraepositionenService {
  constructor(private storage: StorageService) {}

  private record<T>(key: string): Record<string, T> {
    const raw = this.storage.get<unknown>(key);
    return isRecord(raw) ? (raw as Record<string, T>) : {};
  }

  stats(): Record<string, QuestionStat> {
    return this.record<QuestionStat>(STATS_KEY);
  }

  days(): Record<string, DayLog> {
    return this.record<DayLog>(DAYS_KEY);
  }

  steps(): StepTallies {
    const raw = this.record<StepTally>(STEPS_KEY);
    const of = (k: StepKind): StepTally => ({ right: raw[k]?.right ?? 0, total: raw[k]?.total ?? 0 });
    return { prep: of('prep'), frage: of('frage'), kasus: of('kasus'), form: of('form') };
  }

  /**
   * Saves one finished sentence. The pattern counts as right only when every step was.
   * Declension-only practice passes `schedule: false`: it says nothing about whether the
   * preposition and case are remembered, so the Karteikasten stays as it is.
   */
  answer(id: string, results: readonly StepResult[], opts: { schedule?: boolean; now?: Date } = {}): QuestionStat | undefined {
    const now = opts.now ?? new Date();
    const correct = results.every(r => r.ok);

    const steps = this.steps();
    for (const r of results) {
      steps[r.kind].total++;
      if (r.ok) steps[r.kind].right++;
    }
    this.storage.set(STEPS_KEY, steps);

    const days = this.days();
    const key = isoDate(now);
    const d = days[key] ?? { answered: 0, correct: 0, xp: 0 };
    days[key] = { ...d, answered: d.answered + 1, correct: d.correct + (correct ? 1 : 0) };
    this.storage.set(DAYS_KEY, days);

    const stats = this.stats();
    if (opts.schedule !== false) {
      stats[id] = nextStat(stats[id], correct, now);
      this.storage.set(STATS_KEY, stats);
    }
    return stats[id];
  }

  prefs(): PraepPrefs {
    const raw = this.record<unknown>(PREFS_KEY);
    return {
      level: PRAEP_LEVELS.includes(raw.level as PraepLevel) ? (raw.level as PraepLevel) : DEFAULT_PREFS.level,
      input: raw.input === 'type' ? 'type' : 'choice',
      dailyGoal: (PRAEP_GOALS as readonly unknown[]).includes(raw.dailyGoal) ? (raw.dailyGoal as number) : DEFAULT_PREFS.dailyGoal,
    };
  }

  setPrefs(prefs: Partial<PraepPrefs>): void {
    this.storage.set(PREFS_KEY, { ...this.prefs(), ...prefs });
  }
}
