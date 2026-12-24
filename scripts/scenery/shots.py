"""Pictures of the mission list: smaller, and light enough to see on a dark menu. Usage: shots.py <folder of PNG> <public/missions>"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image

for p in sorted(Path(sys.argv[1]).glob("*.png")):
    a = np.asarray(Image.open(p).convert("RGB").resize((480, 160), Image.LANCZOS)).astype(float) / 255
    mean = a.mean(); gain = min(2.2, max(1.0, 0.24 / mean)); a = 1 - (1 - np.clip(a, 0, 1)) ** gain  # night flights
    out = Path(sys.argv[2]) / f"{p.stem}.webp"; Image.fromarray((a * 255).astype("uint8")).save(out, quality=74, method=6); print(out.name, out.stat().st_size, round(mean, 2))
