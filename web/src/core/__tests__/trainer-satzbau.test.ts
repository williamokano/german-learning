import { describe, it, expect } from 'vitest';
import { readTrainerFile } from '@core/content/trainer-files';
import { buildText, cardProblems, type TrainerCard } from '@core/engine/trainer';
import {
  MODES, SatzPattern, STEP_NAME, acceptedOrders, buildCard, clash, fieldsOf, orderProblem, parseMuster, permutations, sentenceText,
} from '@core/engine/trainers/satzbau';

const patterns = parseMuster(readTrainerFile('satzbau/muster.txt'));
const byId = new Map(patterns.map(p => [p.id, p]));
const all = patterns.flatMap(p => p.sentences.map((s, i) => ({ p, s, i, name: `${p.id} ${i}` })));
const RIGHT = ['pp', 'pi', 'pz', 'pv'];

/** Accepted orders as text: "morgen fahre ich …". */
const accepted = (id: string, i: number) => acceptedOrders(byId.get(id)!, byId.get(id)!.sentences[i]!).map(o => o.map(t => t.text).join(' ')).sort();
/** The feedback for an order given as text. */
function feedback(id: string, i: number, order: string): string | null {
  const p = byId.get(id)!;
  const s = p.sentences[i]!;
  const seq = permutations(s.tiles).find(o => o.map(t => t.text).join(' ') === order);
  if (!seq) throw new Error(`not an order of the tiles: ${order}`);
  return orderProblem(p, s, seq);
}

describe('muster.txt', () => {
  it('is valid, with unique ids and at least 3 different sentences per pattern', () => {
    for (const p of patterns) {
      expect(() => SatzPattern.parse(p), p.id).not.toThrow();
      expect(new Set(p.sentences.map(s => sentenceText(s))).size, p.id).toBe(p.sentences.length);
    }
    expect(byId.size).toBe(patterns.length);
    expect(patterns.length).toBeGreaterThanOrEqual(45);
  });

  it('keeps sentences out of doubtful territory', () => {
    for (const { p, s, name } of all) {
      const roles = s.tiles.map(t => t.role);
      // "Gearbeitet habe ich gestern" is fine too, so the Vorfeld must be given.
      if (p.type === 'v2' && roles.some(r => RIGHT.includes(r))) expect(s.given, name).not.toBe('');
      // "das Buch dem Mann" is possible, "ein Buch dem Mann" is not.
      if (roles.includes('d')) expect(roles, name).not.toContain('a');
      // Negating a place or reason depends on what is meant.
      if (roles.includes('n')) expect(roles.filter(r => r === 'l' || r === 'c' || r === 'ai'), name).toEqual([]);
      // Verb in position 2 must not also be the end.
      if (p.type === 'v2') expect(roles.at(-1), name).not.toBe('v');
      // With a neutral order the first element is fixed.
      if (p.neutral) expect(s.given, name).not.toBe('');
    }
  });

  it('rejects malformed input', () => {
    const head = '# x | x | v2 | A2 | v2 | pos | x\n';
    expect(() => parseMuster('(Ich) v bin | x da. = x')).toThrow(/Kopfzeile/);
    expect(() => parseMuster('# x | y\n')).toThrow(/7 Felder/);
    expect(() => parseMuster(`${head}(Ich) q bin | t da. = x`)).toThrow(/Rolle/);
    expect(() => parseMuster(`${head}(Ich) t heute | t da. = x`)).toThrow(/konjugiertes Verb/);
    expect(() => parseMuster(`${head}Ich bin da. = x`)).toThrow(/Anfang/);
    expect(() => parseMuster(`${head.replace('| v2 | pos', '| neben | pos')}Gut, () sp ich | v bin. = x`)).toThrow(/Konjunktion/);
  });
});

