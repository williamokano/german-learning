import { describe, it, expect } from 'vitest';
import { readTrainerFile } from '@core/content/trainer-files';
import { declineDeterminer, type Genus, type Kasus } from '@core/engine/deklination';
import { cardProblems, plain } from '@core/engine/trainer';
import { ERSATZ, FORM_ROWS, OHNE_FORM, STEP_NAME, buildCard, buildSteps, da, parseDaWo, pronounFor, wo } from '@core/engine/trainers/da-wo';

const patterns = parseDaWo(readTrainerFile('da-wo/muster.txt'));
const byId = new Map(patterns.map(p => [p.id, p]));
const all = patterns.flatMap(p => p.sentences.map((s, i) => ({ p, s, i, line: `${p.id}: ${s.before}[]${s.after}` })));
const card = (id: string, i = 0, formOnly = false) => buildCard(byId.get(id)!, i, { formOnly });

describe('forms', () => {
  it('inserts r only before a vowel', () => {
    expect(['auf', 'über', 'an', 'in', 'unter', 'um', 'aus'].map(wo)).toEqual(['worauf', 'worüber', 'woran', 'worin', 'worunter', 'worum', 'woraus']);
    expect(['für', 'mit', 'von', 'zu', 'gegen', 'bei', 'nach', 'vor'].map(da)).toEqual(['dafür', 'damit', 'davon', 'dazu', 'dagegen', 'dabei', 'danach', 'davor']);
  });
  it('picks the pronoun by gender, number and case', () => {
    expect((['m', 'f', 'n', 'p'] as Genus[]).map(g => `${pronounFor(g).akk} ${pronounFor(g).dat}`)).toEqual(['ihn ihm', 'sie ihr', 'es ihm', 'sie ihnen']);
  });
  it('never lists a preposition without compounds in the table', () => {
    for (const r of FORM_ROWS) expect(OHNE_FORM).not.toContain(r.prep);
  });
});

