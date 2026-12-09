import { describe, it, expect } from 'vitest';
import { exerciseHelpText } from '@core/content/help-text';
import type { ExerciseUnion } from '@core/content/types';

const ex = (e: Record<string, unknown>) => e as unknown as ExerciseUnion;

describe('exerciseHelpText (#483)', () => {
  it('describes a HOEREN multiple-choice set as listening + choosing, not gap filling', () => {
    const set = [
      ex({ type: 'single-choice', audio: 'a.mp3', items: [] }),
      ex({ type: 'single-choice', audio: 'b.mp3', items: [] }),
    ];
    const h = exerciseHelpText(set, false);
    expect(h.task).toBe('Hör dir zuerst den Text an. Wähle die richtige Antwort.');
    expect(h.task).not.toMatch(/Lücken/);
    expect(h.check).toMatch(/„Prüfen“/);
    expect(h.audio).toMatch(/beliebig oft/);
  });

  it('counts per-item clips as audio', () => {
    const set = [ex({ type: 'true-false', items: [{ audio: 'x.mp3' }] })];
    expect(exerciseHelpText(set, false).audio).not.toBeNull();
  });

  it('lists up to three actions, joined German-style', () => {
    const set = [ex({ type: 'gap-text' }), ex({ type: 'table-fill' }), ex({ type: 'matching' })];
    expect(exerciseHelpText(set, false).task).toBe('Fülle die Lücken aus und ordne zu.');
  });

  it('falls back to a generic sentence for mixed lesson sets, without audio hint', () => {
    const set = ['gap-text', 'matching', 'order', 'single-choice'].map(type => ex({ type, items: [] }));
    const h = exerciseHelpText(set, false);
    expect(h.task).toBe('Bearbeite die Aufgaben der Reihe nach.');
    expect(h.audio).toBeNull();
  });

  it('describes exam conditions for the exam simulator', () => {
    const set = [ex({ type: 'single-choice', audio: 'a.mp3', items: [] }), ex({ type: 'gap-text' })];
    const h = exerciseHelpText(set, true);
    expect(h.check).toMatch(/„Auswerten“/);
    expect(h.audio).toMatch(/höchstens zweimal/);
    expect(h.task).not.toMatch(/^Hör dir/); // not every exercise has audio
  });
});
