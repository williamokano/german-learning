# Einbürgerungstest — Fragenkatalog

The question catalogue for the German naturalisation test ("Einbürgerungstest")
and the "Leben in Deutschland" test, used by the `/einbuergerungstest/` page.

- **300 general questions** (`id` `"1"`–`"300"`, `part: "general"`)
- **160 state questions**, 10 per Bundesland (`id` `"BW-1"`–`"TH-10"`,
  `part: "state"`, `state: "BW"` …)

The real test has 33 questions: 30 general + 3 from the candidate's Bundesland.
17 correct answers pass the Einbürgerungstest.

## Files

| File | What |
|---|---|
| `fragen.json` | Generated. Question text, the 4 options in official order, `answer` = index of the correct option. |
| `../web/public/einbuergerungstest/<id>-<n>.webp` | Images extracted from the official PDF. |

Image questions carry `images` and `imageMode`:

- `imageMode: "options"` — the 4 options are pictures (`"Bild 1"`…`"Bild 4"`);
  `images[i]` belongs to `options[i]`.
- `imageMode: "stem"` — one picture belongs to the question; options are text.

## Sources

- **Question text, option order and numbering:** the official BAMF
  *Gesamtfragenkatalog zum Test „Leben in Deutschland“ und zum „Einbürgerungstest“*,
  Stand 07.05.2025 —
  <https://www.bamf.de/SharedDocs/Anlagen/DE/Integration/Einbuergerung/gesamtfragenkatalog-lebenindeutschland.pdf>.
  The PDF does not print the correct answers.
- **Answer key:** [leben-in-deutschland/leben-in-deutschland-app](https://github.com/leben-in-deutschland/leben-in-deutschland-app)
  (MIT) — `src/web/data/question.json` for the solutions and
  `src/catalogue/data/bamf-catalogue.json` for a structured copy of the PDF.
  That project **renumbers** questions, so answers are joined by question text +
  option set, never by number.

Every answer was checked by hand on import (2026-12-05): text answers by
reading, the 43 image questions visually. Six questions needed a hand override
(see `OVERRIDES` in `scripts/einbuergerungstest/join.py`).

## Re-sync when BAMF publishes a new catalogue

Run from the repo root, with downloads in their own empty directory:

```sh
D=$(mktemp -d)
curl -sSL -o "$D/katalog.pdf" 'https://www.bamf.de/SharedDocs/Anlagen/DE/Integration/Einbuergerung/gesamtfragenkatalog-lebenindeutschland.pdf?__blob=publicationFile'
pdftotext -layout "$D/katalog.pdf" "$D/katalog.txt"
for f in src/catalogue/data/bamf-catalogue.json src/web/data/question.json; do
  curl -sSL -o "$D/$(basename $f)" "https://raw.githubusercontent.com/leben-in-deutschland/leben-in-deutschland-app/main/$f"
done
python3 -I scripts/einbuergerungstest/join.py "$D/bamf-catalogue.json" "$D/question.json" "$D/katalog.txt" EINBUERGERUNGSTEST/fragen.json
python3 -I scripts/einbuergerungstest/extract_images.py "$D/katalog.pdf" "$D/bamf-catalogue.json" web/public/einbuergerungstest
```

`join.py` prints every fuzzy match and every problem — review them, then
re-check the answers (`git diff EINBUERGERUNGSTEST/fragen.json`) before
committing. Needs `pdftotext`/`pdfimages` (poppler) and Pillow.

## Learning data

- `themen.json` — one topic per general question (8 topics; state questions form the
  topic "Mein Bundesland" in code). Check: `python3 -I scripts/einbuergerungstest/check_themen.py EINBUERGERUNGSTEST/fragen.json EINBUERGERUNGSTEST/themen.json`
- `begriffe.json` — "Begriffe unterscheiden" drills: 18 sets of look-alike terms
  (Bundestag/Bundesrat, Legislative/Exekutive/Judikative …), each linked to the catalogue
  questions where the swap matters. Check: `python3 -I scripts/einbuergerungstest/check_begriffe.py EINBUERGERUNGSTEST/fragen.json EINBUERGERUNGSTEST/begriffe.json`

Time-sensitive drill items to revisit when office holders change: `spitzenaemter`
("Friedrich Merz ist seit 2025 …") and `eu-organe` (Ursula von der Leyen leads the Commission).
