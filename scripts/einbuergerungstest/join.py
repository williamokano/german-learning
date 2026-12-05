"""Join the official catalogue (text, numbering) with the community answer key.

usage: python3 -I join.py <bamf-catalogue.json> <question.json> <katalog.txt> <out.json>

Matching is by normalised question text + option *set*, never by number (the
community file renumbers). The correct option is mapped back to its index in
the official option order. Also checks every official question text appears in
our own pdftotext extraction of the PDF.
"""
import difflib, json, re, sys, unicodedata

cat_path, key_path, txt_path, out_path = sys.argv[1:5]

def norm(s: str) -> str:
    s = unicodedata.normalize('NFC', s).replace(' ', ' ')
    s = s.replace('…', '...').replace('„', '"').replace('“', '"').replace('”', '"').replace('’', "'")
    return re.sub(r'\s+', ' ', s).strip().lower().rstrip('.')

cat = json.load(open(cat_path))['questions']
key = json.load(open(key_path))
pdf_txt = norm(open(txt_path).read())

by_q: dict[str, list[dict]] = {}
for k in key:
    by_q.setdefault(norm(k['question']), []).append(k)

# Hand-verified answers where the key cannot be mapped automatically.
# Each value must be an option text from the official catalogue.
OVERRIDES = {
    '14': 'meine Meinung im Internet äußern kann.',        # 2025 revision replaced "in Leserbriefen"
    '199': 'das Ministerium für Staatssicherheit.',        # key has a Cyrillic homoglyph ("fuеr")
    '220': 'an die Opfer des Nationalsozialismus (Tag der Befreiung des Vernichtungslagers Auschwitz)',
    '249': 'die Eltern',                                   # key has typos ("der Eltern")
    'MV-9': 'Ministerpräsidentin/Ministerpräsident',       # key options are from a different state
    'MV-10': 'Außenministerin/Außenminister',
}

out, problems, fuzzy_log = [], [], []
def toks(s):
    return set(re.findall(r'\w+', norm(s)))

def ratio(a, b):
    # token-set Jaccard: insensitive to gendered-pair order ("Sie/Er" vs "Er/Sie")
    ta, tb = toks(a), toks(b)
    return len(ta & tb) / max(1, len(ta | tb))

def fuzzy(q):
    # state questions only match the same state's keys; general only general
    prefix = q['num'].split('-')[0] + '-' if q['part'] == 'state' else None
    pool = [k for k in key if (k['num'].startswith(prefix) if prefix else '-' not in k['num'])]
    k = max(pool, key=lambda k: ratio(k['question'], q['question']))
    qr = ratio(k['question'], q['question'])
    if qr < 0.8:
        return None, None, f'best question ratio {qr:.2f}'
    mapping, used = {}, set()
    for i, o in enumerate(q['answers']):
        l = max('abcd', key=lambda l: ratio(k[l], o))
        if l in used or ratio(k[l], o) < 0.6:
            return None, None, f'option mapping failed at {i}'
        used.add(l); mapping[l] = i
    idx = mapping[k['solution']]
    return k, idx, f"{q['num']} (q~{qr:.2f}) {q['question'][:70]!r} -> {q['answers'][idx]!r}"

for q in cat:
    opts = q['answers']
    cands = by_q.get(norm(q['question']), [])
    # same question text can recur (e.g. per-state templates); disambiguate by option set
    cands = [k for k in cands if sorted(norm(k[l]) for l in 'abcd') == sorted(norm(o) for o in opts)]
    if q['num'] in OVERRIDES:
        idx = opts.index(OVERRIDES[q['num']])
    elif len(cands) == 1:
        k = cands[0]
        idx = [norm(o) for o in opts].index(norm(k[k['solution']]))
    else:
        k, idx, report = fuzzy(q)
        if k is None:
            problems.append(f"{q['num']}: {report}")
            continue
        fuzzy_log.append(report)
    # sanity: the question text must exist in our own PDF text extraction
    first_words = norm(q['question'])[:40]
    if first_words not in pdf_txt:
        problems.append(f"{q['num']}: question text not found verbatim in PDF text ({first_words!r})")
    item = {
        'id': q['num'],
        'part': q['part'],
        **({'state': q['stateCode']} if q['part'] == 'state' else {}),
        'question': q['question'],
        'options': opts,
        'answer': idx,
    }
    if q.get('images'):
        n = len(q['images'])
        item['images'] = [f"{q['num']}-{i}.webp" for i in range(1, n + 1)]
        item['imageMode'] = 'options' if n == 4 else 'stem'
    if q.get('credit'):
        item['imageCredit'] = q['credit']
    out.append(item)

print(f'{len(out)} joined ({len(fuzzy_log)} fuzzy), {len(problems)} problems')
for f in fuzzy_log:
    print('  ~', f)
for p in problems:
    print('  ', p)
with open(out_path, 'w') as f:
    json.dump(out, f, ensure_ascii=False, indent=2)
    f.write('\n')
