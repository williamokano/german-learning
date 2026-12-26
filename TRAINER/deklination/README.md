# Deklinations-Trainer

Patterns and sentences for `/trainer/deklination/`: which case a phrase has in the sentence,
and how its article, adjective, noun or pronoun changes. Phrases after prepositions belong to
`/praepositionen/`.

`muster.txt` holds the patterns. A pattern is what the Karteikasten schedules ("helfen + Dativ");
every review shows another of its sentences (at least 3).

## Format

```
# helfen | A2 | dativ | to help
> dat optional rule that replaces the computed explanation for this case
! optional "Merke" line, shown after the last step
Ich helfe [dat m mein alt Nachbar/Nachbarn] beim Umzug. = I'm helping my old neighbour move house.
```

**Header**: name · level · kind · text. The id that stores progress is made from the name (brackets
ignored); renaming resets it.

- Verb kinds `akk`, `dativ`, `beide` (Dativ + Akkusativ): the name is the verb, the text its English.
- Other kinds (`satz`, `det`, `adj`, `gen`, `ndekl`, `pers`, `refl`, `indef`): the text is the German
  summary shown in the list of mistakes. It is never shown before the answer.

**Gap**: `[case:reason gender article adjective-stem Noun/form]`

- case `nom`, `akk`, `dat`, `gen`; the optional reason is the verb or preposition that asks for it
  (`dat:helfen`, `nom:sein`, `akk:es_gibt`) and is used in the explanation. Verb patterns use their own verb.
- gender `m`, `f`, `n`, `p` (plural); article in the **nominative** (checked against the gender)
- adjectives as **stems**, more than one is fine; `teuer/teur` when the stem changes
- noun in the nominative, `/form` when it changes (`Kunde/Kunden`, `Kinder/Kindern`, `Haus/Hauses`)
- `~Bekannt` = adjective used as a noun
- `*ein Stift` = einer/keiner/meiner without the noun; the noun only gives the gender
- `x ich` = personal pronoun (`sie_pl` = they), `r ich` = reflexive pronoun for that subject

Forms, wrong options and explanations are computed in `web/src/core/engine/trainers/deklination.ts`;
never write an ending by hand. The other phrases in the sentence must make the case unambiguous.
