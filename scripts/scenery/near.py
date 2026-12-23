"""The sharpest level: 0.5 m aerial photo of Haneda around runway 34L and the terminals. Usage: near.py
Reads map2.webp for the overall colour, so that the levels blend. Tiles are kept in work/geo/raw/near."""
import concurrent.futures as cf, io, json, math, os, urllib.request
import numpy as np
from PIL import Image, ImageFilter
from frame import AGENT, OUT, RAW, Frame, LEVELS

X0, Y0, LX, LY, W, H = -600, -700, 4096, 2048, 4096, 8192  # the picture is LY wide and LX tall
Z, URL, KEEP = 18, "https://cyberjapandata.gsi.go.jp/xyz/seamlessphoto/{z}/{x}/{y}.jpg", os.path.join(RAW, "near")
os.makedirs(KEEP, exist_ok=True); f = Frame("HND")
gx, gy = np.meshgrid(Y0 + (np.arange(W) + 0.5) * LY / W, X0 + LX - (np.arange(0, H + 63, 64)) * LX / H)  # exact on every 64th row, straight lines between
lon, lat = f.to_lonlat(gy, gx); n = 2 ** Z * 256
px, py = (lon + 180) / 360 * n, (1 - np.arcsinh(np.tan(np.radians(lat))) / math.pi) / 2 * n
need = {(int(a) >> 8, int(b) >> 8) for dx in (-40, 0, 40) for dy in (-40, 0, 40) for a, b in zip((px[:, ::32] + dx).ravel(), (py[:, ::32] + dy).ravel())}


def get(t):
    path = os.path.join(KEEP, f"{t[0]}-{t[1]}.jpg")
    if not os.path.exists(path):
        for _ in range(3):
            try:
                data = urllib.request.urlopen(urllib.request.Request(URL.format(z=Z, x=t[0], y=t[1]), headers=AGENT), timeout=20).read()
                with open(path, "wb") as o: o.write(data)
                break
            except urllib.error.HTTPError as e:
                if e.code == 404: return t, None
            except OSError: pass
        else: return t, None
    return t, np.asarray(Image.open(path).convert("RGB"))


with cf.ThreadPoolExecutor(8) as pool: got = dict(pool.map(get, sorted(need)))
print("tiles", len(got), "missing", sum(v is None for v in got.values()))
tx0, ty0 = min(t[0] for t in got), min(t[1] for t in got); tx1, ty1 = max(t[0] for t in got), max(t[1] for t in got)
sheet = np.zeros(((ty1 - ty0 + 1) * 256, (tx1 - tx0 + 1) * 256, 3), np.uint8)
for (x, y), v in got.items():
    if v is not None: sheet[(y - ty0) * 256:(y - ty0 + 1) * 256, (x - tx0) * 256:(x - tx0 + 1) * 256] = v
got.clear(); out = np.zeros((H, W, 3), np.uint8)
for r in range(H):
    i, k = divmod(r + 0.5, 64); i = int(i); k /= 64
    a = px[i] * (1 - k) + px[i + 1] * k - tx0 * 256 - 0.5; b = py[i] * (1 - k) + py[i + 1] * k - ty0 * 256 - 0.5
    ia, ib = np.clip(a.astype(int), 0, sheet.shape[1] - 2), np.clip(b.astype(int), 0, sheet.shape[0] - 2); u, v = (a - ia)[:, None], (b - ib)[:, None]
    out[r] = (sheet[ib, ia] * (1 - u) * (1 - v) + sheet[ib, ia + 1] * u * (1 - v) + sheet[ib + 1, ia] * (1 - u) * v + sheet[ib + 1, ia + 1] * u * v).round()
# Large-scale colour of the level below
x2, y2, s2, _ = LEVELS["HND"][2]; two = Image.open(os.path.join(OUT, "HND", "map2.webp")).convert("RGB"); q = two.width / s2
crop = two.crop((round((Y0 - y2) * q), round((x2 + s2 - X0 - LX) * q), round((Y0 + LY - y2) * q), round((x2 + s2 - X0) * q)))
small = (256, 512); blur = lambda im: np.asarray(im.resize(small, Image.BOX).filter(ImageFilter.GaussianBlur(6)), float)
pic = Image.fromarray(out); gain = np.clip((blur(crop) + 6) / (blur(pic) + 6), 0.4, 2.2)
for c in range(3):
    g = np.asarray(Image.fromarray(gain[..., c].astype(np.float32)).resize((W, H), Image.BILINEAR)); out[..., c] = np.clip(out[..., c] * g, 0, 255)
pic = Image.fromarray(out).filter(ImageFilter.UnsharpMask(1.2, 60, 2)); path = os.path.join(OUT, "HND", "near.webp"); pic.save(path, quality=84, method=6); print(path, os.path.getsize(path) // 1024, "kB")

# Taxiway lights every 24 m along the mapped centrelines, and the passenger bridges
taxi, bridges = set(), []
for e in json.load(open(os.path.join(RAW, "HND-osm.json"))):
    kind = e.get("tags", {}).get("aeroway")
    if kind not in ("taxiway", "jet_bridge") or "geometry" not in e: continue
    line = [f.to_xy(p["lon"], p["lat"]) for p in e["geometry"]]
    if kind == "jet_bridge": bridges.append([round(v, 1) for p in line for v in p]); continue
    left = 0
    for (ax, ay), (bx, by) in zip(line, line[1:]):
        d = math.hypot(bx - ax, by - ay)
        while left < d: taxi.add((round(ax + (bx - ax) * left / d), round(ay + (by - ay) * left / d))); left += 24
        left -= d
with open(os.path.join(OUT, "HND", "near.json"), "w") as o: json.dump({"taxi": [v for p in sorted(taxi) for v in p], "bridges": bridges}, o, separators=(",", ":"))
print("taxi lights", len(taxi), "bridges", len(bridges))
