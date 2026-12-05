"""Validate English help entries against the German catalogue.

usage: python3 -I check_en.py <fragen.json> <en.json> [--ids-from <chunk.json>]

en.json maps question id -> {question, options[4], explanation, glossary[], flag?}.
Checks: every expected id present, options in the official order count (4),
image-option questions use "Picture 1".."Picture 4", glossary terms appear
verbatim in the German question/options, sane lengths. Exit 1 on any problem.
"""
import json, sys

fragen_path, en_path = sys.argv[1], sys.argv[2]
de = {q['id']: q for q in json.load(open(fragen_path))}
en = json.load(open(en_path))
expected = list(de)
if '--ids-from' in sys.argv:
    expected = [r['id'] for r in json.load(open(sys.argv[sys.argv.index('--ids-from') + 1]))]

problems = []
missing = [i for i in expected if i not in en]
extra = [i for i in en if i not in expected]
if missing:
    problems.append(f'missing ids: {missing}')
if extra:
    problems.append(f'unexpected ids: {extra}')

for qid in expected:
    e = en.get(qid)
    if e is None:
        continue
    q = de[qid]
    p = lambda msg: problems.append(f'{qid}: {msg}')
    if set(e) - {'question', 'options', 'explanation', 'glossary', 'flag'}:
        p(f'unknown keys {sorted(set(e) - {"question", "options", "explanation", "glossary", "flag"})}')
    if not isinstance(e.get('question'), str) or not e['question'].strip():
        p('empty question')
    opts = e.get('options')
    if not isinstance(opts, list) or len(opts) != 4 or not all(isinstance(o, str) and o.strip() for o in opts):
        p('options must be 4 non-empty strings')
    elif q.get('imageMode') == 'options' and opts != [f'Picture {n}' for n in range(1, 5)]:
        p('image-option question: options must be "Picture 1".."Picture 4"')
    ex = e.get('explanation', '')
    if not isinstance(ex, str) or not (20 <= len(ex) <= 700):
        p(f'explanation length {len(ex) if isinstance(ex, str) else "?"} (want 20–700 chars)')
    gl = e.get('glossary')
    if not isinstance(gl, list) or not (1 <= len(gl) <= 6):
        p('glossary must have 1–6 entries')
    else:
        haystack = ' '.join([q['question'], *q['options']])
        for g in gl:
            if not isinstance(g, dict) or set(g) - {'de', 'en', 'note'} or not g.get('de') or not g.get('en'):
                p(f'bad glossary entry {g!r}')
            elif g['de'] not in haystack:
                p(f'glossary "de" not verbatim in German text: {g["de"]!r}')
    if 'flag' in e and not (isinstance(e['flag'], str) and e['flag'].strip()):
        p('flag must be a non-empty string when present')

flags = {i: en[i]['flag'] for i in expected if i in en and en[i].get('flag')}
for i, f in flags.items():
    print(f'FLAG {i}: {f}')
print(f'{len(expected) - len(missing)}/{len(expected)} entries, {len(problems)} problems, {len(flags)} flags')
for pr in problems:
    print('  ', pr)
sys.exit(1 if problems else 0)
