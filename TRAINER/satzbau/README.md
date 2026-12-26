# Satzbau-Trainer

Word order for `/trainer/satzbau/`: where the verb goes, what comes first in the middle of
the sentence, where *nicht* stands. After one or two small questions the learner builds the
sentence from tiles.

`muster.txt` holds the patterns (what the Karteikasten schedules) with four sentences each.
Accepted orders, wrong options, explanations and the feedback after a wrong order are all
derived from the **roles** of the tiles (`web/src/core/engine/trainers/satzbau.ts`).

## Format

```
# weil | nb-weil | neben | A2 | neben | pos | Verb am Ende
! optional "Merke" line
Sie lernt Deutsch, (weil) s ihr Freund | l in Köln | v wohnt. = She's learning German because …
```

**Header** (7 fields): title · id (storage key, never change it) · group (`v2`, `klammer`,
`neben`, `mittel`, `nicht`) · level · clause type · questions before building · rule.

| Clause type | |
|---|---|
| `v2` | main clause and W-question: verb in position 2 |
| `v2n` | the same, but only the neutral order counts (Te-Ka-Mo-Lo, new objects after the time) |
| `v1` | yes/no question, imperative |
| `neben` | verb at the end |
| `ersatz` | *dass er es **hat** reparieren lassen* |
| `inf` | zu + infinitive |

Questions: `pos` (place of the verb), `klammer` (second verb part), `verben` (order of the
verbs at the end), `form` (anzurufen), `folge:d-ai` (which of these two roles comes first),
`angabe` (time/reason/manner/place), `nicht`.

**Sentence**: `context (given start) role text | role text … . = English`

- The brackets hold the first element of the clause, which is already in place: a Vorfeld
  (`(Am Samstag)`) or a conjunction (`(weil)`). `()` = the learner chooses the start.
- The tiles are listed in the model order, 3–7 of them, written as in mid-sentence.

| Role | | Role | |
|---|---|---|---|
| `v` | finite verb | `t` | time |
| `pp` `pi` `pv` | participle, infinitive, separable prefix | `c` | reason |
| `pz` | infinitive that gets *zu*: `pz an+rufen` → anzurufen | `m` | manner |
| `sp` `s` | subject: pronoun, noun | `l` | place (wo?) |
| `ap` `dp` `r` | pronoun: accusative, dative, reflexive | `g` | direction (wohin?), always last |
| `d` `a` `ai` | noun: dative, known accusative, new accusative (ein …) | `o` `x` | prepositional object; other complement (adjective) |
| `w` | question word | `n` | nicht |

`v ab+fahre` in a Nebensatz marks a separable verb: abfahre, not "fahre ab".

## Keeping it fair

German allows many orders, and every acceptable one has to be accepted. `clash()` therefore
forbids only what is wrong or clearly marked; time/place/manner/new object may swap unless the type is
`v2n`. When a sentence would allow something doubtful, limit it: give the start, glue words
into one tile, or use a pronoun as subject. A main clause with a verb part at the end needs a
given start, because "Gearbeitet habe ich gestern" is good German too. Use `ai` (not `a`)
together with `d`, because "das Buch dem Mann" is possible.
