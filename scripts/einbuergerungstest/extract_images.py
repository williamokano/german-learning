"""Extract question images from the official BAMF catalogue PDF.

usage: python3 -I extract_images.py <katalog.pdf> <bamf-catalogue.json> <outdir>

For each question that has images, take the content images on its page in
order (skipping the decorative object repeated on every page), composite the
soft mask as alpha, and write <num>-<i>.webp.
"""
import json, os, shutil, subprocess, sys, tempfile
from PIL import Image

pdf, catalogue, out = sys.argv[1:4]
os.makedirs(out, exist_ok=True)
REPEATED = '1933'  # PDF object drawn on every page (not question content)
MAX_SIDE = 480

listing = subprocess.run(['pdfimages', '-list', pdf], capture_output=True, text=True, check=True).stdout
rows = [l.split() for l in listing.splitlines()[2:]]
# rows: page num type width height color comp bpc enc interp object ID ...
by_page: dict[int, list[tuple[int, int | None]]] = {}
for i, r in enumerate(rows):
    if r[2] != 'image' or r[10] == REPEATED:
        continue
    nxt = rows[i + 1] if i + 1 < len(rows) else None
    smask = int(nxt[1]) if nxt and nxt[2] == 'smask' and nxt[0] == r[0] else None
    by_page.setdefault(int(r[0]), []).append((int(r[1]), smask))

qs = json.load(open(catalogue))['questions']
tmp = tempfile.mkdtemp()
subprocess.run(['pdfimages', '-png', '-p', pdf, f'{tmp}/x'], check=True)
# image questions may sit one page before their images (question text at page bottom)
for q in qs:
    imgs = q.get('images')
    if not imgs:
        continue
    page = next((p for p in (q['page'], q['page'] + 1) if len(by_page.get(p, [])) == len(imgs)), None)
    if page is None:
        sys.exit(f"no page with {len(imgs)} images for {q['num']} (page {q['page']})")
    for k, (num, smask) in enumerate(by_page[page], start=1):
        img = Image.open(f'{tmp}/x-{page:03d}-{num:03d}.png').convert('RGB')
        if smask is not None:
            img.putalpha(Image.open(f'{tmp}/x-{page:03d}-{smask:03d}.png').convert('L'))
        img.thumbnail((MAX_SIDE, MAX_SIDE))  # keeps aspect ratio; page images are 300 dpi
        dest = f"{out}/{q['num']}-{k}.webp"
        img.save(dest, 'WEBP', quality=85, method=6)
        print(dest, img.size, f'page {page}')

shutil.rmtree(tmp)
