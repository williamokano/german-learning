import { describe, it, expect } from 'vitest';
import { readTrainerFile } from '@core/content/trainer-files';
import { cardProblems, plain } from '@core/engine/trainer';
import {
  KLASSEN, KONTRAST, buildCard, canRecognise, clause, klasseOf, parseKonnektoren, rightClause, solvedSentence, type Klasse, type View,
} from '@core/engine/trainers/konnektoren';

const patterns = parseKonnektoren(readTrainerFile('konnektoren/muster.txt'));
const byId = new Map(patterns.map(p => [p.id, p]));
const all = patterns.flatMap(p => p.sentences.map((s, i) => ({ p, s, i })));
const at = (id: string, i: number) => { const p = byId.get(id)!; return { p, s: p.sentences[i]! }; };

/** Fit the same two clauses in the same direction, so meaning can't tell them apart. */
const SYNONYMS = [
  ['weil', 'da', 'denn'], ['deshalb', 'deswegen', 'darum', 'sodass'], ['trotzdem', 'dennoch', 'aber'], ['obwohl', 'aber'],
  ['bevor', 'dann', 'danach'], ['nachdem', 'sobald'], ['wenn', 'falls'], ['wenn', 'sobald'], ['und', 'außerdem'], ['oder', 'sonst'],
  ['während', 'inzwischen'], ['während', 'aber'], ['um…zu', 'weil'],
  // "da" + verb also means dann/deshalb.
  ['da', 'dann', 'danach', 'deshalb', 'deswegen', 'darum'],
];

