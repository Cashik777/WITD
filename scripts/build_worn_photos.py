"""Makes the "worn" product photos (public/products/<slug>/<color>-worn-N.webp)
from the Printful mockup archives in Downloads.

One pose is chosen by hand for one color of one archive; the same pose in every
other color is found by comparing silhouettes, because the file names don't say
which model is on the photo. The list of what exists is written to
src/data/wornPhotos.json, which the storefront reads.

Usage: python scripts/build_worn_photos.py [--sheet out.jpg]
"""
import io, json, re, sys, zipfile
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
DOWNLOADS = Path.home() / "Downloads"
# The backdrop of the shop's tiles (.backdrop in src/styles/index.css), baked in:
# a black hoodie on plain black could not be told from it.
GLOW = [(0, (0x2B, 0x29, 0x26)), (0.6, (0x23, 0x21, 0x1F)), (1, (0x16, 0x15, 0x14))]
TEE = "unisex-staple-t-shirt"
# Colors that exist in the archives but aren't sold on the site.
SKIP = {
    "fool-me-if-you-can-tee": {"heather-dust"},
    "the-kindest-security-staff-tee": {"heather-dust"},
}
# Reference poses: (archive, position among that color's photos, view)
TEE_REFS = ("archive (91).zip", "black", [(22, "front"), (36, "front"), (23, "back")])
HOODIE_REFS = ("archive (90).zip", None, [(1, "front"), (18, "front"), (24, "back")])
JOBS = [
    ("witd-hoodie", "archive (90).zip", "unisex-heavyweight-hooded-sweatshirt", HOODIE_REFS),
    ("beyond-instinct", "archive (91).zip", TEE, TEE_REFS),
    ("fool-me-if-you-can-tee", "archive (24).zip", TEE, TEE_REFS),
    ("the-kindest-security-staff-tee", "archive.zip", TEE, TEE_REFS),
]
VIEW = r"-(left-front|right-front|front-and-back|front-2|back-2|front|back|left|right|zoomed-in|product-details)"


def load(archive, name):
    with zipfile.ZipFile(DOWNLOADS / archive) as z:
        return Image.open(io.BytesIO(z.read(name))).convert("RGBA")


def mask(image):
    return image.getchannel("A").resize((64, 64)).tobytes()


def distance(a, b):
    return sum(abs(x - y) for x, y in zip(a, b)) / (64 * 64 * 255)


def color_files(archive, blank):
    out = {}
    for name in zipfile.ZipFile(DOWNLOADS / archive).namelist():
        m = re.search(rf"{blank}-(.+?){VIEW}-[0-9a-f]{{10,}}", name)
        if m:
            out.setdefault(m[1], []).append((name, m[2]))
    return out


def backdrop(w, h):
    y, x = np.mgrid[0:h, 0:w]
    d = np.hypot((x / w - 0.5) / 0.8, (y / h - 0.5) / 0.72)
    rgb = np.stack([np.interp(d, [stop for stop, _ in GLOW], [c[i] for _, c in GLOW]) for i in range(3)], -1)
    # A little noise, or the soft gradient breaks into visible bands.
    rgb += np.random.default_rng(1).random((h, w, 1)) - 0.5
    return Image.fromarray(np.clip(rgb + 0.5, 0, 255).astype("uint8"))


