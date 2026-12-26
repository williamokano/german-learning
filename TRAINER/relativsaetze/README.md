# Relativsätze-Trainer

Patterns and sentences for `/trainer/relativsaetze/`: which word the relative clause refers
to, which case the pronoun has inside its clause, and which relative word follows from that.
Also was, wo and worüber, and joining two sentences into one.

`saetze.txt` holds the content. Pronouns, wrong options, explanations and the "join two
sentences" exercise are computed in `web/src/core/engine/trainers/relativsaetze.ts`, so
never write a pronoun by hand.

## Format

```
# dat-m | dat | B1
! optional hint, shown after the last step
{Der Kollege}, [m Kollege | helfen | ich gestern geholfen habe], hat mir Blumen geschenkt. = The colleague …
```

**Header**: id · kind · level. The id is the storage key of the learner's progress: never change it.

**Main clause**: `{…}` marks the word the clause refers to, `<…>` another noun it could wrongly
be linked to (adds the step "Welches Wort beschreibt der Relativsatz?"). Mark a `<…>` only if
the meaning rules it out, and give the two nouns different genders.

**`[relative clause]`**: fields separated by `|`, without the pronoun.

| Kind | Fields | Example |
|---|---|---|
| `nom` | genus noun · *empty* · clause | `[m Hund \| \| laut bellt]` |
| `akk`, `dat` | genus noun · infinitive · clause | `[f Frau \| helfen \| ich geholfen habe]` |
| `praep-akk`, `praep-dat` | genus noun · preposition · clause | `[m Bus \| auf !warten auf \| wir warten]` |
| `gen` | genus noun · preposition or empty · clause | `[m Freund \| mit \| Auto wir gefahren sind]` |
| `was` | `was` · clause | `[was \| ich weiß]` |
| `nomen` | genus noun · clause (contrast to was: das Buch, das) | `[n Buch \| ich lese]` |
| `wo`, `wohin` | genus noun · clause · also correct when typed | `[f Stadt \| ich wohne \| in der]` |
| `ort` | genus noun · `nom` or `akk` infinitive · clause | `[f Stadt \| akk besuchen \| wir besucht haben]` |
| `wor` | preposition `!`combination `/` wrong wo-word · clause · also correct | `[an !denken an / womit \| ich denke]` |

- genus `m`, `f`, `n`, `p` (plural); the noun in the nominative without article (`jemand` works too)
- two-case prepositions need a reason: `?wo`, `?wohin`, `?wann` or a fixed combination `!warten auf`
- the last word of the clause is the conjugated verb; split a separable one: `ab_hole`
- `akk`/`dat`: the subject is the first word; end a longer one with `/`: `mein Opa / gestern gebacken hat`
- for `was` and `wor`, leave out `{…}` when the clause refers to the whole sentence
- `- ` at the start keeps a sentence out of "Zwei Sätze verbinden" (when "er/sie/es" would sound odd)

**Exactly one answer may be right.** Traps:

- With feminine, neuter and plural words Nominativ and Akkusativ look the same: the rest of
  the clause must decide ("die Frau, die das Kind sucht" is ambiguous).
- After etwas, nichts, vieles, einiges and das Beste, "das" is possible too. It is never
  offered there as a wrong option and is accepted when typed.
- welcher/welche/welches is always accepted when typed and never offered.

`pnpm -C web test` checks the file.
