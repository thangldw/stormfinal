"""Downloads the open data the scenery is made from into work/geo/raw. Usage: download.py photos|sentinel|heights|buildings|airport HND|HAN|DAD"""
import concurrent.futures as cf, io, json, math, os, sys, urllib.parse, urllib.request
import numpy as np
from PIL import Image
from frame import AGENT, Frame, LEVELS, RAW

what, code = sys.argv[1:3]
f = Frame(code)


def mercator(lon, lat, z):
    n = 2 ** z; return (lon + 180) / 360 * n, (1 - np.arcsinh(np.tan(np.radians(lat))) / math.pi) / 2 * n


def tiles(url, z, box, name, mode="RGB"):
    x0, y0 = mercator(box[0], box[3], z); x1, y1 = mercator(box[2], box[1], z); x0, y0, x1, y1 = map(int, (x0, y0, x1, y1))
    jobs = [(x, y) for x in range(x0, x1 + 1) for y in range(y0, y1 + 1)]; out = np.zeros(((y1 - y0 + 1) * 256, (x1 - x0 + 1) * 256, 3), np.uint8)
    def get(j):
        for _ in range(3):
            try: return np.asarray(Image.open(io.BytesIO(urllib.request.urlopen(urllib.request.Request(url.format(z=z, x=j[0], y=j[1]), headers=AGENT), timeout=20).read())).convert(mode))
            except urllib.error.HTTPError as e:
                if e.code == 404: return None
            except Exception: pass
    missing = 0
    with cf.ThreadPoolExecutor(12) as pool:
        for (x, y), t in zip(jobs, pool.map(get, jobs)):
            if t is None: missing += 1
            else: out[(y - y0) * 256:(y - y0 + 1) * 256, (x - x0) * 256:(x - x0 + 1) * 256] = t
    Image.fromarray(out).save(os.path.join(RAW, name), quality=93)
    with open(os.path.join(RAW, name.rsplit(".", 1)[0] + ".json"), "w") as o: json.dump({"z": z, "x0": x0, "y0": y0}, o)
    print(name, out.shape, "missing", missing, "of", len(jobs))


if what == "photos":  # Geospatial Information Authority of Japan, seamless aerial photos
    level, z = int(sys.argv[3]), int(sys.argv[4])
    tiles("https://cyberjapandata.gsi.go.jp/xyz/seamlessphoto/{z}/{x}/{y}.jpg", z, f.bbox(*LEVELS[code][level][:3]), f"{code}-photo{level}.jpg")
elif what == "heights":
    url = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"
    tiles(url, 11, f.bbox(*LEVELS[code][0][:3]), f"{code}-dem.png"); tiles(url, 9, f.bbox(-170000, -170000, 340000), f"{code}-demfar.png")
