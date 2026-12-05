#!/usr/bin/env python3
"""Validate EINBUERGERUNGSTEST/themen.json against fragen.json.

Usage: python3 -I scripts/einbuergerungstest/check_themen.py FRAGEN_JSON THEMEN_JSON

Checks that byId maps exactly the 300 general question ids to a known topic
(never "land", which is reserved for state questions mapped in code), that
the topics list matches the fixed taxonomy, and prints per-topic counts.
Exits 1 on any problem.
"""
import json
import sys
from collections import Counter

EXPECTED_TOPICS = [
    {"id": "grundrechte", "de": "Grundgesetz & Grundrechte", "en": "Constitution & basic rights"},
    {"id": "staat", "de": "Staat & Verfassungsorgane", "en": "State & federal institutions"},
    {"id": "wahlen", "de": "Wahlen & Mitbestimmung", "en": "Elections & participation"},
    {"id": "recht", "de": "Recht & Verwaltung", "en": "Law, courts & administration"},
    {"id": "geschichte", "de": "Geschichte bis 1945", "en": "History up to 1945"},
    {"id": "teilung", "de": "Teilung & Einheit", "en": "Division & reunification"},
    {"id": "europa", "de": "Europa & die Welt", "en": "Europe & the world"},
    {"id": "gesellschaft", "de": "Gesellschaft & Alltag", "en": "Society & everyday life"},
    {"id": "land", "de": "Mein Bundesland", "en": "My federal state"},
]


def main(argv):
    if len(argv) != 3:
        print(__doc__.strip(), file=sys.stderr)
        return 2
    with open(argv[1], encoding="utf-8") as f:
        fragen = json.load(f)
    with open(argv[2], encoding="utf-8") as f:
        themen = json.load(f)

    errors = []
    if set(themen) != {"topics", "byId"}:
        errors.append(f"top-level keys must be topics/byId, got {sorted(themen)}")
    if themen.get("topics") != EXPECTED_TOPICS:
        errors.append("topics list does not match the fixed taxonomy")

    general = {q["id"] for q in fragen if q.get("part") == "general"}
    if general != {str(i) for i in range(1, 301)}:
        errors.append(f"fragen.json: expected general ids 1..300, got {len(general)} ids")

    by_id = themen.get("byId", {})
    keys = list(by_id)
    missing = sorted(general - set(keys), key=int)
    extra = sorted(set(keys) - general, key=lambda k: (not k.isdigit(), k))
    if missing:
        errors.append(f"byId missing ids: {missing}")
    if extra:
        errors.append(f"byId has non-general ids: {extra}")
    if keys != sorted(keys, key=lambda k: int(k) if k.isdigit() else 10**9):
        errors.append("byId keys are not in numeric order")

    allowed = {t["id"] for t in EXPECTED_TOPICS} - {"land"}
    for qid, topic in by_id.items():
        if topic not in allowed:
            errors.append(f"byId[{qid}] = {topic!r} is not an allowed topic")

    counts = Counter(by_id.values())
    for t in EXPECTED_TOPICS:
        if t["id"] != "land":
            print(f"{t['id']:<13} {counts.get(t['id'], 0):>3}")
    print(f"{'total':<13} {sum(counts.values()):>3}")

    for e in errors:
        print(f"ERROR: {e}", file=sys.stderr)
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