describe('muster.txt', () => {
  it('has unique, storable ids, three sentences each and no sentence twice', () => {
    expect(byId.size).toBe(patterns.length);
    expect(patterns.length).toBeGreaterThan(100);
    for (const p of patterns) {
      expect(p.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(p.sentences.length, p.id).toBeGreaterThanOrEqual(3);
    }
    expect(new Set(all.map(x => x.line)).size).toBe(all.length);
    for (const id of ['frage-warten-auf', 'antwort-warten-auf', 'satz-abhaengen-von', 'ohne', 'ersatz-seit', 'damit-ziel', 'damit-sache']) expect(byId.has(id), id).toBe(true);
  });

  it('offers three different wrong prepositions', () => {
    for (const p of patterns.filter(x => x.group !== 'dort' && x.group !== 'damit')) {
      expect(new Set([p.prep, ...p.wrong]).size, p.id).toBe(4);
    }
  });

  it('builds compounds only with prepositions that have them', () => {
    for (const p of patterns) expect(OHNE_FORM.includes(p.prep), p.id).toBe(p.group === 'ohne' || p.group === 'ersatz');
    expect(patterns.filter(p => p.group === 'ersatz').map(p => p.prep).sort()).toEqual(Object.keys(ERSATZ).sort());
  });

  it('asks about persons and things in every question and answer pattern', () => {
    for (const p of patterns.filter(x => x.group === 'frage' || x.group === 'antwort')) {
      expect(new Set(p.sentences.map(s => s.referent!.person)).size, p.id).toBe(2);
    }
  });

  it('does not give the preposition, pronoun or compound away in the sentence', () => {
    for (const { p, s, line } of all.filter(x => ['frage', 'antwort', 'satz'].includes(x.p.group))) {
      const words = `${s.before} ${s.after}`.toLowerCase().match(/[a-zäöüß]+/g)!;
      // Separable "auf" of aufpassen is a different word at the end of the clause.
      const own = p.word === 'aufpassen' ? [] : [p.prep];
      for (const w of [...own, wo(p.prep), da(p.prep), ...(p.group === 'antwort' ? ['ihn', 'ihnen'] : [])]) expect(words, line).not.toContain(w);
    }
  });

  it('gives articles that exist for the gender', () => {
    const cases: Kasus[] = ['nom', 'akk', 'dat', 'gen'];
    const dets = ['der', 'dieser', 'mein', 'dein', 'sein', 'ihr', 'Ihr', 'unser', 'euer', 'ein'];
    const forms = (g: Genus) => new Set(dets.filter(d => g !== 'p' || d !== 'ein').flatMap(d => cases.map(k => declineDeterminer(d, g, k).toLowerCase())));
    const known = new Set((['m', 'f', 'n', 'p'] as Genus[]).flatMap(g => [...forms(g)]));
    for (const { s, line } of all) {
      const first = s.referent?.genus ? s.referent.text.split(' ')[0]!.toLowerCase() : '';
      if (known.has(first)) expect(forms(s.referent!.genus!).has(first), line).toBe(true);
    }
  });

  it('puts a comma before every clause that darauf points to', () => {
    for (const { s, line } of all.filter(x => x.p.group === 'satz')) expect(s.after, line).toMatch(/, (<(dass|ob)>|\p{L})/u);
  });

  it('offers both continuations of damit with the same words', () => {
    for (const { s, line } of all.filter(x => x.p.group === 'damit')) {
      const words = (t: string) => t.split(' ').sort().join(' ');
      if (!/auf/.test(s.gap[0]!)) expect(words(s.gap[0]!), line).toBe(words(s.gap[1]!));
    }
  });
});

describe('cards', () => {
  it('are clean for every sentence, in every mode', () => {
    const bad = all.flatMap(({ p, i }) => [
      ...cardProblems(buildCard(p, i)),
      ...(p.group === 'frage' || p.group === 'antwort' ? cardProblems(buildCard(p, i, { formOnly: true })) : []),
    ]);
    expect(bad).toEqual([]);
  });

  it('names every step and offers four forms', () => {
    for (const { p, s, line } of all) for (const st of buildSteps(p, s)) {
      expect(STEP_NAME, line).toHaveProperty(st.kind);
      if (st.kind === 'form' || st.kind === 'prep') expect(st.options, line).toHaveLength(4);
    }
  });

  it('never offers "auf was" and leaves no markup behind', () => {
    for (const { p, i, line } of all) {
      const c = buildCard(p, i);
      expect(c.steps.flatMap(s => s.options).filter(o => / was$/.test(o)), line).toEqual([]);
      expect([c.solved, ...c.prompts].join(' '), line).not.toMatch(/[{}[\]<>|]/);
    }
  });

  it('never offers the pronoun people also use for things', () => {
    for (const { p, s, line } of all.filter(x => x.p.group === 'antwort' && !x.s.referent!.person && x.s.referent!.genus && x.s.referent!.genus !== 'n')) {
      const right = `${p.prep} ${pronounFor(s.referent!.genus!)[p.kasus as 'akk' | 'dat']}`;
      expect(buildSteps(p, s).find(x => x.kind === 'form')!.options, line).not.toContain(right);
    }
  });

  it('solves questions, answers and clauses', () => {
    expect(card('frage-warten-auf').solved).toBe('**Worauf** wartest du? – Der Bus hat schon wieder Verspätung.');
    expect(card('frage-warten-auf', 1).solved).toBe('**Auf wen** wartet ihr denn noch? – Paul sucht noch seine Jacke.');
    expect(card('antwort-warten-auf', 1).solved).toBe('Unser Kollege steht noch im Stau. Wir warten mit dem Essen **auf ihn**.');
    expect(card('satz-abhaengen-von').solved).toBe('Es hängt **davon** ab, **ob** es regnet oder nicht.');
    expect(plain(card('ohne-gegenueber').solved)).toMatch(/ihm gegenüber\.$/);
    expect(plain(card('ersatz-seit').solved)).toContain('. Seitdem habe ich');
  });

  it('asks the steps in order and reveals the connector only at the end', () => {
    expect(card('frage-warten-auf').steps.map(s => s.kind)).toEqual(['bezug', 'prep', 'form']);
    expect(card('frage-warten-auf', 0, true).steps.map(s => s.kind)).toEqual(['form']);
    expect(card('satz-abhaengen-von').prompts).toEqual([
      'Es hängt _____ ab, … es regnet oder nicht.', 'Es hängt _____ ab, … es regnet oder nicht.', 'Es hängt davon ab, ___ es regnet oder nicht.',
    ]);
  });

  it('accepts typed forms, but not the colloquial or misspelt ones', () => {
    const form = card('frage-warten-auf').steps[2]!;
    for (const ok of ['worauf', ' Worauf ']) expect(form.accept!(ok), ok).toBe(true);
    for (const bad of ['auf was', 'woauf', 'auf wen', '']) expect(form.accept!(bad), bad).toBe(false);
    expect(card('dort-oder-dorthin', 1).steps[1]!.accept!('dahin')).toBe(true);
  });
});

describe('parser', () => {
  const head = '# warten | auf | akk | A2 | to wait for | für an über\n';
  it.each([
    ['F [] wartest du? = x', /Bezugswort/],
    ['F Wartest du? = x', /Lücke/],
    ['F [] wartest du? – {m:Der Bus} kommt.', /English/],
    ['X [] wartest du? = x', /unbekanntem Zeichen/],
    ['S Ich warte [], <weil> du kommst. = x', /Konnektor/],
    ['W Ich war [hier]. = x', /dorthin/],
    ['D Ich lerne, damit [ich es kann]. = x', /Inhalt/],
  ])('rejects %s', (line, msg) => {
    expect(() => parseDaWo(head + line)).toThrow(msg);
  });
  it('rejects bad headers', () => {
    expect(() => parseDaWo('# warten | auf | akk | A2 | x')).toThrow(/6 Felder/);
    expect(() => parseDaWo('# warten | auf | akk | C2 | x | a b c')).toThrow(/Niveau/);
    expect(() => parseDaWo('F [] x = y')).toThrow(/Kopfzeile/);
  });
});
