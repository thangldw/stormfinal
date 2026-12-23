"""Turns the downloaded open data into the files the game loads. Usage: bake.py maps|shapes HND|HAN|DAD"""
import json, math, os, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter, label, map_coordinates, maximum_filter, zoom
from frame import Frame, LEVELS, OUT, RAW

Image.MAX_IMAGE_PIXELS = None
what, code = sys.argv[1:3]
f = Frame(code); here = os.path.join(OUT, code); os.makedirs(here, exist_ok=True)
ELEVATION = {"HND": 5, "HAN": 11, "DAD": 9}[code]


def mercator_sample(name, lon, lat, order=1):
    with open(os.path.join(RAW, name[0] + ".json")) as j: m = json.load(j)
    a = np.asarray(Image.open(os.path.join(RAW, name[0] + name[1]))); n = 2 ** m["z"]
    c = ((lon + 180) / 360 * n - m["x0"]) * 256 - 0.5; r = ((1 - np.arcsinh(np.tan(np.radians(lat))) / math.pi) / 2 * n - m["y0"]) * 256 - 0.5
    return a, r, c


def sample_rgb(name, lon, lat):
    a, r, c = mercator_sample(name, lon, lat); return np.stack([map_coordinates(a[..., k], [r, c], order=1, cval=0, output=np.uint8) for k in range(3)], -1)


def height_at(name, lon, lat):
    a, r, c = mercator_sample(name, lon, lat); h = a[..., 0].astype(np.float32) * 256 + a[..., 1] + a[..., 2] / 256 - 32768
    return map_coordinates(h, [r, c], order=1, mode="nearest")


def crop(img, level, parent):
    """The part of a parent level's image that a finer level covers, at the finer resolution."""
    x0, y0, side, n = LEVELS[code][level]; px, py, ps, _ = LEVELS[code][parent]; k = img.shape[0] / ps
    r = ((px + ps) - (x0 + side - (np.arange(n) + 0.5) * side / n)) * k - 0.5; c = (y0 + (np.arange(n) + 0.5) * side / n - py) * k - 0.5
    rr, cc = np.meshgrid(r, c, indexing="ij"); bands = img[..., None] if img.ndim == 2 else img
    out = np.stack([map_coordinates(bands[..., k2], [rr, cc], order=1, mode="nearest", output=np.uint8) for k2 in range(bands.shape[-1])], -1); return out[..., 0] if img.ndim == 2 else out


def clean(wet, smallest):
    """Water mask without specks: shadows of tall buildings look like tiny ponds."""
    for flip in (False, True):
        m = (wet > 140) != flip; lab, n = label(m); size = np.bincount(lab.ravel()); bad = m & (size[lab] < smallest); wet = np.where(bad, 90 if not flip else 200, wet).astype(np.uint8)
    return wet


