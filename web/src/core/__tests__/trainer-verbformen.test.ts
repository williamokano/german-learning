import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { cardProblems, plain } from '@core/engine/trainer';
import { FILTER, STEP_NAME, bauOf, buildCard, isKonjunktiv, parseVerbformen, passivGroup } from '@core/engine/trainers/verbformen';
import { PERSONS, VERBS, konjunktiv2, konjunktivForms, praesens, praeteritum, verb } from '@core/engine/trainers/verbformen-verben';

const patterns = parseVerbformen(readFileSync(resolve(__dirname, '../../../../TRAINER/verbformen/muster.txt'), 'utf8'));
const byId = new Map(patterns.map(p => [p.id, p]));
const row = (f: (v: ReturnType<typeof verb>, p: (typeof PERSONS)[number]) => string, inf: string) => PERSONS.slice(0, 6).map(p => f(verb(inf), p)).join(' ');
const everyCard = patterns.flatMap(p => p.sentences.map((s, i) => ({ p, s, i, card: buildCard(p, i) })));
const card = (id: string, i = 0, formOnly = false) => buildCard(byId.get(id)!, i, { formOnly });
const step = (id: string, i: number, kind: string) => card(id, i).steps.find(s => s.kind === kind)!;

describe('verb table', () => {
  it('conjugates Konjunktiv II', () => {
    expect(row(konjunktiv2, 'haben')).toBe('hätte hättest hätte hätten hättet hätten');
    expect(row(konjunktiv2, 'sein')).toBe('wäre wärst wäre wären wärt wären');
    expect(row(konjunktiv2, 'können')).toBe('könnte könntest könnte könnten könntet könnten');
    expect(row(konjunktiv2, 'sollen')).toBe('sollte solltest sollte sollten solltet sollten');
    expect(row(konjunktiv2, 'finden')).toBe('fände fändest fände fänden fändet fänden');
    expect(row(konjunktiv2, 'werden')).toBe('würde würdest würde würden würdet würden');
    expect(konjunktivForms(verb('sein'), 'du')).toEqual(['wärst', 'wärest']);
    expect(konjunktivForms(verb('kommen'), 'du')).toEqual(['kämest', 'kämst']);
  });
  it('conjugates Präsens and Präteritum', () => {
    expect(row(praesens, 'arbeiten')).toBe('arbeite arbeitest arbeitet arbeiten arbeitet arbeiten');
    expect(row(praesens, 'lassen')).toBe('lasse lässt lässt lassen lasst lassen');
    expect(row(praesens, 'geben')).toBe('gebe gibst gibt geben gebt geben');
    expect(row(praesens, 'öffnen')).toBe('öffne öffnest öffnet öffnen öffnet öffnen');
    expect(row(praesens, 'trennen')).toBe('trenne trennst trennt trennen trennt trennen');
    expect(row(praesens, 'füttern')).toBe('füttere fütterst füttert füttern füttert füttern');
    expect(row(praeteritum, 'kommen')).toBe('kam kamst kam kamen kamt kamen');
    expect(row(praeteritum, 'finden')).toBe('fand fandest fand fanden fandet fanden');
    expect(row(praeteritum, 'werden')).toBe('wurde wurdest wurde wurden wurdet wurden');
  });
  it('has well-formed entries, each used at least once', () => {
    const used = new Set(patterns.flatMap(p => p.sentences.flatMap(s => [s.verb, s.modal])));
    for (const v of VERBS.values()) {
      expect(v.part, v.inf).toMatch(/(t|en)$/);
      expect(v.pret, v.inf).toMatch(/^[a-zäöüß]+$/);
      expect(v.en, v.inf).toBeTruthy();
      if (v.prefix) expect(v.part.startsWith(`${v.prefix}ge`), v.inf).toBe(true);
      expect(used.has(v.inf) || v.inf === 'werden', `${v.inf} unused`).toBe(true);
    }
  });
});

