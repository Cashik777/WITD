"""Makes the ready photos in public/photo: every photo the shop shows, as WebP in
the sizes a page asks for. The largest size is only made for the photos a page
opens with: for the rest it comes with zooming. The server sends them as they are; without one it has
to convert the photo while somebody waits (server/src/routes/photo.ts).

    python scripts/build_ready_photos.py            the photos of the live shop
    python scripts/build_ready_photos.py --force    also redo what is there

Run it after adding pieces or photos. Photos uploaded in the admin panel are
downloaded from the photo storage, a few at a time: the live shop uses it too.
"""
import io
import json
import re
import sys
import time
import urllib.error
import urllib.request
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
PRODUCTS = ROOT / "public" / "products"
OUT = ROOT / "public" / "photo"
SHOP = "https://wakeinthedream.com/api/products?view=storefront"
SETTINGS = "https://wakeinthedream.com/api/merchandising"
FORCE = "--force" in sys.argv


def fetch(url):
    for wait in (2, 5, 15, 40, None):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "photo-builder"}), timeout=30) as r:
                return r.read()
        except (urllib.error.URLError, TimeoutError):
            if wait is None:
                raise
            time.sleep(wait)


def save(source, name, widths):
    image = Image.open(io.BytesIO(source) if isinstance(source, bytes) else source).convert("RGB")
    for w in widths:
        to = OUT / f"{name}-{w}.webp"
        to.parent.mkdir(parents=True, exist_ok=True)
        image.resize((w, w * 5 // 4), Image.LANCZOS).save(to, quality=80 if w > 96 else 75, method=5)


def missing(name, widths):
    return [w for w in widths if FORCE or not (OUT / f"{name}-{w}.webp").exists()]


def own(leads):
    """Photos in the repository. Cards never show a person or a close-up, so those only need the large size."""
    for path in sorted(PRODUCTS.glob("*/*-96x120.jpg")):
        name = path.name.removesuffix("-96x120.jpg")
        large = path.with_name(f"{name}.webp")
        source = large if large.exists() else path.with_name(f"{name}-1400x1750.jpg")
        key = f"products/{path.parent.name}/{name}"
        widths = (900,) if re.search(r"-(worn|closeup)-\d+$", name) else (600, 900)
        widths = missing(key, (*widths, 1400) if f"/{key}" in leads else widths)
        if widths:
            yield source, key, widths


def shop():
    found = json.loads(fetch(SHOP))
    return found.get("products", found) if isinstance(found, dict) else found


def shown_large(products):
    """The photos a page opens with: each piece in its first color, and the drops' own."""
    settings = json.loads(fetch(SETTINGS))["merchandising"]
    found = {b for drop in settings["drops"] for b in drop["photos"]}
    for p in products:
        color = settings["featuredColors"].get(p["slug"]) or p["colors"][0]
        found.update(p["images"], p["imagesByColor"].get(color, []))
    return found


def uploads(products, leads):
    bases = {b for p in products for b in [*p["images"], *(x for v in p["imagesByColor"].values() for x in v)]}
    bases |= {m["url"] for p in products for m in p.get("media") or [] if m["kind"] != "video"}
    for base in sorted(bases):
        m = re.fullmatch(r"https://[a-z0-9-]+\.r2\.dev/(uploads/[\w-]+)", base)
        widths = m and missing(m[1], (96, 600, 900, 1400) if base in leads else (96, 600, 900))
        if widths:
            yield base, m[1], widths


def main():
    products = shop()
    leads = shown_large(products)
    with ProcessPoolExecutor(4) as makers, ThreadPoolExecutor(3) as loaders:
        jobs = [makers.submit(save, *job) for job in own(leads)]
        print(len(jobs), "own photos", flush=True)
        for job in jobs:
            job.result()

        def one(job):
            base, name, widths = job
            makers.submit(save, fetch(f"{base}-1400x1750.jpg"), name, widths).result()

        for n, _ in enumerate(loaders.map(one, list(uploads(products, leads))), 1):
            if n % 100 == 0:
                print(n, "uploaded photos", flush=True)
    print("done", sum(1 for _ in OUT.rglob("*.webp")), "files", flush=True)


if __name__ == "__main__":
    main()
