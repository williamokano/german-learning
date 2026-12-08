import { describe, it, expect } from 'vitest';
import { stripRepoPointers, stripRepoPointersDeep } from '../content/repo-pointers';

describe('stripRepoPointers (#478)', () => {
  it('drops pointers to solutions.md, in every phrasing used', () => {
    expect(stripRepoPointers('Übe die Verben. Answers in solutions.md.')).toBe('Übe die Verben.');
    expect(stripRepoPointers('Übe die Verben. Die Lösungen findest du in solutions.md.')).toBe('Übe die Verben.');
    expect(stripRepoPointers('Übe die Verben. Answers in `solutions.md`.')).toBe('Übe die Verben.');
    expect(stripRepoPointers('Teil 1. Schauen Sie erst nach dem Abschluss aller Teile in solutions.md. Viel Erfolg!'))
      .toBe('Teil 1. Viel Erfolg!');
    expect(stripRepoPointers('Use four verbs. Model in solutions.md — write yours first.')).toBe('Use four verbs.');
  });

  it('drops the THEMEN author note but keeps what the set covers', () => {
    expect(stripRepoPointers('Standalone drill set, not tied to any lesson. Two full nouns → Dativ first.'))
      .toBe('Two full nouns → Dativ first.');
  });

  it('keeps line breaks, so passages in instructions survive', () => {
    expect(stripRepoPointers('> Hallo! Ich heiße Yuki.\n> Und du?\n\nErgänze. Kontrolliere dann deine Antworten in solutions.md. Bewerte dich selbst!'))
      .toBe('> Hallo! Ich heiße Yuki.\n> Und du?\n\nErgänze. Bewerte dich selbst!');
  });

  it('leaves plain text alone', () => {
    expect(stripRepoPointers('Dativ oder Akkusativ? Ergänze die Sätze.')).toBe('Dativ oder Akkusativ? Ergänze die Sätze.');
  });
});

describe('stripRepoPointersDeep', () => {
  it('cleans prose fields at any depth and leaves other fields alone', () => {
    const set = {
      intro: 'Answers in solutions.md.',
      exercises: [{ prompt: 'Schreib 5 Sätze. Model in solutions.md — write yours first.', answer: 'solutions.md' }],
    };
    expect(stripRepoPointersDeep(set)).toEqual({
      intro: undefined,
      exercises: [{ prompt: 'Schreib 5 Sätze.', answer: 'solutions.md' }],
    });
  });
});