describe('muster.txt', () => {
  it('has unique ids and at least 3 sentences per pattern', () => {
    expect(byId.size).toBe(patterns.length);
    expect(patterns.length).toBeGreaterThanOrEqual(50);
    for (const p of patterns) expect(p.sentences.length, p.id).toBeGreaterThanOrEqual(3);
  });
  it('builds clean cards in all modes', () => {
    const forms = patterns.filter(FILTER.formen).flatMap(p => p.sentences.map((_, i) => buildCard(p, i, { formOnly: true })));
    expect([...everyCard.map(c => c.card), ...forms].flatMap(cardProblems)).toEqual([]);
    for (const c of forms) expect(c.steps).toHaveLength(1);
  });
  it('asks 2–3 named steps, the last one typeable, with 3+ options except in either-or questions', () => {
    for (const { p, card: c } of everyCard) {
      expect(c.steps.length, p.id).toBeGreaterThanOrEqual(2);
      expect(c.steps.at(-1)!.accept, p.id).toBeTypeOf('function');
      for (const s of c.steps) {
        expect(STEP_NAME[s.kind], s.kind).toBeTruthy();
        if (s.kind !== 'sit' && s.kind !== 'wahl') expect(s.options.length, `${p.id} ${s.kind} ${s.options}`).toBeGreaterThanOrEqual(3);
      }
    }
  });
  it('puts every pattern into exactly one topic mode', () => {
    const topics = [FILTER.hoeflich, FILTER.bedingung, FILTER.damals, FILTER.zeiten, FILTER.umform];
    for (const p of patterns) expect(topics.filter(f => f(p)).length, p.id).toBe(1);
  });
});

describe('Konjunktiv II', () => {
  it('never offers käme against würde kommen, and accepts both when typed', () => {
    const both = everyCard.filter(({ p, s }) => isKonjunktiv(p) && verb(s.verb!).own === 'beide' && bauOf(p.art as never, verb(s.verb!), s.modal) === 'eigen');
    expect(both.length).toBeGreaterThan(10);
    for (const { p, s, card: c } of both) {
      const bau = c.steps.find(x => x.kind === 'bau')!;
      expect(bau.options.join(), p.id).not.toMatch(/würde/);
      const form = c.steps.at(-1)!;
      expect(form.options.join(), p.id).not.toMatch(/würde/i);
      expect(form.accept!(`würde ${s.verb}`) || form.accept!(`würdest ${s.verb}`) || form.accept!(`würden ${s.verb}`), p.id).toBe(true);
    }
  });
  it('chooses hätte or wäre by the auxiliary of the participle', () => {
    for (const { p, s, card: c } of everyCard.filter(({ p: x }) => x.art === 'damals' || x.art === 'vorher')) {
      const aux = !s.modal && verb(s.verb!).aux === 'sein' ? /^wär/ : /^hätt/;
      expect(c.steps.find(x => x.kind === 'bau')!.answer, p.id).toMatch(aux);
      expect(s.signal, `${p.id}: needs a word that places it in the past`).toBeTruthy();
    }
  });
  it('accepts brauchte, which is a correct Konjunktiv II, and never offers it', () => {
    const form = step('irreal-faende', 2, 'konj');
    expect(form.answer).toBe('bräuchten');
    expect(form.accept!('brauchten')).toBe(true);
    expect(form.options).not.toContain('brauchten');
  });
  it('accepts either order, but no missing umlaut', () => {
    const form = step('damals-haette', 0, 'konj');
    expect(form.answer).toBe('gefragt hättest');
    for (const ok of ['gefragt hättest', 'hättest gefragt', 'haettest gefragt']) expect(form.accept!(ok), ok).toBe(true);
    for (const bad of ['gefragt hattest', 'gefragt wärst', 'hättest', '']) expect(form.accept!(bad), bad).toBe(false);
    expect(step('bitte-wuerde', 0, 'konj').accept!('Würden … öffnen')).toBe(true);
  });
  it('shows one gap until the building is known', () => {
    expect(card('irreal-wuerde').prompts).toEqual([
      'Wenn ich reich wäre, ___ ich mir sofort ein Haus am See.',
      'Wenn ich reich wäre, ___ ich mir sofort ein Haus am See.',
      'Wenn ich reich wäre, ___ ich mir sofort ein Haus am See _____.',
    ]);
  });
  it('builds hätte + two infinitives', () => {
    expect(plain(card('damals-modal').solved)).toBe('Warum hast du gestern nichts gesagt? Du hättest mich doch anrufen können!');
  });
});

