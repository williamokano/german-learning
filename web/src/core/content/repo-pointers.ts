/**
 * exercises.yml is written for the repo too, where answers live in a separate
 * solutions.md: "Answers in solutions.md.", "Model in solutions.md — write yours
 * first.", and THEMEN intros open with an author note ("Standalone drill set, not
 * tied to any lesson."). On the website answers are checked inline and those
 * files are never shown, so the web collection drops such sentences (#478).
 *
 * Sentences never span a line break here, so passages and line structure in
 * `instructions` stay intact.
 */
const POINTER = String.raw`(?:\x60?(?:exercises|solutions)\.md\x60?|Standalone drill set)`;
const SENTENCE = String.raw`[^.!?\n]*${POINTER}[^.!?\n]*[.!?]?`;
/** A pointer sentence at the start of a line, with the space after it. */
const AT_LINE_START = new RegExp(String.raw`(^|\n)${SENTENCE}[ \t]*`, 'g');
/** A pointer sentence after another sentence on the same line, with the space before it. */
const MID_LINE = new RegExp(String.raw`(?<=[.!?:])${SENTENCE}`, 'g');

/** Fields that carry learner-facing prose. */
const FIELDS = new Set(['intro', 'instructions', 'instructionsEn', 'prompt']);

export function stripRepoPointers(text: string): string {
  return text.replace(AT_LINE_START, '$1').replace(MID_LINE, '').trimEnd();
}

/** Returns `value` with every learner-facing prose field cleaned, at any depth. */
export function stripRepoPointersDeep<T>(value: T): T {
  if (Array.isArray(value)) return value.map(stripRepoPointersDeep) as T;
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.entries(value).map(([k, v]) => [
      k,
      FIELDS.has(k) && typeof v === 'string' ? stripRepoPointers(v) || undefined : stripRepoPointersDeep(v),
    ]),
  ) as T;
}
