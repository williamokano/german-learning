# worauf & darauf

Content for `/trainer/da-wo/`: da-/wo-compounds (worauf, darüber, damit) against preposition +
person (auf wen, über ihn), plus the prepositions that form no compound, places, everyday
phrases and `damit`.

`muster.txt` names only the verb, its preposition and what the gap refers to. The compound,
the pronoun, the wrong options and the explanations are computed in
`web/src/core/engine/trainers/da-wo.ts`.

## Format

```
# warten | auf | akk | A2 | to wait for | für an über
! optional hint, shown after the last step
F [] wartest du? – {m:Der Bus} hat schon wieder Verspätung. = What are you waiting for? – …
A {M:Unser Kollege} steht noch im Stau. Wir warten mit dem Essen []. = …
S Ich warte nur [], <dass> du endlich fertig bist. = …
```

**Header** (6 fields): word · preposition · case (`akk`/`dat`/`gen`/`-`) · level · English ·
three wrong prepositions. Leave out near misses that could also be right (sich freuen *über*
next to *auf*), because every sentence of the headword uses them.

**Lines**: the first letter says what the sentence trains. All lines with the same letter below
one header form one pattern (at least 3 sentences), which the Karteikasten schedules.

| | Trains | Steps |
|---|---|---|
| `F` | question, direct or indirect | Person/Sache · preposition · worauf / auf wen |
| `A` | answer | Person/Sache · preposition · darauf / auf ihn |
| `S` | darauf + clause or infinitive | preposition · form · dass/ob if marked `<dass>` |
| `O` | ohne, außer, gegenüber: pronoun even for things | preposition · form |
| `E` | seitdem, deswegen, trotzdem, stattdessen | preposition · form |
| `L` | place: darin, darunter … | preposition · form |
| `R` | fixed phrase: nichts dagegen haben | preposition · form |
| `W` | `[dort]` or `[dorthin]` | Wo/Wohin · form |
| `D` | damit `[right continuation \| wrong one]` | meaning · verb position |

- `[]` is the gap; the capital letter at the start of a sentence is added automatically.
- `{m:Der Bus}` is what the gap refers to: `m f n p` = thing, `M F P` = person, `i` = a whole
  statement. It is required for `F`, `A` and `O`.
- In `F` and `A` lines the preposition must not appear anywhere else in the sentence, or it gives
  the second step away.
- Avoid animals and groups (Team, Familie, Firma): both forms are possible there.
- `<ob>` needs a sentence in which "dass" is impossible ("ob … oder …"), and the other way round.

The id used to store progress comes from the line letter, the word and the preposition
(brackets ignored, except for `damit`). Renaming resets the learner's progress for that pattern.