describe('Passiv', () => {
  it('forms every tense', () => {
    const v = verb('reparieren');
    const all = (['präs', 'prät', 'perf', 'zust', 'zustprät'] as const).map(t => passivGroup(v, t, 'sie')).map(g => `${g.fin} ${g.rest}`);
    expect(all).toEqual(['werden repariert', 'wurden repariert', 'sind repariert worden', 'sind repariert', 'waren repariert']);
    expect(passivGroup(v, 'prät', 'er', 'müssen')).toEqual({ fin: 'musste', rest: 'repariert werden' });
  });
  it('never lets Präteritum and Perfekt compete in a sentence that allows both', () => {
    for (const { p, card: c } of everyCard.filter(({ p: x }) => x.art === 'zeit')) {
      const z = c.steps.find(s => s.kind === 'zeit')!;
      expect(z.options.includes('Vorgang, Präteritum') && z.options.includes('Vorgang, Perfekt'), p.id).toBe(false);
      expect(z.answer === 'Vorgang, Perfekt', p.id).toBe(c.prompts[0]!.includes('worden'));
    }
  });
  it('gives every Zustand and every tense a signal word', () => {
    for (const { p, s } of everyCard.filter(({ p: x, s: y }) => x.art === 'zeit' && y.tense !== 'perf')) expect(s.signal, `${p.id}: ${s.text}`).toBeTruthy();
  });
  it('turns the accusative into the subject and keeps the dative', () => {
    expect(card('umform-perfekt').solved).toBe('Jemand hat meinen Koffer gestohlen. Passiv: **Mein Koffer** **ist** **gestohlen worden**.');
    expect(card('umform-dativ').solved).toBe('Der Nachbar hilft mir. Passiv: **Mir** **wird** **geholfen**.');
    expect(step('umform-dativ', 0, 'hilf').options).toContain('werde');
    expect(step('umform-perfekt', 0, 'verb').options).toContain('gestohlen geworden');
    expect(card('man-aktiv', 1).solved).toBe('Der alte Bahnhof wurde abgerissen. Mit „man“: Man **riss** **den alten Bahnhof** **ab**.');
  });
  it('puts the finite verb last in a subordinate clause', () => {
    expect(card('passiv-nebensatz', 2).solved).toBe('Er ist sauer, weil sein Fahrrad **gestohlen worden** **ist**.');
    expect(card('passiv-nebensatz', 2).prompts[0]).toBe('Er ist sauer, weil sein Fahrrad _____ **worden** ___.');
  });
  it('declines after von and durch', () => {
    expect(card('agens-von', 2).solved).toBe('Der Dieb wurde **von einem Polizisten** festgenommen.');
    expect(card('agens-durch', 3).solved).toBe('Der Umsatz wurde **durch gute Werbung** gesteigert.');
  });
});

describe('either-or questions', () => {
  it('shows one gap for Aktiv oder Passiv, whichever is right', () => {
    for (const { p, card: c } of everyCard.filter(({ p: x }) => x.art === 'wahl' || x.art === 'kein')) expect(c.prompts[0]!.match(/_{3,}/g), p.id).toHaveLength(1);
  });
});

describe('parser', () => {
  const parse = (sentence: string, art = 'irreal') => () => parseVerbformen(`# x | X | B1 | ${art}\n${sentence}`);
  it('rejects malformed input', () => {
    expect(parse('Ich [haben ich] Zeit.')).toThrow(/English/);
    expect(parse('Ich habe Zeit. = x')).toThrow(/\[Verb\]/);
    expect(parse('Ich [gibtsnicht ich] Zeit. = x')).toThrow(/Tabelle/);
    expect(parse('Ich [haben] Zeit. = x')).toThrow(/Person/);
    expect(parse('Ich [haben ich] Zeit {}. = x')).toThrow(/ohne zweiten/);
    expect(parse('Ich [kaufen ich] das Haus. = x')).toThrow(/fehlt/);
    expect(parse('Er [bauen futur er] {}. = x', 'zeit')).toThrow(/Zeit/);
    expect(parse('Man baut. → <m die Haus> [bauen präs er] {}. = x', 'umform')).toThrow(/Genus/);
    expect(() => parseVerbformen('# x | X | C9 | irreal')).toThrow(/Kopfzeile/);
    expect(() => parseVerbformen('Ich. = x')).toThrow(/ersten/);
  });
});
