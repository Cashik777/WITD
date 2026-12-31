"""Close-ups of the artwork for three pieces, cut from the piece's own large photo.
The gallery shows them after the photos on a model.

    python scripts/build_closeups.py <folder>

The folder holds the 1400x1750 photos, named <slug>-<color slug>-<n>.jpg, where
n is the photo's place in the gallery data (0 is the first).
"""
import re
import sys
from pathlib import Path

from PIL import Image

from build_worn_photos import ROOT, write_manifest

# Which photo to cut, and the 4:5 window to cut from it.
WINDOWS = {
    "sunwashed-trucker-cap": [(0, (700, 560, 1400, 1435))],
    "ancient-dream": [(0, (330, 380, 1050, 1280)), (1, (380, 420, 1000, 1195))],
    "the-freedom-to-choose": [(1, (330, 430, 1050, 1330)), (0, (400, 420, 1000, 1170))],
}


def main():
    folder, manifest = Path(sys.argv[1]), {}
    for slug, windows in WINDOWS.items():
        out = ROOT / "public" / "products" / slug
        out.mkdir(parents=True, exist_ok=True)
        for path in sorted(folder.glob(f"{slug}-*-{windows[0][0]}.jpg")):
            color = re.fullmatch(rf"{slug}-(.+)-\d", path.stem)[1]
            for n, (photo, window) in enumerate(windows, 1):
                cut = Image.open(folder / f"{slug}-{color}-{photo}.jpg").convert("RGB").crop(window)
                name = f"{color}-closeup-{n}"
                cut.resize((1400, 1750), Image.LANCZOS).save(out / f"{name}.webp", quality=78, method=5)
                cut.resize((96, 120), Image.LANCZOS).save(out / f"{name}-96x120.jpg", quality=82, optimize=True, progressive=True)
                for size in ("400x500", "600x750", "1400x1750"):
                    (out / f"{name}-{size}.jpg").unlink(missing_ok=True)
                manifest.setdefault(slug, {}).setdefault(color, []).append({"n": n, "view": "closeup"})
    write_manifest(manifest)
    print({slug: len(colors) for slug, colors in manifest.items()})


if __name__ == "__main__":
    main()
