# Trainer „Konjunktiv II & Passiv“

Patterns and sentences for `/trainer/verbformen/`. `muster.txt` holds about 50 patterns with
3–5 sentences each; a pattern is what the Karteikasten schedules, and every review shows
another of its sentences.

All verb forms, wrong options and explanations are computed from the verb table in
`web/src/core/engine/trainers/verbformen-verben.ts`. Never write a conjugated answer by hand:
name the verb and the person, and add the verb to the table if it is missing.

## Format

```
# irreal-wuerde | irreale Bedingung: würde + Infinitiv | B1 | irreal
! optional „Merke“ line, shown after the last step
Wenn ich reich wäre, [kaufen ich] ich mir ~sofort~ ein Haus am See {}. = If I were rich, …
```

**Header**: id (storage key, never change it) · title (list of mistakes) · level · kind.

**Sentence**

- `[verb …]` is where the finite verb goes, `{}` where the rest of the verb group goes.
  Without `{}` the whole group stands at the end of the clause: `…, weil es [reparieren präs er].`
- Person: `ich du er wir ihr sie Sie`. `er` covers every singular noun, `sie` the plural.
- `~word~` marks the signal that decides the first step. It is quoted in the explanation.

| Kind | Gap | Asks |
|---|---|---|
| `bitte` `wunsch` `rat` `irreal` `real` | `[verb person]` | situation → building → form |
| `gleichzeitig` `vorher` | `[verb person]` | the same for „als ob“ |
| `damals` | `[verb person]`, `[verb+modal person]` | the same for the past |
| `zeit` | `[verb tense person]` | which passive → werden/sein → participle |
| `modal` | `[verb modal tense person]` | the same with a modal verb |
| `wahl` / `kein` | `[verb tense person]` | Aktiv oder Passiv? (answer Passiv / Aktiv) |
| `umform` | `Aktivsatz → <phrase> [verb tense person] {}` | case → werden/sein → rest |
| `man` | `Passivsatz → Man [verb tense er] <phrase> {}` | case → active form |
| `agens` | `<von f meine Oma>`, `<durch m ein Zufall>` | von/durch → case |

Tenses: `präs prät perf` (Vorgang), `zust zustprät` (Zustand: ist / war). Person `-` = passive without
a subject („Mir wird geholfen“).

Phrases: `<m der Wagen>` with gender and nominative article (checked against each other), adjective
as a stem, `Noun/form` if the noun changes (`Kinder/Kindern`); `<dat x ich>` = stays in the dative.

## Writing sentences

- The building (own form, würde, hätte/wäre + Partizip) is computed from situation and verb. For
  verbs marked `?` in the table (käme/würde kommen) both are right: they are never offered
  against each other, and both are accepted when typed.
- Past sentences need a signal (`~gestern~`); otherwise the present would fit as well.
- Präteritum and Perfekt are never offered together, because both fit most sentences. In Perfekt
  sentences „worden“ stays visible; in `umform` the active sentence sets the tense.
- Zustand sentences need `~seit …~` with a verb whose action takes a moment (schließen, sperren).
