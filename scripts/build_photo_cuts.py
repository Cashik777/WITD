"""Outlines of the garments, so the site can put its own backdrop behind them.

Product photos are flattened on the dark "ink" color, where black garments all
but disappear. The mockups of one blank share one outline whatever the color or
print, so instead of re-rendering every photo this writes one mask per blank and
view (public/assets/cuts/*.webp) plus src/data/photoCuts.json, which says which
photo takes which mask. A photo that is not in that file (a new
upload, say) is shown the old way and can never be cut wrongly.

  python scripts/build_photo_cuts.py http://localhost:4242 <cache folder>

Run it again after adding products. It checks every photo against its mask and
leaves out the ones that do not fit.
"""
import hashlib, json, os, re, sys, time, urllib.request
from concurrent.futures import ProcessPoolExecutor
from functools import lru_cache

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

API, CACHE = sys.argv[1].rstrip('/'), sys.argv[2]
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
INK = np.array([21, 20, 18])
W, H = 1000, 1250
# A side view ends in a straight cut through dark artwork; this closes the
# notches that artwork leaves in the outline.
CLOSE = {'ss4500-2': 61}
# The underside of a brim is black even on a white cap.
DARK_PARTS = {'ccst0-0', 'otto104-0', 'otto104-1', 'yp1501-1'}
# Square close-ups, not garments on a backdrop.
SKIP = {'bc3001-2'}


def blanks():
    src = open(f'{ROOT}/src/lib/garmentSpecs.ts', encoding='utf8').read()
    out = {}
    for name, key in (('SS4500_SLUGS', 'ss4500'), ('BC3001_SLUGS', 'bc3001')):
        out.update({s: key for s in re.findall(r"'([\w-]+)'", re.search(name + r' = \[(.*?)\]', src, re.S).group(1))})
    table = re.search(r'BLANK_BY_SLUG.*?= \{(.*?)\n\}', src, re.S).group(1)
    out.update(re.findall(r"'([\w-]+)': '(\w+)'", table))
    return out


# Mirrored in src/lib/photoCut.ts.
def code(base):
    h = 0x811C9DC5
    for ch in base:
        h = ((h ^ ord(ch)) * 0x01000193) & 0xFFFFFFFF
    return f'{h:08x}'


def photo(base, size):
    if not base.startswith('http'):
        return f'{ROOT}/public{base}-{size}.jpg'
    path = f'{CACHE}/{hashlib.md5(base.encode()).hexdigest()}-{size}.jpg'
    if not os.path.exists(path):
        # One at a time and slowly: the live shop uses the same photo host.
        req = urllib.request.Request(f'{base}-{size}.jpg', headers={'User-Agent': 'Mozilla/5.0'})
        data = urllib.request.urlopen(req, timeout=30).read()
        open(path, 'wb').write(data)
        time.sleep(0.12)
    return path


def difference(path, size=None):
    im = Image.open(path).convert('RGB')
    if size:
        im = im.resize(size, Image.LANCZOS)
    return np.asarray(im).astype(int) - INK


def outline(paths, threshold, close):
    votes = np.mean([np.abs(difference(p, (W, H))).max(2) > threshold for p in paths], 0) >= 0.5
    im = Image.fromarray((votes * 255).astype(np.uint8))
    if close:
        wide = Image.new('L', (W + 2 * close, H + 2 * close), 0)
        wide.paste(im, (close, close))
        for step in (ImageFilter.MaxFilter(5), ImageFilter.MinFilter(5)):
            for _ in range(close // 4):
                wide = wide.filter(step)
        im = wide.crop((close, close, close + W, close + H))
    # Whatever the border cannot reach is garment, however dark.
    pad = Image.new('L', (W + 2, H + 2), 0)
    pad.paste(im, (1, 1))
    ImageDraw.floodfill(pad, (0, 0), 128)
    full = np.asarray(pad)[1:-1, 1:-1] != 128
    im = Image.fromarray((full * 255).astype(np.uint8))
    # A hair inside the edge, where the photo has no backdrop mixed in.
    return im.filter(ImageFilter.MedianFilter(7)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(1.1))


def make_mask(group):
    key, photos, path = group
    ranked = []
    for slug, color, base in photos:
        d = np.abs(difference(photo(base, '400x500'))).max(2)
        ranked.append((np.median(d[d > 12]) if (d > 12).any() else 0, slug, base))
    ranked.sort(reverse=True)
    light = ranked[0][0] > 60
    # Different artworks, so that no print leaves a mark on the outline.
    picks, seen = [], set()
    for value, slug, base in ranked:
        if (value > 60 or not light) and (slug not in seen or len(photos) < 20):
            seen.add(slug)
            picks.append(photo(base, '1400x1750'))
        if len(picks) == 5:
            break
    rgba = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    rgba.putalpha(outline(picks, 7 if key in DARK_PARTS else 28 if light else 9, CLOSE.get(key)))
    rgba.save(path, quality=60, alpha_quality=80, method=6)


@lru_cache(None)
def outside(mask_path):
    m = Image.open(mask_path).getchannel('A').resize((400, 500), Image.LANCZOS).point(lambda x: 255 * (x > 128))
    return ~(np.asarray(m.filter(ImageFilter.MaxFilter(7))) > 0)


def check(job):
    """How much of the garment the mask would cut."""
    path, mask_path = job
    d = difference(path)
    smooth = np.asarray(Image.fromarray(np.clip(d.mean(2) + 128, 0, 255).astype(np.uint8)).filter(ImageFilter.BoxBlur(2))).astype(int) - 128
    return int(((np.abs(smooth) > 5) & outside(mask_path)).sum())


def main():
    os.makedirs(CACHE, exist_ok=True)
    out_dir = f'{ROOT}/public/assets/cuts'
    os.makedirs(out_dir, exist_ok=True)
    data = json.load(urllib.request.urlopen(f'{API}/api/products'))
    blank, groups = blanks(), {}
    for p in data.get('products', data):
        for color, bases in p['imagesByColor'].items():
            for i, base in enumerate(bases):
                key = f"{blank.get(p['slug'])}-{i}"
                if p['slug'] in blank and key not in SKIP:
                    groups.setdefault(key, []).append((p['slug'], color, base))

    jobs = [
        (key, slug, color, base, photo(base, '400x500'), f'{out_dir}/{key}.webp')
        for key, photos in sorted(groups.items())
        for slug, color, base in photos
    ]
    with ProcessPoolExecutor(4) as pool:
        list(pool.map(make_mask, [(k, v, f'{out_dir}/{k}.webp') for k, v in groups.items()]))
        cuts = list(pool.map(check, [(j[4], j[5]) for j in jobs], chunksize=30))
    table, bad, owner = {}, [], {}
    for (key, slug, color, base, *_), cut in zip(jobs, cuts):
        if cut > 60:
            bad.append((slug, color, key, cut))
            continue
        # Two colors may share one photo file; two files may not share a code.
        if owner.setdefault(code(base), base) != base:
            raise SystemExit(f'code clash: {base} and {owner[code(base)]}')
        table.setdefault(key, set()).add(code(base))
    with open(f'{ROOT}/src/data/photoCuts.json', 'w', newline='\n') as f:
        json.dump({k: ''.join(sorted(v)) for k, v in sorted(table.items())}, f, indent=2)
        f.write('\n')
    print(len(owner), 'photos,', len(groups), 'outlines; left as they were:', len(bad), bad[:12])


if __name__ == '__main__':
    main()
