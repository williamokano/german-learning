# Konnektoren-Trainer

Patterns and sentences for `/trainer/konnektoren/`: how two clauses relate, which connector
joins them, and where the verb goes. Subordinating connectors are mixed with position-0
connectors (denn, aber …), adverbs (deshalb, trotzdem …) and infinitive clauses (um … zu).

`muster.txt` holds 39 patterns with 4 sentences each. The Karteikasten schedules the pattern
(one meaning of one connector: `wenn (Zeit)` and `wenn (Bedingung)` are two).

## Why the steps come in this order

weil, denn and deshalb differ in word order, so a card can use word order as a *clue* or ask
for it, but not both. There are two kinds of card:

**Verbinden** (daily round and most modes): *relation → connector → word order.*
The second clause is shown in brackets as a sentence of its own: „Ich bleibe im Bett ___ (Ich habe
Fieber.)“. Its form is the same whatever the connector, so nothing about word order leaks before
the last step. The connector therefore has to follow from the **meaning** alone:

- Connectors that mean the same in the same direction never compete: not weil/da/denn, not
  deshalb/deswegen/darum/sodass, not trotzdem/dennoch/aber, not wenn/falls, not bevor/dann.
  A test holds the list.
- weil/deshalb and obwohl/trotzdem *do* compete. They point in opposite directions: is the
  bracket the reason or the result?
- The comma is missing until the connector is known; und/oder would be recognised without it.
- After nachdem there is one more step, the tense. The bracket is in the present there.

**Nebensatz oder nicht?** (side practice): *spot the verb → connector.*
Here the finished clause is visible: „Ich bleibe im Bett, ___ ich Fieber habe.“ The options are one
connector from each of the four classes (weil, denn, deshalb, um), so **word order alone** decides.
This is the only place where weil and denn compete.

„Nur Wortstellung“ is the last step of Verbinden on its own.

## Format

```
# obwohl | gegengrund | A2 | although | trotzdem weil deshalb | grund folge unerwartet
> rule, shown with the connector step (must not mention word order: that is asked next)
! optional "Merke" line after the last step (plain text, no **bold**)
Wir gehen spazieren + es / regnet / ziemlich stark = We're going for a walk … it's raining quite hard.
```

**Header** (6 fields): connector (+ meaning in brackets) · relation · level · English · three wrong
connectors · three wrong relations. The relations are the keys of `RELATIONEN` in
`web/src/core/engine/trainers/konnektoren.ts`. All wrong options must be wrong for **every** sentence.

**Sentence**: `Satz 1 + subject / verb / rest [/ participle or infinitive] {bracket text} = English`

- Satz 1 without full stop; a `?` at its end makes the whole sentence a question.
- Separable verb: `kommt~an` → kommt … an / ankommt. Separable infinitive: `an~rufen` → anzurufen.
- `{…}` replaces the bracket text where it isn't simply the main clause: the question behind wann,
  the negated sentence for ohne/statt … zu, the present tense for nachdem. For ob the question is computed.
- um … zu: same subject in both clauses and a form of *wollen*, which is dropped in the solution.
- damit: different subjects, otherwise um … zu would be right too.
- da, damit, das need a two-part verb. They also exist as adverb or pronoun („damit verstehst du
  mich“), so verb-first can't be offered as a wrong order; „du mich besser kannst verstehen“ is used instead.
- English with `…` instead of the connector is optional help. English **with** the connector is always
  shown; use it where only the meaning decides (before/after, while, in order to).

Word-order variants, explanations and the Spickzettel are computed; never write them by hand.
The id used to store progress comes from the connector and its bracket. Renaming resets progress.

## Deliberate simplifications

Marked wrong although some speakers use them: weil with main-clause order („weil ich bin krank“),
trotzdem as a conjunction („trotzdem es regnet“), Perfekt after a main clause in the past
(„Sie war froh, nachdem sie bestanden hat“).
