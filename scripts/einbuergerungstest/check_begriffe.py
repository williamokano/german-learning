"""Validate the "Begriffe unterscheiden" confusable-term sets.

usage: python3 -I check_begriffe.py <fragen.json> <begriffe.json>

begriffe.json = {"sets": [{id, title, titleEn, terms[{de,en,defDe,defEn}],
items[{de,en,answer}], questionIds[]}]}.
Checks: unique kebab-case set ids, 2–5 terms with unique `de`, 5–8 items,
answer is one of the set's terms and every term is used as an answer,
item text ends with "…" or "?", item text does not contain its own answer
(case-insensitive), defDe <= 90 / defEn <= 110 chars, questionIds exist in
the catalogue. Exit 1 on any problem.
"""
import json, re, sys

fragen_path, begriffe_path = sys.argv[1], sys.argv[2]
catalogue_ids = {q['id'] for q in json.load(open(fragen_path, encoding='utf-8'))}
data = json.load(open(begriffe_path, encoding='utf-8'))

problems = []
KEBAB = re.compile(r'^[a-z0-9]+(-[a-z0-9]+)*$')


def nonempty(v):
    return isinstance(v, str) and v.strip() != ''


sets = data.get('sets') if isinstance(data, dict) else None
if not isinstance(sets, list) or not sets:
    print('FAIL: top-level "sets" must be a non-empty list')
    sys.exit(1)

seen_ids = set()
n_terms = n_items = 0
for i, s in enumerate(sets):
    sid = s.get('id', f'#{i}')
    p = lambda msg: problems.append(f'{sid}: {msg}')
    if set(s) - {'id', 'title', 'titleEn', 'terms', 'items', 'questionIds'}:
        p(f'unknown keys {sorted(set(s) - {"id", "title", "titleEn", "terms", "items", "questionIds"})}')
    if not isinstance(sid, str) or not KEBAB.match(sid):
        p('id must be kebab-case')
    if sid in seen_ids:
        p('duplicate set id')
    seen_ids.add(sid)
    for k in ('title', 'titleEn'):
        if not nonempty(s.get(k)):
            p(f'missing {k}')

    terms = s.get('terms')
    if not isinstance(terms, list) or not (2 <= len(terms) <= 5):
        p('terms must be a list of 2–5 entries')
        terms = terms if isinstance(terms, list) else []
    term_des = []
    for t in terms:
        if not isinstance(t, dict) or set(t) != {'de', 'en', 'defDe', 'defEn'} \
                or not all(nonempty(t.get(k)) for k in ('de', 'en', 'defDe', 'defEn')):
            p(f'bad term {t!r} (need non-empty de, en, defDe, defEn)')
            continue
        term_des.append(t['de'])
        if len(t['defDe']) > 90:
            p(f'defDe of {t["de"]!r} is {len(t["defDe"])} chars (max 90)')
        if len(t['defEn']) > 110:
            p(f'defEn of {t["de"]!r} is {len(t["defEn"])} chars (max 110)')
    if len(set(term_des)) != len(term_des):
        p('term "de" values must be unique')
    n_terms += len(term_des)

    items = s.get('items')
    if not isinstance(items, list) or not (5 <= len(items) <= 8):
        p('items must be a list of 5–8 entries')
        items = items if isinstance(items, list) else []
    used = set()
    item_texts = set()
    for j, it in enumerate(items):
        if not isinstance(it, dict) or set(it) != {'de', 'en', 'answer'} \
                or not all(nonempty(it.get(k)) for k in ('de', 'en', 'answer')):
            p(f'item {j}: need non-empty de, en, answer')
            continue
        ans = it['answer']
        if ans not in term_des:
            p(f'item {j}: answer {ans!r} is not one of the terms')
        used.add(ans)
        if ans.lower() in it['de'].lower():
            p(f'item {j}: German text contains its own answer {ans!r}')
        if ans.lower() in it['en'].lower():
            p(f'item {j}: English text contains its own answer {ans!r}')
        if not it['de'].rstrip().endswith(('…', '?', '…“.', '…".')):
            p(f'item {j}: German text should end with "…" or "?"')
        if it['de'] in item_texts:
            p(f'item {j}: duplicate item text')
        item_texts.add(it['de'])
    unused = [t for t in term_des if t not in used]
    if unused:
        p(f'terms never used as an answer: {unused}')
    n_items += len(items)

    qids = s.get('questionIds')
    if not isinstance(qids, list) or not qids or not all(isinstance(q, str) for q in qids):
        p('questionIds must be a non-empty list of strings')
    else:
        bad = [q for q in qids if q not in catalogue_ids]
        if bad:
            p(f'questionIds not in catalogue: {bad}')
        if len(set(qids)) != len(qids):
            p('duplicate questionIds')

if not (14 <= len(sets) <= 18):
    problems.append(f'{len(sets)} sets (want 14–18)')

for msg in problems:
    print('FAIL', msg)
print(f'{len(sets)} sets, {n_terms} terms, {n_items} items, {len(problems)} problem(s)')
for s in sets:
    print(f'  {s.get("id")}: {len(s.get("terms", []))} terms, {len(s.get("items", []))} items')
sys.exit(1 if problems else 0)