describe('muster.txt', () => {
  it('has unique ids, a rule and at least three sentences per pattern', () => {
    expect(byId.size).toBe(patterns.length);
    for (const p of patterns) {
      expect(p.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(p.rule, p.id).not.toBe('');
      expect(p.note ?? '', p.id).not.toContain('**'); // StepCard shows notes as plain text
      expect(p.sentences.length, p.id).toBeGreaterThanOrEqual(3);
    }
  });
  it('covers every connector', () => {
    const words = new Set(patterns.map(p => p.word));
    for (const w of Object.values(KLASSEN).flatMap(k => k.words)) expect(words, w).toContain(w);
  });
  it('never offers a synonym or an unknown connector', () => {
    for (const p of patterns) for (const w of p.wrong) {
      expect(SYNONYMS.some(g => g.includes(p.word) && g.includes(w)), `${p.id}: ${w}`).toBe(false);
      if (w !== 'den') klasseOf(w); // "den" only competes with the relative pronoun "das"
    }
    // Same subject: damit would be fine too. Different subjects: um … zu is impossible.
    expect(byId.get('um-zu')!.wrong).not.toContain('damit');
    for (const s of byId.get('damit')!.sentences) expect(s.main.toLowerCase().startsWith(`${s.subj.toLowerCase()} `), s.main).toBe(false);
    for (const s of byId.get('um-zu')!.sentences) expect(s.main.toLowerCase().startsWith(`${s.subj} `), s.main).toBe(true);
  });
  it('puts sondern only after a negation', () => {
    for (const s of byId.get('sondern')!.sentences) expect(s.main).toMatch(/\b(nicht|kein\w*)\b/);
  });
  it('rejects malformed input', () => {
    const h = (w: string) => `# ${w} | grund | A2 | x | obwohl | folge\n`;
    expect(() => parseKonnektoren('Ich + er / ist / da = x')).toThrow(/Kopfzeile/);
    expect(() => parseKonnektoren('# weil | grund | A2')).toThrow(/6 Felder/);
    expect(() => parseKonnektoren(h('weill'))).toThrow(/Konnektor/);
    expect(() => parseKonnektoren(h('weil').replace('folge', 'folgen'))).toThrow(/Beziehung/);
    expect(() => parseKonnektoren(h('weil').replace('A2', 'A9'))).toThrow(/Niveau/);
    expect(() => parseKonnektoren(`${h('weil')}Ich gehe.`)).toThrow(/English/);
    expect(() => parseKonnektoren(`${h('weil')}Ich gehe + er / kommt = x`)).toThrow(/Subjekt/);
    expect(() => parseKonnektoren(`${h('da')}Ich gehe + er / ist / sehr müde = x`)).toThrow(/zweiteilig/);
    expect(() => parseKonnektoren(`${h('ohne…zu')}Er geht + er / sagt / ein Wort / sagen = x`)).toThrow(/allein/);
  });
});

describe('word order', () => {
  it('computes separable verbs and verb pairs', () => {
    const { s } = at('sobald', 0);
    expect(clause(s, 'normal')).toBe('ich komme am Flughafen an');
    expect(clause(s, 'inversion')).toBe('komme ich am Flughafen an');
    expect(clause(s, 'ende')).toBe('ich am Flughafen ankomme');
    const da = at('da', 0).s;
    expect(clause(da, 'ende')).toBe('der letzte Zug schon abgefahren ist');
    expect(clause(da, 'zuFrueh')).toBe('der letzte Zug schon ist abgefahren');
  });
  it('builds infinitive clauses', () => {
    const { s } = at('um-zu', 2);
    expect(clause(s, 'zu')).toBe('seine Mutter anzurufen');
    expect(clause(s, 'zuFalsch')).toBe('seine Mutter zu anrufen');
    expect(clause(s, 'mitSubjekt')).toBe('er seine Mutter anrufen wollte');
    expect(clause(at('ohne-zu', 0).s, 'mitSubjekt')).toBe('er sich von uns verabschiedet');
  });
  it('joins the sentence the way its class demands', () => {
    const solved = (id: string, i: number) => { const { p, s } = at(id, i); return solvedSentence(p, s); };
    expect(solved('weil', 0)).toBe('Ich bleibe heute im Bett, **weil** ich seit gestern Fieber **habe**.');
    expect(solved('denn', 0)).toBe('Ich kann heute nicht kommen, **denn** ich **muss** bis acht Uhr arbeiten.');
    expect(solved('deshalb', 0)).toBe('Ich bin krank, **deshalb bleibe** ich heute zu Hause.');
    expect(solved('und', 2)).toBe('Ich koche heute die Suppe **und** du **machst** den Salat.');
    expect(solved('wann', 0)).toBe('Weißt du, **wann** der Zug in Köln **ankommt**?');
    for (const { p, s } of all) expect(plain(solvedSentence(p, s)), p.id).toContain(`${p.word.split('…')[0]} ${rightClause(p.word, s)}${s.end}`);
  });
});

describe('cards', () => {
  it('are clean for every sentence in every view', () => {
    const views: View[] = ['verbinden', 'satzbau', 'erkennen'];
    const bad = all.flatMap(({ p, i }) => views.filter(v => v !== 'erkennen' || canRecognise(p)).flatMap(view => cardProblems(buildCard(p, i, { view }))));
    expect(bad).toEqual([]);
  });
  it('do not show the answer of the step being asked', () => {
    for (const { p, s, i } of all) {
      const c = buildCard(p, i);
      const k = c.steps.findIndex(x => x.kind === 'konnektor');
      const word = new RegExp(`(^|[^\\p{L}])${p.word.split('…')[0]}($|[^\\p{L}])`, 'u');
      // "das" is also the article of the noun it refers to.
      if (p.word !== 'das') for (const t of c.prompts.slice(0, k + 1)) expect(t, p.id).not.toMatch(word);
      // Explanations stay visible, so they must not mention word order before it is asked.
      for (const st of c.steps.slice(0, -1)) expect(st.why, p.id).not.toMatch(/Position \d|Wortstellung|am Ende|Nebensatz|Hauptsatz/);
      expect(c.prompts.at(-1), p.id).not.toContain(rightClause(p.word, s));
    }
  });
  it('asks for the tense only after nachdem, following the main clause', () => {
    const tense = (i: number) => buildCard(byId.get('nachdem')!, i).steps.find(s => s.kind === 'zeitform')!.answer;
    expect([0, 1, 2, 3].map(tense)).toEqual(['Perfekt', 'Perfekt', 'Plusquamperfekt', 'Plusquamperfekt']);
    expect(all.filter(({ p, i }) => p.word !== 'nachdem' && buildCard(p, i).steps.length !== 3)).toEqual([]);
  });
  it('lets word order alone decide in "Nebensatz oder nicht?"', () => {
    for (const [word, others] of Object.entries(KONTRAST)) {
      expect(new Set([word, ...others].map(klasseOf)).size, word).toBe(4);
      // These also exist as adverb/pronoun with the verb right after them.
      if (klasseOf(word) === 'adverb') expect(others.some(o => ['da', 'damit', 'das'].includes(o)), word).toBe(false);
    }
    for (const { p, s } of all) {
      if (klasseOf(p.word) === 'infinitiv') continue;
      const seen = (['ende', 'normal', 'inversion'] as const).map(o => clause(s, o));
      expect(new Set(seen).size, `${p.id}: ${seen}`).toBe(3);
    }
    expect(Object.keys(KLASSEN) as Klasse[]).toHaveLength(4);
  });
  it('accepts the typed clause with or without the connector', () => {
    const step = buildCard(byId.get('weil')!, 0).steps.at(-1)!;
    for (const ok of ['ich seit gestern Fieber habe', 'weil ich seit gestern Fieber habe.']) expect(step.accept!(ok), ok).toBe(true);
    expect(step.accept!('ich habe seit gestern Fieber')).toBe(false);
  });
});
