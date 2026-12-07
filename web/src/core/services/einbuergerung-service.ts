// EinbuergerungService — remembers Einbürgerungstest attempts, per-question stats and
// Karteikasten box, the learner's setup, daily XP log, saved words and
// earned badges. Everything sits under gl:v1:einbuergerung:* so the Sicherung
// backup picks it up automatically.

import type { StorageService } from '@core/services/storage';
import { isStateCode, type GlossaryEntry, type StateCode } from '@core/content/einbuergerung';
import type { ExamResult } from '@core/engine/einbuergerung';
import { isoDate } from '@core/engine/sm2';
import {
  XP,
  boxOf,
  bestStreak,
  earnedBadges,
  examXp,
  nextStat,
  type BadgeContext,
  type DayLog,
  type QuestionStat,
} from '@core/engine/einbuergerung-learn';

export type { QuestionStat, DayLog } from '@core/engine/einbuergerung-learn';

const HISTORY_KEY = 'gl:v1:einbuergerung:history';
const STATS_KEY = 'gl:v1:einbuergerung:stats';
const PREFS_KEY = 'gl:v1:einbuergerung:prefs';
const DAYS_KEY = 'gl:v1:einbuergerung:days';
const GAME_KEY = 'gl:v1:einbuergerung:game';
const WORDS_KEY = 'gl:v1:einbuergerung:words';
/** Oldest attempts drop off beyond this — enough for a trend, small enough for localStorage. */
export const HISTORY_LIMIT = 100;
export const DAILY_GOALS = [10, 20, 33, 50] as const;

export type ExamKind = 'official' | 'custom' | 'retry' | 'topic' | 'new' | 'due' | 'endless' | 'kasten';
export type FeedbackMode = 'end' | 'instant';
/** How a test picks its questions: unseen first with reviews capped, or a plain random draw like the real test. */
export type Selection = 'smart' | 'random';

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

export interface EbtPrefs {
  state: StateCode | null;
  count: number;
  feedback: FeedbackMode;
  /** Questions per day that count as "goal reached". */
  dailyGoal: number;
  /** Test date (YYYY-MM-DD): no Karteikasten review gets scheduled after it. */
  examDate: string | null;
  selection: Selection;
}

/** Gamification bookkeeping that can't be derived from history/stats. */
export interface GameState {
  bestCombo: number;
  /** Ids of Begriffe drill sets finished without a mistake. */
  perfectDrills: string[];
  /** Badge id → ISO date it was first earned. */
  badges: Record<string, string>;
}

/** A glossary word the learner saved as a flashcard, in dictionary form. */
export interface SavedWord {
  de: string;
  article: 'der' | 'die' | 'das' | null;
  en: string;
  /** Exactly as it appeared in the question (what the learner tapped). */
  surface: string;
  qid: string;
  at: string;
}

const DEFAULT_PREFS: EbtPrefs = { state: null, count: 33, feedback: 'end', dailyGoal: 20, examDate: null, selection: 'smart' };

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/**
 * Glossary entry → dictionary form. The `note` carries it when the surface form is
 * inflected: "die Steuer, -n" → article die + Steuer; "gelten" → gelten.
 */