def tone(rgb): return np.clip(255 * (np.clip(rgb, 0, 255) / 255.0) ** 0.86 * 1.06, 0, 255).astype(np.uint8)
def save(a, name, q): Image.fromarray(a).save(os.path.join(here, name), quality=q, method=4); print(name, a.shape, os.path.getsize(os.path.join(here, name)) // 1024, "KB")


def matched(photo, sat, wet):
    """Gives the aerial photo the satellite image's large-scale colour, so the levels blend."""
    small = slice(None, None, 8); ok = ((photo.max(-1) > 8) & (wet < 130))[small, small].astype(np.float32); s = 45; w = gaussian_filter(ok, s) + 1e-3; out = np.zeros(photo.shape, np.float32)
    for k in range(3):  # mostly brightness, only a little hue
        gain = (gaussian_filter(sat[small, small, k] * ok, s) + 0.1) / (gaussian_filter(photo[small, small, k] * ok, s) + 0.1); gain = np.where(w > 0.02, np.clip(gain, 0.6, 1.6) ** 0.55, 1)
        out[..., k] = photo[..., k] * zoom(gain, 8, order=1)[: photo.shape[0], : photo.shape[1]]
    return np.where((photo.max(-1) > 8)[..., None], out, sat)


def lines(tags): return [e for e in OSM if all(e.get("tags", {}).get(k) in v for k, v in tags.items()) and "geometry" in e]


def airfield(base):
    """No aerial photo here: paint OpenStreetMap's aprons, taxiways and roads over the satellite colour at 2x size."""
    x0, y0, side, n = LEVELS[code][2]; k = 2 * n / side; rng = np.random.default_rng(5)
    grain = sum(zoom(rng.normal(0, a, (n // d, n // d)), d, order=1) for a, d in ((5, 1), (5, 4), (6, 16)))
    img = Image.fromarray(np.clip(base + grain[..., None] * [1, 1, 0.8], 0, 255).astype(np.uint8)).resize((2 * n, 2 * n)); d = ImageDraw.Draw(img)
    def path(e): x, y = f.to_xy(np.array([p["lon"] for p in e["geometry"]]), np.array([p["lat"] for p in e["geometry"]])); return list(zip((y - y0) * k, (x0 + side - x) * k))
    def stroke(e, width, colour):
        p = path(e); w = max(1, round(width * k)); d.line(p, fill=colour, width=w, joint="curve")
        if w > 6:
            for x, y in (p[0], p[-1]): d.ellipse([x - w / 2, y - w / 2, x + w / 2, y + w / 2], fill=colour)
    roads = {"motorway": 15, "trunk": 13, "primary": 11, "secondary": 9, "tertiary": 7, "unclassified": 5, "residential": 4.5, "service": 4}
    for e in lines({"highway": roads}):
        w = roads[e["tags"]["highway"]]; stroke(e, w + 2, (118, 116, 104)); stroke(e, w, (104, 106, 107))
    taxi = [e for e in lines({"aeroway": ["taxiway", "taxilane"]})]; runways = lines({"aeroway": ["runway"]})
    for e in runways: stroke(e, 60, (112, 114, 112))
    for e in taxi: stroke(e, 38, (112, 114, 108))
    for e in lines({"aeroway": ["apron"]}):
        p = path(e)
        if len(p) > 2 and p[0] == p[-1]: d.polygon(p, fill=(150, 151, 146))
    for e in taxi: stroke(e, 23 if e["tags"]["aeroway"] == "taxiway" else 18, (124, 126, 124))
    for e in runways: stroke(e, 45, (86, 89, 91))
    for e in taxi: stroke(e, 0.8, (196, 168, 60))
    a = np.asarray(img.resize((n, n), Image.LANCZOS)).astype(np.float32); return np.clip(a + (grain * 0.5)[..., None], 0, 255)


with open(os.path.join(RAW, f"{code}-osm.json")) as j: OSM = json.load(j)
for e in lines({"aeroway": ["runway"]}):
    g = e["geometry"]; print(e["tags"].get("ref"), [tuple(round(float(v)) for v in f.to_xy(p["lon"], p["lat"])) for p in (g[0], g[-1])])

if what == "maps":
    sat = [np.asarray(Image.open(os.path.join(RAW, f"{code}-sat{k}.jpg"))) for k in (0, 1)]; wet = [np.asarray(Image.open(os.path.join(RAW, f"{code}-wet{k}.png"))) for k in (0, 1)]
    if (sat[0].max(-1) < 3).any():  # beyond the edge of the satellite scene: blurred continuation
        gap = gaussian_filter((sat[0].max(-1) < 3).astype(np.float32), 2) > 0.01; a = sat[0].copy(); mean = a[~gap].reshape(-1, 3).mean(0); noise = zoom(np.random.default_rng(1).normal(0, 9, (512, 512)), 8, order=1); a[gap] = np.clip(mean + noise[gap][:, None], 0, 255); sat[0] = a
    wet = [clean(wet[0], 60), clean(wet[1], 60)]
    save(tone(sat[0]), "map0.webp", 80); save(np.asarray(Image.fromarray(wet[0]).resize((2048, 2048), Image.BOX)), "wet0.webp", 80); save(wet[1], "wet1.webp", 85)
    one = np.asarray(Image.fromarray(sat[1]).resize((4096, 4096), Image.BICUBIC)); wet1 = np.asarray(Image.fromarray(wet[1]).resize((4096, 4096), Image.BICUBIC))
    if code == "HND": one = matched(sample_rgb(("HND-photo1", ".jpg"), *f.grid(*LEVELS[code][1])), one, wet1)
    save(tone(one) if code == "HND" else tone(one)[::2, ::2], "map1.webp", 78)
    two = crop(sat[1], 2, 1); wet2 = crop(wet[1], 2, 1)
    two = matched(sample_rgb(("HND-photo2", ".jpg"), *f.grid(*LEVELS[code][2])), two, wet2) if code == "HND" else airfield(two)
    save(tone(two), "map2.webp", 80); save(wet2[::4, ::4], "wet2.webp", 90)

else:
    import duckdb, shapely
    rng = np.random.default_rng(11)
    # Ground heights over level 0, level with the runway around the airport because the simulated ground is flat there
    x0, y0, side, _ = LEVELS[code][0]; n = 512; k = np.arange(n) / (n - 1) * side; y, x = np.meshgrid(y0 + k, x0 + side - k)
    h = height_at((f"{code}-dem", ".png"), *f.to_lonlat(x, y)) - ELEVATION
    away = np.maximum(np.maximum(np.maximum(-9000 - x, x - 6500), np.abs(y - (600 if code == "HND" else 300)) - 2600), 0); near = np.clip(away / 3500, 0, 1); near = near * near * (3 - 2 * near)
    ground = np.clip(h, 0, 4000) * near; ground.round().astype("<i2").tofile(os.path.join(here, "ground.bin"))
    # Mountains beyond the map: 720 directions x 48 distances
    a, r = np.meshgrid(np.arange(2160) / 2160 * 2 * math.pi, 33000 + np.clip((np.arange(192) - 1.5) / 4 / 47, 0, None) ** 1.4 * 125000); far = height_at((f"{code}-demfar", ".png"), *f.to_lonlat(np.cos(a) * r, np.sin(a) * r)).reshape(48, 4, 720, 3).max((1, 3))  # highest nearby, so summits survive
    np.clip(far, 0, 5000).round().astype("<i2").tofile(os.path.join(here, "far.bin")); print("ground max", ground.max(), "far max", far.max())

    db = duckdb.connect(); db.execute("load spatial"); cols = db.execute(f"select coalesce(height, num_floors * 3.5, 0) h, ST_AsWKB(geometry) g from '{RAW}/{code}-buildings.parquet'").fetchnumpy()
    geo = shapely.from_wkb([bytes(b) for b in cols["g"]]); tall = np.asarray(cols["h"], float)
    geo = shapely.transform(geo, lambda p: np.stack(f.to_xy(p[:, 0], p[:, 1]), -1)); area = shapely.area(geo); cx, cy = shapely.get_coordinates(shapely.centroid(geo)).T
    dist = np.hypot(np.maximum(np.maximum(-9000 - cx, cx - 4000), 0), cy); guess = rng.random(len(geo))
    unknown = tall < 2.5; tall = np.where(unknown, np.where(area > 2500, 9 + guess * 9, np.where(area > 500, 9 + guess * 16, 5 + guess ** 2 * 9)), tall)
    weight = np.maximum(np.sqrt(area), tall * 1.6) / (1500 + dist); keep = (area > 35) & (np.abs(cx) < 21000) & (np.abs(cy) < 21000); weight[~keep | (tall > 330)] = 0  # Tokyo Tower and Skytree are drawn on their own
    # Nothing stands beside a runway: drop wrong outlines there
    strips = {"HND": [((0, 0), (3000, 0)), ((-586, 1699), (2768, 1699)), ((2301, -1224), (3348, 1040)), ((-2020, 695), (-1277, 3073))], "HAN": [((0, 0), (3800, 0)), ((597, -251), (3799, -251))], "DAD": [((0, 0), (3500, 0)), ((152, -213), (3201, -213))]}[code]
    reach = np.sqrt(area) / 2
    for (ax, ay), (bx, by) in strips:
        L = math.hypot(bx - ax, by - ay); ux, uy = (bx - ax) / L, (by - ay) / L; along = (cx - ax) * ux + (cy - ay) * uy; across = np.abs((cy - ay) * ux - (cx - ax) * uy); bad = (along > -500) & (along < L + 500) & (across - reach < 125); print("dropped beside runway", (bad & (weight > 0)).sum()); weight[bad] = 0
    keep = weight > 0
    order = np.argsort(-weight)[: min(70000, keep.sum())]
    # Large irregular buildings at the airport keep their real outline
    x2, y2, s2, _ = LEVELS[code][2]; box = shapely.oriented_envelope(geo[order]); fill = area[order] / np.maximum(shapely.area(box), 1)
    shaped = (area[order] > 1500) & (fill < 0.93) & (cx[order] > x2) & (cx[order] < x2 + s2) & (cy[order] > y2) & (cy[order] < y2 + s2)
    outlines = []
    for i in order[shaped]:
        g = geo[i]; g = max(g.geoms, key=lambda q: q.area) if g.geom_type == "MultiPolygon" else g; g = g.simplify(1.2); outlines.append([round(float(tall[i]), 1), [round(float(v), 1) for p in g.exterior.coords[:-1] for v in p]])
    plain = order[~shaped]; c = shapely.get_coordinates(box[~shaped]).reshape(-1, 5, 2); e0, e1 = c[:, 1] - c[:, 0], c[:, 2] - c[:, 1]; l0, l1 = np.hypot(*e0.T), np.hypot(*e1.T); mid = (c[:, 0] + c[:, 2]) / 2; shrink = np.sqrt(np.clip(fill[~shaped], 0.5, 1))
    np.stack([mid[:, 0] * 1.5, mid[:, 1] * 1.5, l0 * shrink * 10, l1 * shrink * 10, tall[plain] * 10, np.arctan2(e0[:, 1], e0[:, 0]) * 10000], -1).clip(-32767, 32767).round().astype("<i2").tofile(os.path.join(here, "buildings.bin"))
    print("buildings", len(plain), "outlines", len(outlines), "tallest", tall[order].max(), "known", (~unknown[order]).sum())

    # Tanks, chimneys, towers
    things = []
    for e in OSM:
        t = e.get("tags", {}); kind = t.get("man_made")
        if kind not in ("tower", "chimney", "storage_tank"): continue
        pts = e.get("geometry") or ([e] if "lat" in e else None)
        if not pts: continue
        x, y = f.to_xy(np.array([p["lon"] for p in pts]), np.array([p["lat"] for p in pts])); r = float(max(np.ptp(x), np.ptp(y)) / 2) if len(pts) > 2 else 0
        try: hh = float(str(t.get("height", 0)).split()[0])
        except ValueError: hh = 0
        if kind == "storage_tank" and r < 6: continue
        if kind != "storage_tank" and hh < 30 and not (kind == "chimney"): continue
        things.append([{"tower": 0, "chimney": 1, "storage_tank": 2}[kind], round(float((x.max() + x.min()) / 2)), round(float((y.max() + y.min()) / 2)), round(r or 3, 1), round(hh or (60 if kind == "chimney" else min(20, 8 + r * 0.3)), 1)])
    # Trees where the satellite sees dark green
    trees = []
    if code != "HND":
        s = np.asarray(Image.open(os.path.join(RAW, f"{code}-sat1.jpg"))).astype(float); X0, Y0, S, _ = LEVELS[code][1]; px = S / s.shape[0]; green = (s[..., 1] > s[..., 0] * 1.12) & (s.sum(-1) < 215)
        damp = np.asarray(Image.open(os.path.join(RAW, f"{code}-wet1.png"))); green &= maximum_filter(damp, 3) < 120  # dark water looks like forest
        rr, cc = np.nonzero(green); tx, ty = X0 + S - (rr + rng.random(len(rr))) * px, Y0 + (cc + rng.random(len(cc))) * px; field = (tx > -350) & (tx < 4300) & (ty > (-450 if code == "HAN" else -700)) & (ty < (480 if code == "HAN" else 620))
        ok = ~field & (np.abs(ty) < 4000) & (tx > -9000) & (tx < 9000) & ((np.abs(ty) > 160) | (tx > 4300)); w = ok / (300 + np.abs(ty) + np.maximum(0, np.abs(tx - 500) - 3500)); pick = rng.choice(len(tx), min(26000, int(ok.sum())), replace=False, p=w / w.sum())
        np.stack([tx[pick] * 1.5, ty[pick] * 1.5], -1).round().astype("<i2").tofile(os.path.join(here, "trees.bin")); trees = pick
    # Parked aircraft: stands are drawn as lines that end at the nose wheel
    jets = []
    for e in lines({"aeroway": ["parking_position"]}):
        g = e["geometry"]
        if len(g) < 2: continue
        (xa, ya), (xb, yb) = (f.to_xy(p["lon"], p["lat"]) for p in g[-2:]); 
        if jets and min(math.hypot(xb - j[0], yb - j[1]) for j in jets) < 62: continue
        if rng.random() < 0.72: jets.append([round(float(xb), 1), round(float(yb), 1), round(math.atan2(yb - ya, xb - xa), 3)])
    if code == "DAD":  # few stands are mapped: aircraft nose-in along both terminals
        for x in range(2395, 2990, 62):
            if min((math.hypot(x - j[0], 328 - j[1]) for j in jets), default=99) > 60 and rng.random() < 0.85: jets.append([x, 328, 1.571])
    for e in OSM:
        if e.get("tags", {}).get("aeroway") == "control_tower" or e.get("tags", {}).get("tower:type") == "airport_control": q = (e.get("geometry") or [e])[0]; print("tower", [round(float(v)) for v in f.to_xy(q["lon"], q["lat"])], e["tags"].get("height"))
    # Street lamps along main roads, for the night
    lamps = []
    for e in lines({"highway": ["motorway", "trunk", "primary"]}):
        if e["tags"].get("tunnel") not in (None, "no"): continue
        x, y = f.to_xy(np.array([p["lon"] for p in e["geometry"]]), np.array([p["lat"] for p in e["geometry"]])); s = np.concatenate([[0], np.cumsum(np.hypot(np.diff(x), np.diff(y)))])
        for q in np.arange(20, s[-1], 75): lamps += [round(float(np.interp(q, s, x))), round(float(np.interp(q, s, y)))]
    with open(os.path.join(here, "shapes.json"), "w") as o: json.dump({"outlines": outlines, "things": things, "jets": jets, "lamps": lamps[:16000]}, o, separators=(",", ":"))
    print("things", len(things), "trees", len(trees), "jets", len(jets), "lamps", len(lamps) // 2)
    for q in sorted(os.listdir(here)): print(q, os.path.getsize(os.path.join(here, q)) // 1024, "KB")