describe('accepted orders', () => {
  it('lists every acceptable order', () => {
    expect(accepted('v2-frei', 0)).toEqual([
      'ich fahre mit dem Bus morgen nach Köln',
      'ich fahre morgen mit dem Bus nach Köln',
      'mit dem Bus fahre ich morgen nach Köln',
      'morgen fahre ich mit dem Bus nach Köln',
      'nach Köln fahre ich mit dem Bus morgen',
      'nach Köln fahre ich morgen mit dem Bus',
    ]);
    expect(accepted('v2-null', 1)).toEqual(['der letzte Bus fährt schon um elf', 'schon um elf fährt der letzte Bus']);
    expect(accepted('kl-perfekt', 3)).toEqual(['habe den Bus heute Morgen verpasst', 'habe heute Morgen den Bus verpasst']);
    expect(accepted('v1-frage', 1)).toEqual(['hat deine Tochter eine Prüfung morgen', 'hat deine Tochter morgen eine Prüfung', 'hat morgen deine Tochter eine Prüfung']);
    expect(accepted('nb-passiv', 3)).toEqual(['das Handy ihm gestohlen worden ist', 'ihm das Handy gestohlen worden ist']);
    expect(accepted('ni-ende', 2)).toEqual(['brauche das Auto morgen nicht', 'brauche morgen das Auto nicht']);
    expect(accepted('mf-te-ka-lo', 3)).toEqual(['bleiben heute wegen des Regens zu Hause', 'bleiben wegen des Regens heute zu Hause']);
  });

  it('accepts exactly one order where the rule is strict', () => {
    for (const [id, i, only] of [
      ['mf-zwei-pronomen', 0, 'gebe es dir morgen'],
      ['mf-dat-akk', 0, 'schenke meiner Schwester ein Buch'],
      ['mf-te-mo-lo', 0, 'fahre morgen mit dem Rad zur Arbeit'],
      ['mf-reflexiv-subjekt', 0, 'treffen wir uns vor dem Kino'],
      ['nb-ersatz', 1, 'er es hat reparieren lassen'],
      ['ni-richtung', 0, 'gehe heute nicht ins Kino'],
    ] as const) expect(accepted(id, i), id).toEqual([only]);
  });

  // Checked independently of the rule checker, on the plain word order.
  it('never accepts a misplaced verb, for any sentence', () => {
    for (const { p, s, name } of all) {
      const orders = acceptedOrders(p, s);
      expect(orders.length, name).toBeGreaterThan(0);
      expect(orders.length, name).toBeLessThanOrEqual(12);
      for (const o of orders) {
        const at = o.findIndex(t => t.role === 'v');
        const parts = o.map((t, i) => (RIGHT.includes(t.role) ? i : -1)).filter(i => i >= 0);
        if (p.type === 'v2') expect(at, name).toBe(s.given ? 0 : 1);
        if (p.type === 'v1') expect(at, name).toBe(0);
        if (p.type === 'neben') expect(at, name).toBe(o.length - 1);
        const last = p.type === 'neben' ? o.length - 2 : o.length - 1;
        expect(parts, name).toEqual(parts.map((_, k) => last - parts.length + 1 + k));
      }
    }
  });

  it('gives a reason that names a tile for every other order', () => {
    for (const { p, s, name } of all) {
      const good = new Set(acceptedOrders(p, s).map(o => o.map(t => t.text).join('|')));
      for (const o of permutations(s.tiles)) {
        const why = orderProblem(p, s, o);
        if (good.has(o.map(t => t.text).join('|'))) { expect(why, name).toBeNull(); continue; }
        expect(why, name).toMatch(/\*\*.+\*\*.*\.$/);
        expect(why!.includes('undefined'), name).toBe(false);
      }
    }
  });
});

describe('feedback names the broken rule', () => {
  it.each([
    ['v2-zeit', 0, 'wir besuchen meine Eltern in Hamburg', /Das Verb steht nicht auf Position 2.*2 Satzteile/],
    ['v2-frei', 0, 'fahre ich morgen mit dem Bus nach Köln', /nicht auf Position 2.*fehlt/],
    ['v2-wfrage', 0, 'du kommst wann heute nach Hause', /Fragewort/],
    ['v1-frage', 0, 'du kommst heute Abend ins Kino', /nicht auf Position 1.*Ja\/Nein/],
    ['v1-imperativ', 0, 'mich ruf morgen an', /Imperativ/],
    ['kl-perfekt', 1, 'sind gefahren letztes Jahr nach Wien', /Das Partizip \*\*gefahren\*\* gehört ans Ende/],
    ['kl-modal', 0, 'muss arbeiten am Samstag im Büro', /Der Infinitiv \*\*arbeiten\*\* gehört ans Ende/],
    ['kl-trennbar', 0, 'stehe ich auf um sechs Uhr', /Die Vorsilbe \*\*auf\*\* gehört ans Ende/],
    ['kl-passiv', 0, 'muss bis Freitag werden repariert', /falschen Reihenfolge/],
    ['nb-weil', 0, 'ich bin heute krank', /steht nicht am Ende.*Nebensatz/],
    ['nb-modal', 0, 'ich am Samstag muss arbeiten', /ganz am Ende, hinter \*\*arbeiten\*\*/],
    ['nb-ersatz', 0, 'ich absagen müssen habe', /\*\*vor\*\* den beiden Infinitiven/],
    ['mf-dat-akk', 0, 'schenke ein Buch meiner Schwester', /Dativ vor dem Akkusativ/],
    ['mf-zwei-pronomen', 0, 'gebe dir es morgen', /Akkusativ vor dem Dativ/],
    ['mf-reflexiv', 0, 'interessiere seit Jahren mich für Musik', /Reflexivpronomen/],
    ['mf-te-mo-lo', 0, 'fahre mit dem Rad morgen zur Arbeit', /Zeit – Grund – Art und Weise – Ort/],
    ['mf-objekt-richtung', 0, 'stelle auf den Tisch die Blumen', /Richtung/],
    ['ni-ende', 0, 'kenne nicht den Mann', /nicht\*\* steht hier zu früh/],
    ['ni-adjektiv', 0, 'ist teuer nicht', /nicht\*\* steht vor \*\*teuer\*\*/],
  ] as const)('%s %i: %s', (id, i, order, reason) => {
    expect(feedback(id, i, order)).toMatch(reason);
  });

  it('is lenient about time and place unless the neutral order is asked for', () => {
    const [t, m] = [{ role: 't', text: 'heute' }, { role: 'm', text: 'mit dem Bus' }] as const;
    expect(clash(m, t)).toBeNull();
    expect(clash(m, t, true)).toMatch(/Neutral/);
  });
});