export function wordFromGlossary(g: GlossaryEntry): Pick<SavedWord, 'de' | 'article' | 'en' | 'surface'> {
  const note = g.note?.trim();
  const m = note?.match(/^(der|die|das)\s+([^,;(]+)/);
  if (m) return { de: m[2]!.trim(), article: m[1] as SavedWord['article'], en: g.en, surface: g.de };
  if (note && !/^(der|die|das)\//.test(note) && !note.includes(',')) return { de: note, article: null, en: g.en, surface: g.de };
  return { de: g.de, article: null, en: g.en, surface: g.de };
}

export class EinbuergerungService {
  constructor(private storage: StorageService) {}

  history(): Attempt[] {
    const raw = this.storage.get<unknown>(HISTORY_KEY);
    return Array.isArray(raw) ? (raw as Attempt[]) : [];
  }

  stats(): Record<string, QuestionStat> {
    const raw = this.storage.get<unknown>(STATS_KEY);
    return isRecord(raw) ? (raw as Record<string, QuestionStat>) : {};
  }

  days(): Record<string, DayLog> {
    const raw = this.storage.get<unknown>(DAYS_KEY);
    return isRecord(raw) ? (raw as Record<string, DayLog>) : {};
  }

  totalXp(): number {
    return Object.values(this.days()).reduce((sum, d) => sum + (d.xp || 0), 0);
  }

  game(): GameState {
    const raw = this.storage.get<Partial<GameState>>(GAME_KEY);
    return {
      bestCombo: Number.isFinite(raw?.bestCombo) ? (raw!.bestCombo as number) : 0,
      perfectDrills: Array.isArray(raw?.perfectDrills) ? raw!.perfectDrills : [],
      badges: isRecord(raw?.badges) ? (raw!.badges as Record<string, string>) : {},
    };
  }

  private logDay(answered: number, correct: number, xp: number, now: Date): void {
    const days = this.days();
    const key = isoDate(now);
    const d = days[key] ?? { answered: 0, correct: 0, xp: 0 };
    days[key] = { answered: d.answered + answered, correct: d.correct + correct, xp: d.xp + xp };
    this.storage.set(DAYS_KEY, days);
  }

  /**
   * Records a finished exam: appends the attempt, advances every answered question's
   * stat + schedule, logs the day's XP and keeps the best right-answer streak.
   * Skipped questions still count as wrong in the score, but they weren't really
   * seen, so they leave the stats and the repetition schedule alone.
   * Karteikasten sessions save every answer as it happens (`answer`), so they pass
   * `statsSaved` and every answered occurrence in `answeredIds` (repeats included).
   */
  record(input: {
    state: StateCode;
    kind: ExamKind;
    /** Questions the learner actually answered (a subset of the exam). */
    answeredIds: string[];
    result: ExamResult;
    durationSec: number;
    /** Longest run of right answers in this exam. */
    combo?: number;
    /** Stats were already updated answer by answer. */
    statsSaved?: boolean;
    now?: Date;
  }): { attempt: Attempt; xp: number } {
    const { result } = input;
    const now = input.now ?? new Date();
    const attempt: Attempt = {
      at: now.toISOString(),
      state: input.state,
      kind: input.kind,
      total: result.total,
      correct: result.correct,
      passMark: result.passMark,
      passed: result.passed,
      durationSec: Math.max(0, Math.round(input.durationSec)),
      wrongIds: [...new Set(result.wrongIds)],
    };
    this.storage.set(HISTORY_KEY, [...this.history(), attempt].slice(-HISTORY_LIMIT));

    if (!input.statsSaved) {
      const wrong = new Set(result.wrongIds);
      const stats = this.stats();
      const examDate = this.prefs().examDate;
      for (const id of input.answeredIds) stats[id] = nextStat(stats[id], !wrong.has(id), now, examDate);
      this.storage.set(STATS_KEY, stats);
    }

    const answered = input.answeredIds.length;
    const xp = examXp({ correct: result.correct, answered, total: result.total, official: input.kind === 'official', passed: result.passed });
    this.logDay(answered, result.correct, xp, now);
    if (input.combo) this.bumpCombo(input.combo);
    return { attempt, xp };
  }

  /** Saves one answer straight away (Karteikasten sessions); returns the question's new state. */
  answer(id: string, correct: boolean, now: Date = new Date()): QuestionStat {
    const stats = this.stats();
    stats[id] = nextStat(stats[id], correct, now, this.prefs().examDate);
    this.storage.set(STATS_KEY, stats);
    return stats[id]!;
  }

  /** Records a Begriffe drill round (no question stats — drills aren't catalogue questions). */
  recordDrill(input: { setId: string; total: number; correct: number; now?: Date }): number {
    const xp = input.correct * XP.drillCorrect;
    this.logDay(input.total, input.correct, xp, input.now ?? new Date());
    if (input.total > 0 && input.correct === input.total) {
      const g = this.game();
      if (!g.perfectDrills.includes(input.setId)) this.storage.set(GAME_KEY, { ...g, perfectDrills: [...g.perfectDrills, input.setId] });
    }
    return xp;
  }

  bumpCombo(combo: number): void {
    const g = this.game();
    if (combo > g.bestCombo) this.storage.set(GAME_KEY, { ...g, bestCombo: combo });
  }

  /**
   * Re-evaluates badges against everything stored plus the catalogue facts the
   * caller supplies; stores and returns the ids earned for the first time.
   */
  syncBadges(catalogue: Pick<BadgeContext, 'poolIds' | 'stateIds' | 'topics'>, now: Date = new Date()): string[] {
    const g = this.game();
    const earned = earnedBadges({
      ...catalogue,
      attempts: this.history(),
      stats: this.stats(),
      bestStreak: bestStreak(this.days()),
      bestCombo: g.bestCombo,
      wordsSaved: this.words().length,
      perfectDrills: g.perfectDrills.length,
    });
    const fresh = earned.filter(id => !g.badges[id]);
    if (fresh.length > 0) {
      const at = now.toISOString();
      this.storage.set(GAME_KEY, { ...g, badges: { ...g.badges, ...Object.fromEntries(fresh.map(id => [id, at])) } });
    }
    return fresh;
  }

  /** Ids in box 0 (Lernen) — answered wrong and not yet relearned. */
  weakIds(): string[] {
    return Object.entries(this.stats())
      .filter(([, s]) => boxOf(s) === 0)
      .map(([id]) => id);
  }

  // ── saved words ──
  words(): SavedWord[] {
    const raw = this.storage.get<unknown>(WORDS_KEY);
    return Array.isArray(raw) ? (raw as SavedWord[]) : [];
  }

  hasWord(g: GlossaryEntry): boolean {
    const { de, article } = wordFromGlossary(g);
    return this.words().some(w => w.de === de && w.article === article);
  }

  /** Saves the word, or removes it when already saved. Returns whether it is saved now. */
  toggleWord(g: GlossaryEntry, qid: string, now: Date = new Date()): boolean {
    const word = wordFromGlossary(g);
    const words = this.words();
    const i = words.findIndex(w => w.de === word.de && w.article === word.article);
    if (i >= 0) {
      words.splice(i, 1);
      this.storage.set(WORDS_KEY, words);
      return false;
    }
    this.storage.set(WORDS_KEY, [...words, { ...word, qid, at: now.toISOString() }]);
    return true;
  }

  removeWord(de: string, article: SavedWord['article']): void {
    this.storage.set(WORDS_KEY, this.words().filter(w => !(w.de === de && w.article === article)));
  }

  // ── prefs ──
  prefs(): EbtPrefs {
    const raw = this.storage.get<Partial<EbtPrefs>>(PREFS_KEY);
    if (!raw || typeof raw !== 'object') return { ...DEFAULT_PREFS };
    return {
      state: isStateCode(raw.state) ? raw.state : null,
      count: Number.isInteger(raw.count) && (raw.count as number) > 0 ? (raw.count as number) : DEFAULT_PREFS.count,
      feedback: raw.feedback === 'instant' ? 'instant' : 'end',
      dailyGoal: (DAILY_GOALS as readonly number[]).includes(raw.dailyGoal as number) ? (raw.dailyGoal as number) : DEFAULT_PREFS.dailyGoal,
      examDate: typeof raw.examDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.examDate) ? raw.examDate : null,
      selection: raw.selection === 'random' ? 'random' : 'smart',
    };
  }

  setPrefs(prefs: Partial<EbtPrefs>): void {
    this.storage.set(PREFS_KEY, { ...this.prefs(), ...prefs });
  }

  clear(): void {
    for (const key of [HISTORY_KEY, STATS_KEY, DAYS_KEY, GAME_KEY]) this.storage.remove(key);
  }
}
