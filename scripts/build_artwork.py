"""Web pictures of the prints themselves, for "View artwork" on a product page.

Reads the supplier's small previews (never the print files), trims the empty
margin and saves them as public/assets/artwork/<slug>-<side>.webp, plus the
list of what exists in src/data/artwork.json.

    python scripts/build_artwork.py <folder with <slug>__<print type>.png>
"""
import json
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'public/assets/artwork'
# The small embroidered mark on the chest is the logo, not an artwork.
SIDES = {'front_dtf': 'front', 'front_large_dtf': 'front', 'back_dtf': 'back', 'back_large_dtf': 'back', 'back': 'back'}


def convert(file: Path) -> tuple[str, str, list[int]] | None:
    slug, kind = file.stem.split('__')
    side = SIDES.get(kind)
    if not side:
        return None
    art = Image.open(file).convert('RGBA')
    box = art.getchannel('A').point(lambda a: 255 if a > 8 else 0).getbbox()
    if not box:
        print('empty', file.name)
        return None
    art = art.crop(box)
    art.save(OUT / f'{slug}-{side}.webp', quality=86, method=4)
    return slug, side, [art.width, art.height]


def main(folder: str) -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    listed: dict[str, dict[str, list[int]]] = {}
    with ThreadPoolExecutor(3) as pool:
        for made in pool.map(convert, sorted(Path(folder).glob('*__*.png'))):
            if made:
                listed.setdefault(made[0], {})[made[1]] = made[2]
    lines = ',\n'.join(f'  {json.dumps(s)}: {json.dumps(dict(sorted(v.items(), reverse=True)))}' for s, v in sorted(listed.items()))
    (ROOT / 'src/data/artwork.json').write_text('{\n' + lines + '\n}\n', encoding='utf8', newline='\n')
    print(len(listed), 'pieces', sum(len(v) for v in listed.values()), 'pictures')


if __name__ == '__main__':
    main(sys.argv[1])
