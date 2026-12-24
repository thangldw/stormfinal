"""Small copies of the ground photos, shown until the full ones have arrived. Usage: quick.py <public/scenery>"""
import sys
from pathlib import Path
from PIL import Image

SIZES = {"map0": 1024, "map1": 1024, "map2": 2048, "wet0": 1024, "wet1": 1024, "wet2": 512}
for airport in sorted(p for p in Path(sys.argv[1]).iterdir() if p.is_dir()):
    for name, size in SIZES.items():
        image = Image.open(airport / f"{name}.webp"); out = airport / f"{name}-quick.webp"
        image.resize((size, size), Image.LANCZOS).save(out, quality=72, method=6); print(out.parent.name, out.name, out.stat().st_size // 1024, "KB")
