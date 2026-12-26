# der/die/das trainer

Content of `/trainer/artikel/`: which article a noun takes, which rule says so, its plural, and
the article in the sentence. Parser and card logic: `web/src/core/engine/trainers/artikel.ts`.

| File | Patterns | Steps |
|---|---|---|
| `regeln.txt` | rules (`#`) and their exceptions (`#!`), another noun in every sentence | article → rule → form |
| `woerter.txt` | everyday nouns without a safe rule, one per pattern | article → plural → form |
| `bedeutung.txt` | same noun, different article (der/die See) | article → form |

Lines starting with `//` are comments.

## Sentences

```
Gibst du mir [akk die Zeitung]? = Will you give me the newspaper?
```

**Gap**: `[preposition case article Noun]`

- case `akk` or `dat`; article word in the **nominative** (`der`, `ein`, `dieses`, `unser`). It is
  checked against the pattern's article; the declined form, wrong options and explanation are computed.
- `in`, `an`, `zu`, `von`, `bei` go **into** the gap when they contract (`[in dat der Garten]` → im Garten).
  With such a preposition the gap may also start the sentence.
- `ein`, `mein` … fit both der and das. Where the pattern allows both, write `der:ein`.
- noun with another form in the sentence: `Kollege/Kollegen`; compounds name their last part: `Haustür<Tür`
- in `woerter.txt` and `bedeutung.txt` the noun comes from the header: `[akk der]`, `[an dat das/Herzen]`

Nothing after the gap may give the gender away (no relative clause or pronoun for the noun).

## regeln.txt

```
# ung | die | A1 | -ung | immer
> Nomen auf **-ung** sind immer feminin.
- exceptions, shown as a note and on the Spickzettel (optional)
? alle Nomen auf -ng | alle Nomen, die von Verben kommen

#! er-das | das | A1 | -er | der | meistens
> Viele wichtige Dinge auf **-er** sind neutral …
```

- Rule: id, article (`*` = differs), level, signal, reliability (`immer`, `fast immer`, `meistens`).
- `?` lists wrong rules. Each must be **false as a rule**, not just less obvious.
- `=` replaces the right answer when it isn't "signal → article"; compounds need neither `?` nor `=`.
- Exception: … signal, article and reliability of the rule it breaks. Its options are computed.

## woerter.txt

`== Thema` starts a group. Header: `# Balkon | der | A1 | Balkone~Balkons | balcony`; `-` = no plural
step, after `~` further valid plurals (never offered as wrong). `!` adds a hint to the explanation.

## bedeutung.txt

`# See | A2 | der = Wasser im Binnenland | die = das Meer`, at least two sentences per meaning.

## Rules for new words

- Left out: nouns whose article varies by region (der/das Joghurt, die/das Cola, die/das E-Mail, der/das Virus,
  der/das Laptop, der/das Blog, der/das Ketchup).
- Ids (`r-`, `a-`, `w-`, `b-` + key or noun) store progress, so don't rename them.
- `pnpm -C web test` checks the format, that nouns have the ending their rule names, and that every
  gender agrees with the lessons' `vocab.yml`.
