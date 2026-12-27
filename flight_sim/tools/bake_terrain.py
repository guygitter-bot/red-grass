# אופה את פני השטח של ישראל לקבצים קטנים: גובה (מטרים) + מרחק מהחוף (חיובי = יבשה, שלילי = מים).
# מקור: Terrain Tiles (AWS Open Data, קידוד terrarium). הרצה: python3 bake_terrain.py <תיקיית מטמון> ../web/public/world
import gzip, json, math, os, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

cache, out = sys.argv[1], sys.argv[2]
os.makedirs(cache, exist_ok=True); os.makedirs(out, exist_ok=True)
LAT0, LON0 = 31.6, 34.8            # חייב להיות זהה ל-web/src/lib/geo.js
MX, MZ = 111320 * math.cos(math.radians(LAT0)), 110900
URL = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{}/{}/{}.png"

def fetch(t):
    p = f"{cache}/{t[0]}_{t[1]}_{t[2]}.png"
    if not os.path.exists(p):
        for i in range(4):
            try:
                d = urllib.request.urlopen(URL.format(*t), timeout=30).read(); break
            except Exception:
                if i == 3: raise
        open(p, "wb").write(d)
    a = np.asarray(Image.open(p).convert("RGB")).astype(np.float32)
    return a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768

def px(lat, lon, z):
    n = 256 * 2 ** z
    return (lon + 180) / 360 * n, (1 - np.arcsinh(np.tan(np.radians(lat))) / math.pi) / 2 * n

