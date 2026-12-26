// TrainerService — Karteikasten state per pattern, accuracy per step, daily log and settings
// of one step trainer. Everything sits under gl:v1:<namespace>:* so the Sicherung backup
// picks it up automatically.

import type { StorageService } from '@core/services/storage';
import { nextStat, type DayLog, type QuestionStat } from '@core/engine/einbuergerung-learn';
import { TRAINER_LEVELS, type TrainerLevel } from '@core/engine/trainer';
import { isoDate } from '@core/engine/sm2';

export const TRAINER_GOALS = [10, 20, 30, 50] as const;

export interface StepTally {
  right: number;
  total: number;
}
export type StepTallies = Record<string, StepTally>;
export interface StepResult {
  kind: string;
  ok: boolean;
}

export interface TrainerPrefs {
  level: TrainerLevel;
  /** How steps that can be typed are answered. */
  input: 'choice' | 'type';
  /** Sentences per day. */
  dailyGoal: number;
}

const DEFAULT_PREFS: TrainerPrefs = { level: 'B1', input: 'choice', dailyGoal: 20 };
const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

export class TrainerService {
  /** `namespace`: "praepositionen", "trainer:konnektoren" … */
  constructor(private storage: StorageService, private namespace: string) {}

  private key(name: 'stats' | 'steps' | 'days' | 'prefs'): string {
    return `gl:v1:${this.namespace}:${name}`;
  }

  private record<T>(key: string): Record<string, T> {
    const raw = this.storage.get<unknown>(key);
    return isRecord(raw) ? (raw as Record<string, T>) : {};
  }

  stats(): Record<string, QuestionStat> {
    return this.record<QuestionStat>(this.key('stats'));
  }

  days(): Record<string, DayLog> {
    return this.record<DayLog>(this.key('days'));
  }

  steps(): StepTallies {
    return this.record<StepTally>(this.key('steps'));
  }

  /**
   * Saves one finished sentence. The pattern counts as right only when every step was.
   * Practice of a single skill passes `schedule: false`: it says nothing about whether the
   * rest is remembered, so the Karteikasten stays as it is.
   */
  answer(id: string, results: readonly StepResult[], opts: { schedule?: boolean; now?: Date } = {}): QuestionStat | undefined {
    const now = opts.now ?? new Date();
    const correct = results.every(r => r.ok);

    const steps = this.steps();
    for (const r of results) {
      const t = steps[r.kind] ?? { right: 0, total: 0 };
      steps[r.kind] = { right: t.right + (r.ok ? 1 : 0), total: t.total + 1 };
    }
    this.storage.set(this.key('steps'), steps);

    const days = this.days();
    const key = isoDate(now);
    const d = days[key] ?? { answered: 0, correct: 0, xp: 0 };
    days[key] = { ...d, answered: d.answered + 1, correct: d.correct + (correct ? 1 : 0) };
    this.storage.set(this.key('days'), days);

    const stats = this.stats();
    if (opts.schedule !== false) {
      stats[id] = nextStat(stats[id], correct, now);
      this.storage.set(this.key('stats'), stats);
    }
    return stats[id];
  }

  prefs(): TrainerPrefs {
    const raw = this.record<unknown>(this.key('prefs'));
    return {
      level: TRAINER_LEVELS.includes(raw.level as TrainerLevel) ? (raw.level as TrainerLevel) : DEFAULT_PREFS.level,
      input: raw.input === 'type' ? 'type' : 'choice',
      dailyGoal: (TRAINER_GOALS as readonly unknown[]).includes(raw.dailyGoal) ? (raw.dailyGoal as number) : DEFAULT_PREFS.dailyGoal,
    };
  }

  setPrefs(prefs: Partial<TrainerPrefs>): void {
    this.storage.set(this.key('prefs'), { ...this.prefs(), ...prefs });
  }
}
