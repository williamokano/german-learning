# Präpositionen-Trainer

Patterns and sentences for `/praepositionen/`: which preposition goes with a word, which
case it takes, and how the words after it are declined.

`muster.txt` holds about 150 patterns with 3–4 sentences each. A pattern is what the
Karteikasten schedules ("warten auf + Akkusativ"); every review shows another of its
sentences.

## Format

```
# warten | auf | akk | A2 | verb | to wait for | für an über
! optional hint, shown after a wrong answer
Sie wartet vor dem Kino [m ihr neu Freund]. = She's waiting for her new boyfriend.
```

**Header** (7 fields): word · preposition · case (`akk`/`dat`/`gen`) · level · kind
(`verb`, `nomen`, `adjektiv`, `fest`, `wechsel`) · English · three wrong prepositions.

- The wrong prepositions must be wrong for **every** sentence of the pattern. Leave out
  near misses that are also used (helfen *mit*, erzählen *über*) and mention them in the `!` line.
- `fest` patterns always show the English sentence, because only the meaning decides there.
- `wechsel` patterns have `-` as preposition, `wo`/`wohin`/`wann` as the last field, and
  name the preposition in each gap: `[in m der Park]`.

**Gap**: `[gender article adjective-stem Noun/form]`

- gender `m`, `f`, `n`, `p` (plural), or `x` for a pronoun: `[x ich]`
- article or possessive in the **nominative** (checked against the gender); may be left
  out when there is an adjective
- adjective as a **stem**: `neu`, `hoh`, `teur`
- noun in the nominative; add `/form` when it changes: `Kollege/Kollegen`, `Kinder/Kindern`, `Regen/Regens`

The declined form, the wrong options and the explanation are computed
(`web/src/core/engine/deklination.ts`), so never write an ending by hand.

The id used to store progress comes from word + preposition (brackets ignored). Renaming
either resets the learner's progress for that pattern.

`pnpm -C web test` checks the file: genders, cases that fit the preposition, dative plural
and genitive nouns, unique ids and options.
