import { describe, it, expect } from 'vitest';
import { readTrainerFile } from '@core/content/trainer-files';
import { cardProblems } from '@core/engine/trainer';
import {
  TYP_LABEL, acceptForm, auxOf, buildCard, conjugate, hatVorsilbe, isStark, parsePraeteritum, parseVerben, praetTypOf, stammformen, typOf,
  wrongParticiples, wrongPraet, type PerfektPattern, type Typ, type VergPattern,
} from '@core/engine/trainers/perfekt';

const verben = parseVerben(readTrainerFile('perfekt/verben.txt'));
const praet = parsePraeteritum(readTrainerFile('perfekt/praeteritum.txt'), verben);
const all: VergPattern[] = [...verben, ...praet];
const verb = (id: string): PerfektPattern => verben.find(v => v.id === id)!;
const MODES = ['alle', 'hilfsverb', 'stark', 'vorsilben', 'partizip', 'praeteritum', 'endlos'];

describe('content', () => {
  it('has unique ids and at least 3 different sentences per pattern', () => {
    expect(new Set(all.map(p => p.id)).size).toBe(all.length);
    expect(verben.length).toBeGreaterThanOrEqual(120);
    for (const p of all) {
      expect(p.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(new Set(p.sentences.map(s => s.text)).size, p.id).toBeGreaterThanOrEqual(3);
    }
  });

  it('builds clean cards for every sentence in every mode', () => {
    const bad = all.flatMap(p => p.sentences.flatMap((_, i) => MODES.flatMap(m => cardProblems(buildCard(p, i, m)))));
    expect([...new Set(bad)]).toEqual([]);
  });

  it('offers three wrong forms, never the participle of another meaning that fits', () => {
    for (const p of verben) {
      const wrong = wrongParticiples(p);
      expect(wrong.length, p.id).toBeGreaterThanOrEqual(3);
      expect(wrong, p.id).not.toContain(p.part);
      expect(wrong.join(' '), p.id).not.toMatch(/undefined|\s\s/);
      // Same auxiliary + a real participle could be a real sentence. Only legen/liegen may: "auf den Tisch gelegen" is wrong.
      const real = verben.filter(v => auxOf(v) === auxOf(p) && wrong.includes(v.part)).map(v => v.id);
      if (!['legen', 'liegen'].includes(p.id)) expect(real, p.id).toEqual([]);
    }
    for (const p of praet) for (const s of p.sentences) {
      const wrong = wrongPraet(p, s.person);
      expect(new Set(wrong).size, p.id).toBe(3);
      expect(wrong, p.id).not.toContain(conjugate(p.praet.split(' ')[0]!, s.person));
    }
  });

  it('never gives the participle away before it is asked', () => {
    for (const p of verben) for (const [i] of p.sentences.entries()) {
      const c = buildCard(p, i);
      if (p.part === p.word) continue; // vergessen, bekommen …
      const shown = [c.label, ...c.prompts, ...c.steps.slice(0, 2).map(s => s.why)].join(' ');
      expect(shown, p.id).not.toMatch(new RegExp(`(^|[^\\p{L}])${p.part}([^\\p{L}]|$)`, 'u'));
    }
  });

  it('keeps haben for reflexive verbs and tells about the southern usage', () => {
    for (const p of verben.filter(v => v.word.startsWith('sich '))) expect(auxOf(p), p.id).toBe('haben');
    for (const id of ['stehen', 'sitzen', 'liegen']) {
      const step = buildCard(verb(id), 0).steps[0]!;
      expect(step.why).toContain('Süddeutschland');
      expect(step.hint).toBeTruthy();
    }
  });
});

describe('forms', () => {
  it('recognises the type of participle', () => {
    const want: Record<string, Typ> = {
      arbeiten: 'ge-t', oeffnen: 'ge-t', wandern: 'ge-t', gehen: 'ge-en', geben: 'ge-en', essen: 'ge-en', tun: 'ge-en', bringen: 'gemischt', wissen: 'gemischt',
      einkaufen: 'mitte', mitbringen: 'mitte', kennenlernen: 'mitte', gefallen: 'ohne', gewinnen: 'ohne', verlieren: 'ohne', gehoeren: 'ohne', studieren: 'ohne', vorbereiten: 'ohne', ausprobieren: 'ohne', uebernachten: 'ohne',
    };
    for (const [id, typ] of Object.entries(want)) expect(typOf(verb(id)), id).toBe(typ);
  });
  it('makes typical learner mistakes', () => {
    expect(wrongParticiples(verb('schlafen'))).toContain('geschlaft');
    expect(wrongParticiples(verb('einkaufen'))).toContain('geeinkauft');
    expect(wrongParticiples(verb('studieren'))).toContain('gestudiert');
    expect(wrongParticiples(verb('verkaufen'))).toEqual(expect.arrayContaining(['geverkauft', 'vergekauft', 'verkaufen']));
  });
  it('explains -ieren only where it is one', () => {
    expect(buildCard(verb('verlieren'), 0).steps[1]!.why).toContain('**ver-**');
    expect(buildCard(verb('studieren'), 0).steps[1]!.why).toContain('-ieren');
  });
  it('knows ß and ss', () => {
    for (const w of ['gegessen', 'gelassen', 'gewusst', 'geschlossen', 'gemessen', 'gesessen']) expect(verben.some(v => v.part === w), w).toBe(true);
    const ok = acceptForm('gegessen');
    expect([ok(' Gegessen '), ok('gegeßen')]).toEqual([true, false]);
    expect([acceptForm('geöffnet')('geoeffnet'), acceptForm('geöffnet')('geoffnet')]).toEqual([true, false]);
  });
  it('conjugates the Präteritum', () => {
    const row = (f: string) => (['ich', 'du', 'wir', 'ihr'] as const).map(p => conjugate(f, p)).join(' ');
    expect(row('war')).toBe('war warst waren wart');
    expect(row('hatte')).toBe('hatte hattest hatten hattet');
    expect(row('wurde')).toBe('wurde wurdest wurden wurdet');
    expect(['machen', 'wollen', 'gehen', 'können', 'haben', 'werden'].map(w => praetTypOf(praet.find(p => p.word === w)!))).toEqual(['schwach', 'schwach', 'stark', 'gemischt', 'gemischt', null]);
  });
  it('agrees with the verb table wherever a verb is in both files', () => {
    for (const p of praet) for (const v of verben.filter(x => x.word === p.word)) expect(v.praet).toBe(p.praet);
  });
  it('matches the subject pronoun next to the gap', () => {
    const after: Record<string, RegExp> = { ich: /\{[av]\} (wir|du) /, du: /\{[av]\} (ich|wir|ihr|er) /, wir: /\{[av]\} (ich|er|du) /, ihr: /\{[av]\} (ich|wir|du|er) / };
    for (const p of praet) for (const s of p.sentences) expect(s.text, p.id).not.toMatch(after[s.person]!);
    const person: Record<string, RegExp> = { ich: /^(habe|bin)$/, du: /^(hast|bist)$/, wir: /^(haben|sind)$/, ihr: /^(habt|seid)$/, er: /^(hat|ist)$/ };
    for (const p of verben) for (const s of p.sentences) {
      const m = s.text.match(/(?:^(Ich|Du|Wir|Er) \{a\})|(?:\{a\} (ich|du|wir|ihr|er) )/);
      const who = (m?.[1] ?? m?.[2])?.toLowerCase();
      // "ihr" after the gap may be a dative: Es ist ihr gelungen.
      if (who && p.id !== 'gelingen') expect(s.aux.toLowerCase(), s.text).toMatch(person[who]!);
    }
  });
});

describe('cards', () => {
  it('asks auxiliary, type and participle in turn', () => {
    const c = buildCard(verb('einkaufen'), 0);
    expect(c.steps.map(s => [s.kind, s.answer])).toEqual([['aux', 'haben'], ['typ', TYP_LABEL.mitte], ['part', 'eingekauft']]);
    expect(c.prompts).toEqual(['Wir ___ am Samstag auf dem Markt ______.', ...Array(2).fill('Wir **haben** am Samstag auf dem Markt ______.')]);
    expect(c.solved).toBe('Wir **haben** am Samstag auf dem Markt **eingekauft**.');
    expect(buildCard(verb('einkaufen'), 1).steps[0]!.options).toEqual(['Hast', 'Bist']);
    expect(stammformen(verb('sich-umziehen'))).toBe('sich umziehen – zog sich um – hat sich umgezogen');
  });
  it('asks a single step in the side modes', () => {
    expect(buildCard(verb('gehen'), 0, 'hilfsverb').steps.map(s => s.kind)).toEqual(['aux']);
    expect(buildCard(verb('gehen'), 0, 'partizip').steps.map(s => s.kind)).toEqual(['part']);
  });
  it('fills the modes', () => {
    expect(verben.filter(isStark).length).toBeGreaterThan(50);
    expect(isStark(verb('machen'))).toBe(false);
    expect(hatVorsilbe(verb('verkaufen')) && !hatVorsilbe(verb('kaufen'))).toBe(true);
  });
});

describe('parser errors', () => {
  const head = '# gehen | ging | gegangen | ort | A1 | to go\n';
  it('rejects malformed input', () => {
    expect(() => parseVerben('Ich [bin] [*]. = x')).toThrow(/Kopfzeile/);
    expect(() => parseVerben('# gehen | ging | gegangen | ort | A1')).toThrow(/6 Felder/);
    expect(() => parseVerben(head.replace('ort', 'xy'))).toThrow(/Grund/);
    expect(() => parseVerben(head.replace('A1', 'C7'))).toThrow(/Niveau/);
    expect(() => parseVerben('# sich freuen | freute | gefreut | akk | A2 | x')).toThrow(/sich/);
    expect(() => parseVerben('# einkaufen | kaufte ein | gekauft | akk | A2 | x')).toThrow(/Vorsilbe/);
    expect(() => parseVerben(`${head}Ich [habe] heim [*]. = x`)).toThrow(/passt nicht/);
    expect(() => parseVerben(`${head}Ich bin heim [*]. = x`)).toThrow(/Hilfsverb/);
    expect(() => parseVerben(`${head}Ich [bin] heim [*].`)).toThrow(/English/);
    expect(() => parsePraeteritum('# gehen | ging | A2 | to go\nEr [er] heim. = x', verben)).toThrow(/Lücke/);
    expect(() => parsePraeteritum('# raten | riet | B1 | to guess', verben)).toThrow(/Falsche Formen/);
  });
});
