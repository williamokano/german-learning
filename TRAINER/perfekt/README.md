# Perfekt-Trainer

Verbs and sentences for `/trainer/perfekt/`: haben or sein, how the Partizip II is built, the
participle itself, and common forms of the Präteritum.

| File | What |
|---|---|
| `verben.txt` | 143 verbs in the Perfekt, 3 sentences each |
| `praeteritum.txt` | 45 verbs in the Präteritum, 3–4 sentences each |

A verb is what the Karteikasten schedules; every review shows another of its sentences.
Lines starting with `//` are comments.

## verben.txt

```
# einkaufen | kaufte ein | eingekauft | akk | A2 | to shop
> optional: own explanation for haben/sein
! optional: „Merke“ line after the last step
~ optional: own wrong participles (at least three)
Der Kühlschrank ist leer, weil niemand [*] [hat]. = The fridge is empty because nobody has been shopping.
```

**Header** (6 fields): infinitive · Präteritum (ich-form) · Partizip II · reason · level · English.

- The second word of the Präteritum marks a separable prefix (`kaufte ein`).
- Two meanings of one verb get a remark in brackets: `fahren (Ziel)`, `fahren (Auto)`. It is part of
  the storage key but isn't shown while practising.
- The **reason** decides the auxiliary and its explanation:

| sein | haben |
|---|---|
| `ort` new place | `akk` can take an accusative object |
| `wandel` new state | `sich` reflexive (infinitive starts with `sich`) |
| `fest` exceptions: sein, bleiben | `sonst` neither object nor change |
| `geschehen` passieren, geschehen, gelingen | `lage` stehen, sitzen, liegen (explains the southern *sein*) |

**Sentence**: the auxiliary in its form `[hat]` (checked against the reason) and `[*]` for the participle.
Exactly one auxiliary may be possible: avoid schwimmen without a goal, or a participle that could be
read as a state (*das Fenster ist geöffnet*).

The type of participle, the wrong options (geschlaft, geeinkauft, gestudiert) and the explanations are
computed in `web/src/core/engine/trainers/perfekt.ts`. Use `~` only where the rules produce a form that
exists and fits, or fewer than three.

## praeteritum.txt

```
# gehen | ging | A2 | to go (on foot)
Nach der Schule [wir] wir immer zusammen nach Hause. = After school we always went home together.
```

**Header** (4 fields): infinitive · Präteritum (ich-form) · level · English.
**Sentence**: the gap holds the person: `[ich]` (also er/sie/es), `[du]`, `[wir]` (also sie/Sie), `[ihr]`.
The form is computed. Verbs that are not in `verben.txt` need a `~` line with three wrong ich-forms
(forms in -te are conjugated, participles stay as they are). Never offer another person's form or the
Konjunktiv: „sie gab / gaben“ and „könnte“ can both be right.

Renaming a verb resets the learner's progress for it. `pnpm -C web test` checks both files.