def save_photo(image, slug, color, n):
    """Writes one cut-out figure: the large WebP, from which the server makes the
    sizes in between (server/src/routes/photo.ts), and the little strip photo."""
    out = ROOT / "public" / "products" / slug
    out.mkdir(parents=True, exist_ok=True)
    alpha = image.getchannel("A")
    room = alpha.getextrema()[0] > 200  # the photo has a background of its own
    if not room:
        image = image.crop(alpha.point(lambda v: 255 * (v > 30)).getbbox())
    for w, h in ((96, 120), (1400, 1750)):
        scale = (max if room else min)(w / image.width, h / image.height)
        small = image.resize((round(image.width * scale), round(image.height * scale)), Image.LANCZOS)
        frame = backdrop(w, h)
        # The figure is cut off by the bottom edge of the photo, so it stands on it.
        at = ((w - small.width) // 2, 0 if room else h - small.height)
        if not room:
            edge = Image.new("L", (w, h))
            edge.paste(small.getchannel("A"), at)
            for blur, strength in ((w / 700, 0.4), (w / 50, 0.12)):
                light = edge.filter(ImageFilter.GaussianBlur(blur)).point(lambda v: round(v * strength))
                frame.paste((0xF4, 0xF2, 0xEC), (0, 0), light)
        frame.paste(small, at, small)
        name = f"{color}-worn-{n}"
        if w == 1400:
            frame.save(out / f"{name}.webp", quality=78, method=5)
            # Older photos had every size as a JPG, which would be served first.
            for size in ("400x500", "600x750", "1400x1750"):
                (out / f"{name}-{size}.jpg").unlink(missing_ok=True)
        else:
            frame.save(out / f"{name}-{w}x{h}.jpg", quality=82, optimize=True, progressive=True)


def write_manifest(photos):
    """Adds colors to the list the storefront reads. New photos on a model replace
    the old ones of that color, new close-ups its old close-ups; a person comes first."""
    path = ROOT / "src" / "data" / "wornPhotos.json"
    everything = json.loads(path.read_text(encoding="utf8"))
    close = lambda shot: shot["view"] == "closeup"
    for slug, colors in photos.items():
        for color, shots in colors.items():
            kept = [s for s in everything.setdefault(slug, {}).get(color, []) if close(s) not in map(close, shots)]
            everything[slug][color] = sorted(kept + shots, key=close)
    path.write_text(json.dumps(everything, indent=2) + "\n", encoding="utf8")


def render(args):
    archive, name, slug, color, n = args
    save_photo(load(archive, name), slug, color, n)
    return slug, color, n


def find(args):
    archive, files, refs = args
    masks = [(name, view, mask(load(archive, name))) for name, view in files if view in ("front", "back")]
    best = []
    for ref, view in refs:
        d, name = min((distance(m, ref), name) for name, v, m in masks if v == view)
        best.append((round(d, 4), name))
    return best


def main():
    refs = {}
    for key, (archive, color, poses) in {"tee": TEE_REFS, "hoodie": HOODIE_REFS}.items():
        blank = TEE if key == "tee" else JOBS[0][2]
        files = color_files(archive, blank)[color] if color else [(n, "") for n in zipfile.ZipFile(DOWNLOADS / archive).namelist()]
        refs[key] = [(mask(load(archive, files[i][0])), view) for i, view in poses]
    tasks, keys = [], []
    for slug, archive, blank, ref in JOBS:
        for color, files in color_files(archive, blank).items():
            if color in SKIP.get(slug, ()):
                continue
            tasks.append((archive, files, refs["tee" if ref is TEE_REFS else "hoodie"]))
            keys.append((slug, archive, color))
    renders, manifest = [], {}
    with ProcessPoolExecutor(6) as pool:
        for (slug, archive, color), best in zip(keys, pool.map(find, tasks)):
            print(slug, color, [d for d, _ in best])
            for n, ((d, name), (_, view)) in enumerate(zip(best, refs["hoodie" if slug == "witd-hoodie" else "tee"]), 1):
                if d > 0.03:
                    continue
                renders.append((archive, name, slug, color, n))
                manifest.setdefault(slug, {}).setdefault(color, []).append({"n": n, "view": view})
        list(pool.map(render, renders))
    write_manifest(manifest)
    if "--sheet" in sys.argv:
        sheet = Image.new("RGB", (12 * 130, ((len(renders) + 11) // 12) * 162))
        for i, (_, _, slug, color, n) in enumerate(renders):
            tile = Image.open(ROOT / "public" / "products" / slug / f"{color}-worn-{n}-400x500.jpg").resize((128, 160))
            sheet.paste(tile, (i % 12 * 130, i // 12 * 162))
        sheet.save(sys.argv[sys.argv.index("--sheet") + 1])
    print(len(renders), "photos")


if __name__ == "__main__":
    main()