describe('cards', () => {
  const cards: TrainerCard[] = all.flatMap(({ p, i }) => Array.from({ length: 5 }, () => buildCard(p, i)));

  it('are clean for every sentence', () => {
    expect(cards.flatMap(cardProblems)).toEqual([]);
  });

  it('have known steps and end with building the sentence', () => {
    for (const c of cards) {
      expect(c.steps.length, c.patternId).toBeGreaterThanOrEqual(2);
      expect(c.steps.every(s => s.kind in STEP_NAME), c.patternId).toBe(true);
      expect(c.steps.at(-1)!.build, c.patternId).toBeDefined();
    }
  });

  it('never show the answer of the step being asked', () => {
    for (const c of cards) for (const s of c.steps) {
      if (['form', 'verben'].includes(s.kind)) expect(`${s.question} ${s.hint}`, c.patternId).not.toContain(s.answer);
    }
  });

  it('only recommend other orders that are accepted, and check by tile', () => {
    const c = buildCard(byId.get('kl-perfekt')!, 3);
    const build = c.steps.at(-1)!;
    expect(build.why).toContain('Auch richtig: „Ich habe den Bus heute Morgen verpasst.“');
    const order = ['habe', 'den Bus', 'heute Morgen', 'verpasst'].map(t => build.build!.tiles.indexOf(t));
    expect(build.build!.check(order)).toBeNull();
    expect(buildText(build.build!, order)).toBe('Ich habe den Bus heute Morgen verpasst');
  });

  it('capitalize the start and compute zu-infinitives', () => {
    expect(buildCard(byId.get('v2-frei')!, 0).solved).toBe('**Ich fahre morgen mit dem Bus nach Köln**.');
    expect(buildCard(byId.get('nb-zu')!, 0).steps[0]!.answer).toBe('anzurufen');
    expect(buildCard(byId.get('nb-trennbar')!, 0).steps[0]!.answer).toBe('abfahre');
  });

  it('put the clause into the field model', () => {
    const p = byId.get('kl-perfekt')!;
    expect(fieldsOf(p, p.sentences[1]!)).toEqual({ vorfeld: 'Wir', verb: 'sind', mittel: 'letztes Jahr nach Wien', ende: 'gefahren' });
  });
});

it('every mode has enough patterns', () => {
  for (const m of MODES) expect(patterns.filter(m.filter ?? (() => true)).length, m.id).toBeGreaterThanOrEqual(6);
});

describe('cardProblems on build steps', () => {
  const p = byId.get('kl-perfekt')!;
  const card = buildCard(p, 1);
  const last = card.steps.at(-1)!;
  const broken = (build: Partial<NonNullable<typeof last.build>>) => cardProblems({ ...card, steps: [{ ...last, build: { ...last.build!, ...build } }], prompts: ['x'] }).join();
  it('finds unusable tiles and solutions', () => {
    expect(broken({})).toBe('');
    expect(broken({ solution: [0, 0, 1, 2] })).toMatch(/every tile once/);
    expect(broken({ solution: [0, 1, 2, 3] })).toMatch(/rejected|differs/);
    expect(broken({ check: () => null })).toMatch(/already in order/);
    expect(broken({ tiles: ['a', 'a', 'b', 'c'] })).toMatch(/duplicate tiles/);
  });
});
