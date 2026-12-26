import { defineCollection, z } from 'astro:content';
import { file, glob } from 'astro/loaders';
import { ExerciseSet } from './core/content/schema';
import { LEVELS } from './core/content/levels';
import { CommittedVocabSet } from './core/content/vocab';
import { stripRepoPointersDeep } from './core/content/repo-pointers';
import { PraepPattern, parseMuster } from './core/content/praepositionen';
import { BegriffSet, EbtHelp, EbtQuestion, EbtTopic, parseThemen } from './core/content/einbuergerung';

const lessonSchema = z.object({
  level:    z.enum(LEVELS).optional(),
  number:   z.number().int().positive().optional(),
  slug:     z.string().optional(),
  title:    z.string().optional(),
  titleEn:  z.string().optional(),
  canDo:    z.array(z.string()).optional(),
  grammar:  z.array(z.string()).optional(),
  buildsOn: z.array(z.string()).optional(),
});

// Always use the filepath as the entry id, even when frontmatter has a `slug:` field.
// Astro's default generateId returns data.slug when present, which loses the level/number
// prefix and breaks the [level]/[lesson] routing. We strip only the extension.
const byFilepath = ({ entry }: { entry: string }) =>
  entry.replace(/\.(md|mdx)$/, '').toLowerCase();

const lessons = defineCollection({
  loader: glob({ pattern: '*/*/lesson.{md,mdx}', base: '../', generateId: byFilepath }),
  schema: lessonSchema,
});

const lessonsShort = defineCollection({
  loader: glob({ pattern: '*/*/lesson-short.{md,mdx}', base: '../', generateId: byFilepath }),
  schema: lessonSchema,
});

const exercises = defineCollection({
  loader: glob({ pattern: '*/*/exercises.yml', base: '../' }),
  // The YAML also feeds the repo's exercises.md/solutions.md; drop its pointers to those files.
  schema: ExerciseSet.transform(stripRepoPointersDeep),
});

const vocab = defineCollection({
  loader: glob({ pattern: '*/*/vocab.yml', base: '../' }),
  schema: CommittedVocabSet,
});

// Einbürgerungstest catalogue: one JSON array, each object has its own `id`.
const einbuergerung = defineCollection({
  loader: file('../EINBUERGERUNGSTEST/fragen.json'),
  schema: EbtQuestion,
});

// English help per question, keyed by question id (EINBUERGERUNGSTEST/fragen.en.json).
const einbuergerungEn = defineCollection({
  loader: file('../EINBUERGERUNGSTEST/fragen.en.json'),
  schema: EbtHelp,
});

const einbuergerungThemen = defineCollection({
  loader: file('../EINBUERGERUNGSTEST/themen.json', { parser: parseThemen }),
  schema: EbtTopic,
});

const einbuergerungBegriffe = defineCollection({
  loader: file('../EINBUERGERUNGSTEST/begriffe.json', { parser: text => JSON.parse(text).sets }),
  schema: BegriffSet,
});

// Präpositionen trainer patterns, one entry per pattern (PRAEPOSITIONEN/muster.txt).
const praepositionen = defineCollection({
  loader: file('../PRAEPOSITIONEN/muster.txt', { parser: text => parseMuster(text) }),
  schema: PraepPattern,
});

export const collections = {
  lessons, 'lessons-short': lessonsShort, exercises, vocab,
  einbuergerung, einbuergerungEn, einbuergerungThemen, einbuergerungBegriffe,
  praepositionen,
};