def grid(x0, z0, nx, nz, step, zoom):
    lon = LON0 + (x0 + np.arange(nx) * step) / MX
    lat = LAT0 - (z0 + np.arange(nz) * step) / MZ
    X, _ = px(lat[0], lon, zoom); _, Y = px(lat, lon[0], zoom)
    tx0, tx1, ty0, ty1 = int(X[0] // 256), int(X[-1] // 256) + 1, int(Y[0] // 256), int(Y[-1] // 256) + 1
    ts = [(zoom, x, y) for y in range(ty0, ty1 + 1) for x in range(tx0, tx1 + 1)]
    with ThreadPoolExecutor(24) as ex: im = list(ex.map(fetch, ts))
    w = tx1 - tx0 + 1
    big = np.vstack([np.hstack(im[r * w:(r + 1) * w]) for r in range(ty1 - ty0 + 1)])
    big = ndi.gaussian_filter(big, 0.9)
    yy, xx = np.meshgrid(Y - ty0 * 256 - .5, X - tx0 * 256 - .5, indexing="ij")
    return ndi.map_coordinates(big, [yy, xx], order=1, mode="nearest"), lat, lon

def water(h, lat, lon, step):
    """מים: הים התיכון ומפרץ אילת לפי הצפה מהקצה, הכנרת וים המלח לפי מפלס. מחזיר מסכה ומפלס לכל נקודה"""
    LA, LO = np.meshgrid(lat, lon, indexing="ij")
    lab, _ = ndi.label(h <= 0.6)
    med = np.zeros(h.shape, bool)
    seed = ((LO < 34.05 + np.clip(LA - 31.2, 0, 3) * 0.33) & (LA > 31.35)) | ((abs(LO - 34.955) < 0.02) & (LA < 29.53)) | ((h < -4) & (LO < 35.12) & (LA > 31.3))
    if LO[0, 0] < 34.95 and LA.mean() > 31.6 and step < 100: seed[:, 0] = True   # כתם חוף: הקצה המערבי הוא ים
    for i in np.unique(lab[seed & (h <= 0.6)]):
        if i: med |= lab == i
    med &= ~((LO > 35.13) & (LA > 29.6) & (LA < 33.05))
    lvl = np.zeros(h.shape, np.float32)
    kin = (h <= -208.5) & (abs(LO - 35.59) < 0.075) & (LA > 32.70) & (LA < 32.90)
    dead = (h <= -411) & (LA > 31.30) & (LA < 31.79) & (LO > 35.36) & (LO < 35.62)
    pools = (h <= -390) & (LA > 31.05) & (LA <= 31.30) & (LO > 35.36) & (LO < 35.50)
    for m, l in ((kin, -210.0), (dead, -412.0), (pools, -392.0)):
        if m.any():
            la, n = ndi.label(m)
            m = la == (1 + np.argmax(ndi.sum(m, la, range(1, n + 1))))
            m = ndi.binary_fill_holes(m)
            med |= m; lvl[m] = l
    small = ndi.label(med)[0]
    cnt = np.bincount(small.ravel()); med &= (cnt * step * step > 4e5)[small]
    return med, lvl

def pack(name, h, w, lvl, step, x0, z0):
    d = ndi.distance_transform_edt(~w) * step - ndi.distance_transform_edt(w) * step
    d = ndi.gaussian_filter(d, 0.8) if step < 100 else d
    # יבשה ליד מים תמיד מעט מעל המפלס; מים – בדיוק במפלס
    idx = ndi.distance_transform_edt(~w, return_distances=False, return_indices=True) if w.any() else None
    if idx is not None:
        near = lvl[tuple(idx)]
        floor = near + np.clip(d * 0.03, 0, 2.5)
        h = np.where(w, lvl, np.where(d < 400, np.maximum(h, floor), h))
    H = np.round(h * 4).astype(np.int16)
    D = np.clip(np.round(d / 8), -127, 127).astype(np.int8)
    dh = np.diff(H, axis=1, prepend=np.int16(0)).astype("<i2")
    dh[1:, 0] = np.diff(H[:, 0])
    b = dh.tobytes(); lo, hi = b[0::2], b[1::2]
    raw = lo + hi + np.diff(D.astype(np.int16), axis=1, prepend=np.int16(0)).astype(np.uint8).tobytes()
    open(f"{out}/{name}.bin", "wb").write(gzip.compress(raw, 9, mtime=0))
    print(name, h.shape, os.path.getsize(f"{out}/{name}.bin") // 1024, "KB", "h", h.min(), h.max(), "water", round(float(w.mean()), 3))
    return {"id": name, "x0": x0, "z0": z0, "nx": h.shape[1], "nz": h.shape[0], "step": step}

meta = {}
S = 160
x0, x1 = (34.0 - LON0) * MX, (36.0 - LON0) * MX
z0, z1 = -(33.5 - LAT0) * MZ, -(29.35 - LAT0) * MZ
nx, nz = int((x1 - x0) / S), int((z1 - z0) / S)
h, lat, lon = grid(x0, z0, nx, nz, S, 11)
w, l = water(h, lat, lon, S)
meta["base"] = pack("base", h, w, l, S, x0, z0)
# מפה קטנה למסך הבחירה: גוון לפי מדבר / גובה / צל
gy, gx = np.gradient(h, S)
sh = np.clip(0.78 + (gx - gy) * 1.6, .35, 1.25)[..., None]
LA, LO = np.meshgrid(lat, lon, indexing="ij")
arid = np.clip((31.75 - LA) / .55, 0, 1); arid = np.maximum(arid, np.clip((-h - 60) / 200, 0, 1) * np.clip((32.5 - LA) / .4, 0, 1))
c = np.array([92, 112, 70])[None, None] * (1 - arid[..., None]) + np.array([188, 160, 118])[None, None] * arid[..., None]
c = c * sh
c[w] = [22, 60, 86]
Image.fromarray(np.clip(c, 0, 255).astype(np.uint8)).resize((nx // 2, nz // 2), Image.LANCZOS).save(f"{out}/map.webp", quality=82)
P = {"telaviv": (32.06, 34.82), "haifa": (32.81, 35.02), "jerusalem": (31.78, 35.21), "eilat": (29.60, 34.97),
     "beersheva": (31.25, 34.79), "netanya": (32.32, 34.87), "kinneret": (32.80, 35.57), "deadsea": (31.33, 35.38)}
R, S = 13000, 40
meta["patches"] = []
for k, (la, lo) in P.items():
    cx, cz = (lo - LON0) * MX, -(la - LAT0) * MZ
    n = 2 * R // S + 1
    h, lat, lon = grid(cx - R, cz - R, n, n, S, 13)
    h = ndi.gaussian_filter(h, 1.2)
    w, l = water(h, lat, lon, S)
    meta["patches"].append(pack(k, h, w, l, S, cx - R, cz - R))
    g = np.clip(h / max(1, h.max()) * 200 + 40, 0, 255); im = np.dstack([g, g, g]); im[w] = [20, 60, 200]
    Image.fromarray(im.astype(np.uint8)).save(f"{cache}/dbg_{k}.png")
json.dump(meta, open(f"{out}/world.json", "w"))
