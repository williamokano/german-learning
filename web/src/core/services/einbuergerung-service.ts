// EinbuergerungService — remembers Einbürgerungstest attempts, per-question stats and
// the learner's setup (Bundesland, length, feedback mode). Everything sits under
// gl:v1:einbuergerung:* so the Sicherung backup picks it up automatically.

import type { StorageService } from '@core/services/storage';
import { isStateCode, type StateCode } from '@core/content/einbuergerung';
import type { ExamResult } from '@core/engine/einbuergerung';

const HISTORY_KEY = 'gl:v1:einbuergerung:history';
const STATS_KEY = 'gl:v1:einbuergerung:stats';
const PREFS_KEY = 'gl:v1:einbuergerung:prefs';
/** Oldest attempts drop off beyond this — enough for a trend, small enough for localStorage. */
export const HISTORY_LIMIT = 100;

export type ExamKind = 'official' | 'custom' | 'retry';
export type FeedbackMode = 'end' | 'instant';

export interface Attempt {
  at: string; // ISO timestamp of submission
  state: StateCode;
  kind: ExamKind;
  total: number;
  correct: number;
  passMark: number;
  passed: boolean;
  durationSec: number;
  wrongIds: string[];
}

export interface QuestionStat {
  seen: number;
  wrong: number;
  /** Whether the most recent answer was right — "still shaky" vs. "fixed now". */
  lastCorrect: boolean;
}

export interface EbtPrefs {
  state: StateCode | null;
  count: number;
  feedback: FeedbackMode;
}

const DEFAULT_PREFS: EbtPrefs = { state: null, count: 33, feedback: 'end' };

export class EinbuergerungService {
  constructor(private storage: StorageService) {}

  history(): Attempt[] {
    const raw = this.storage.get<unknown>(HISTORY_KEY);
    return Array.isArray(raw) ? (raw as Attempt[]) : [];
  }

  stats(): Record<string, QuestionStat> {
    const raw = this.storage.get<unknown>(STATS_KEY);
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, QuestionStat>) : {};
  }

  /** Records a finished exam: appends the attempt and updates every asked question's stat. */
  record(input: {
    state: StateCode;
    kind: ExamKind;
    askedIds: string[];
    result: ExamResult;
    durationSec: number;
    now?: Date;
  }): Attempt {
    const { result } = input;
    const attempt: Attempt = {
      at: (input.now ?? new Date()).toISOString(),
      state: input.state,
      kind: input.kind,
      total: result.total,
      correct: result.correct,
      passMark: result.passMark,
      passed: result.passed,
      durationSec: Math.max(0, Math.round(input.durationSec)),
      wrongIds: result.wrongIds,
    };
    this.storage.set(HISTORY_KEY, [...this.history(), attempt].slice(-HISTORY_LIMIT));

    const wrong = new Set(result.wrongIds);
    const stats = this.stats();
    for (const id of input.askedIds) {
      const prev = stats[id] ?? { seen: 0, wrong: 0, lastCorrect: false };
      const isWrong = wrong.has(id);
      stats[id] = { seen: prev.seen + 1, wrong: prev.wrong + (isWrong ? 1 : 0), lastCorrect: !isWrong };
    }
    this.storage.set(STATS_KEY, stats);
    return attempt;
  }

  /** Ids whose latest answer was wrong — the "Schwache Fragen" pool. */
  weakIds(): string[] {
    return Object.entries(this.stats())
      .filter(([, s]) => !s.lastCorrect)
      .map(([id]) => id);
  }

  prefs(): EbtPrefs {
    const raw = this.storage.get<Partial<EbtPrefs>>(PREFS_KEY);
    if (!raw || typeof raw !== 'object') return { ...DEFAULT_PREFS };
    return {
      state: isStateCode(raw.state) ? raw.state : null,
      count: Number.isInteger(raw.count) && (raw.count as number) > 0 ? (raw.count as number) : DEFAULT_PREFS.count,
      feedback: raw.feedback === 'instant' ? 'instant' : 'end',
    };
  }

  setPrefs(prefs: EbtPrefs): void {
    this.storage.set(PREFS_KEY, prefs);
  }

  clear(): void {
    this.storage.remove(HISTORY_KEY);
    this.storage.remove(STATS_KEY);
  }
}
