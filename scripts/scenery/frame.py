"""Runway frame: x metres past the landing threshold, y metres to the right of the centreline."""
import csv, io, math, os, urllib.request
import numpy as np
from pyproj import CRS, Geod, Transformer

HERE = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.normpath(os.path.join(HERE, "../../work/geo/raw"))
OUT = os.path.normpath(os.path.join(HERE, "../../public/scenery"))
AGENT = {"User-Agent": "scenery-build/1.0"}
AIRPORTS = {"HND": ("RJTT", "34L", "16R"), "HAN": ("VVNB", "11R", "29L"), "DAD": ("VVDN", "35R", "17L")}
# Square map levels: [x0, y0, side in metres, pixels]. Each finer level replaces the middle of the one before.
LEVELS = {
    "HND": [(-36000, -36000, 72000, 4096), (-12500, -10240, 20480, 4096), (-2200, -2100, 6144, 4096)],
    "HAN": [(-36000, -36000, 72000, 4096), (-12500, -10240, 20480, 4096), (-1100, -2300, 6144, 4096)],
    "DAD": [(-36000, -36000, 72000, 4096), (-10000, -10240, 20480, 4096), (-1100, -2900, 6144, 4096)],
}


def fetch(url, name):
    path = os.path.join(RAW, name)
    if not os.path.exists(path):
        data = urllib.request.urlopen(urllib.request.Request(url, headers=AGENT), timeout=60).read()
        with open(path, "wb") as f: f.write(data)
    return path


# From the published threshold to the mapped start of the runway, metres forward and right
SHIFT = {"HND": (0, 0), "HAN": (100, 0), "DAD": (-156, 37)}


class Frame:
    def __init__(self, code):
        self.shift, self.aside = SHIFT[code]
        icao, end, _ = AIRPORTS[code]
        with open(fetch("https://davidmegginson.github.io/ourairports-data/runways.csv", "runways.csv"), encoding="utf8") as f:
            for r in csv.DictReader(f):
                if r["airport_ident"] != icao: continue
                a = (float(r["le_longitude_deg"] or 0), float(r["le_latitude_deg"] or 0)); b = (float(r["he_longitude_deg"] or 0), float(r["he_latitude_deg"] or 0))
                if r["le_ident"] == end: self.start, self.end = a, b
                elif r["he_ident"] == end: self.start, self.end = b, a
        az, _, self.length = Geod(ellps="WGS84").inv(*self.start, *self.end)
        self.heading = az % 360
        self.crs = CRS.from_proj4(f"+proj=aeqd +lat_0={self.start[1]} +lon_0={self.start[0]} +datum=WGS84")
        self.c, self.s = math.cos(math.radians(az)), math.sin(math.radians(az))
        self.fwd = Transformer.from_crs(4326, self.crs, always_xy=True); self.inv = Transformer.from_crs(self.crs, 4326, always_xy=True)

    def to_xy(self, lon, lat):
        e, n = self.fwd.transform(lon, lat); return n * self.c + e * self.s - self.shift, e * self.c - n * self.s - self.aside

    def to_lonlat(self, x, y):
        x = x + self.shift; y = y + self.aside
        return self.inv.transform(x * self.s + y * self.c, x * self.c - y * self.s)

    def grid(self, x0, y0, side, n):
        """lon/lat of pixel centres; row 0 is the far end (largest x), column 0 the left edge."""
        k = (np.arange(n) + 0.5) * side / n
        y, x = np.meshgrid(y0 + k, x0 + side - k); return self.to_lonlat(x, y)

    def bbox(self, x0, y0, side):
        lon, lat = self.grid(x0, y0, side, 32); return lon.min() - 0.01, lat.min() - 0.01, lon.max() + 0.01, lat.max() + 0.01