elif what == "sentinel":
    import rasterio
    from rasterio.vrt import WarpedVRT
    scenes = {"HND": ["S2B_54SUE_20250322_0_L2A", "S2B_54SVE_20250322_0_L2A"], "HAN": ["S2A_48QWJ_20240427_0_L2A"], "DAD": ["S2B_49PBT_20260406_0_L2A", "S2B_48PZC_20260406_0_L2A", "S2B_49QBU_20260406_0_L2A", "S2B_48QZD_20260406_0_L2A"]}[code]
    from pyproj import Transformer
    from scipy.ndimage import map_coordinates
    levels = [0, 1]; grids = [f.grid(*LEVELS[code][k][:3], LEVELS[code][k][3] // (2 if k else 1)) for k in levels]
    colour = [np.zeros((*g[0].shape, 3), np.uint8) for g in grids]; wet = [np.zeros(g[0].shape, np.uint8) for g in grids]
    for scene in scenes:
        meta = json.load(urllib.request.urlopen(urllib.request.Request(f"https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/{scene}", headers=AGENT), timeout=30))
        def band(asset):
            """Reads only the part of the scene the map needs and samples it on every level."""
            with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", GDAL_NUM_THREADS="4"), rasterio.open(meta["assets"][asset]["href"]) as src:
                pts = [Transformer.from_crs(4326, src.crs, always_xy=True).transform(*g) for g in grids]; inv = ~src.transform
                e, n = pts[0]; c0, r0 = inv * (e.min(), n.max()); c1, r1 = inv * (e.max(), n.min()); c0, r0 = max(0, int(c0)), max(0, int(r0))
                win = rasterio.windows.Window(c0, r0, min(src.width, int(c1) + 2) - c0, min(src.height, int(r1) + 2) - r0); a = src.read(window=win)
                return [np.stack([map_coordinates(b, [(src.transform.f - n) / 10 - r0 - 0.5, (e - src.transform.c) / 10 - c0 - 0.5], order=1, cval=0) for b in a], -1) for e, n in pts]
        with cf.ThreadPoolExecutor(3) as pool: rgb, green, nir = pool.map(band, ["visual", "green", "nir"])
        for k in range(len(grids)):
            ok = (nir[k][..., 0] > 0) & (rgb[k].max(-1) > 0) & (colour[k].max(-1) == 0); colour[k][ok] = rgb[k][ok]
            g, r = green[k][..., 0].astype(float), nir[k][..., 0].astype(float); index = (g - r) / np.maximum(g + r, 1); wet[k][ok] = np.clip(128 + index * 400, 0, 255)[ok]
        print(scene)
    for k, c, w in zip(levels, colour, wet):
        Image.fromarray(c).save(os.path.join(RAW, f"{code}-sat{k}.jpg"), quality=95); Image.fromarray(w).save(os.path.join(RAW, f"{code}-wet{k}.png")); print(k, c.mean((0, 1)), (c.max(-1) == 0).mean())
elif what == "airport":  # OpenStreetMap: airfield areas, roads, water
    w, s, e, n = f.bbox(*LEVELS[code][2][:3]); W, S, E, N = f.bbox(*LEVELS[code][1][:3])
    parts = [f'way({s},{w},{n},{e})[aeroway];relation({s},{w},{n},{e})[aeroway];way({s},{w},{n},{e})[natural=water];',
      f'way({s},{w},{n},{e})[highway~"motorway|trunk|primary|secondary|tertiary|service|residential|unclassified"];',
      f'way({S},{W},{N},{E})[highway~"motorway|trunk|primary"];nwr({S},{W},{N},{E})[man_made~"tower|chimney|storage_tank|pier|bridge"];']
    found = []
    for part in parts:
        for host in ("overpass-api.de", "overpass.kumi.systems", "overpass.private.coffee") * 2:
            try: found += json.loads(urllib.request.urlopen(urllib.request.Request(f"https://{host}/api/interpreter", data=urllib.parse.urlencode({"data": f"[out:json][timeout:60];({part});out tags geom;"}).encode(), headers=AGENT), timeout=70).read())["elements"]; break
            except Exception as err: print(host, str(err)[:80])
        else: sys.exit("no answer")
    with open(os.path.join(RAW, f"{code}-osm.json"), "w") as o: json.dump(found, o)
    print(code, "osm", len(found))
elif what == "buildings":  # Overture Maps buildings (OpenStreetMap, Microsoft, Google, and others)
    import duckdb
    side = 34000 if code == "HND" else 22000; w, s, e, n = f.bbox(-side / 2 + 1000, -side / 2, side)
    listing = urllib.request.urlopen("https://overturemaps-us-west-2.s3.us-west-2.amazonaws.com/?prefix=release/&delimiter=/", timeout=30).read().decode()
    import re
    rel = sorted(re.findall(r"release/(20[^/]+)/", listing))[-1]; print("release", rel)
    db = duckdb.connect(); db.execute("install httpfs;load httpfs;install spatial;load spatial;set s3_region='us-west-2'")
    db.execute(f"""copy (select height, num_floors, class, geometry from read_parquet('s3://overturemaps-us-west-2/release/{rel}/theme=buildings/type=building/*', hive_partitioning=1)
      where bbox.xmin between {w} and {e} and bbox.ymin between {s} and {n}
        and (coalesce(height, num_floors * 3.4, 0) >= 24 or (bbox.xmax - bbox.xmin) * (bbox.ymax - bbox.ymin) * 1e10 > {900 if code == "HND" else 60}
          or (bbox.xmin between {f.start[0] - 0.05} and {f.start[0] + 0.05} and bbox.ymin between {f.start[1] - 0.05} and {f.start[1] + 0.06}))) to '{RAW}/{code}-buildings.parquet' (format parquet, compression zstd)""")
    print(db.execute(f"select count(*),count(height),count(num_floors) from '{RAW}/{code}-buildings.parquet' ").fetchall())
