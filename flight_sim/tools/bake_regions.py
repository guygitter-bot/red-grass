# אופה את יעדי הטיסות באירופה (אתונה, רומא, ברצלונה): אותו פורמט כמו bake_terrain.py. הרצה: python3 bake_regions.py <תיקיית מטמון> ../web/public/world
import json, math, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "bake_terrain.py"), encoding="utf8").read().split("meta = {}")[0]
exec(src)  # fetch, px, pack
MZ_ = 110900
# id: מרכז האזור (חייב להיות זהה ל-REGIONS ב-web/src/lib/geo.js), והמסלול: רוחב, אורך, כיוון, אורך במטרים
R = {"athens": (37.95, 23.85, (37.9445, 23.9440, 36, 3800)), "rome": (41.86, 12.35, (41.8250, 12.2490, 163, 3900)), "barcelona": (41.35, 2.12, (41.2965, 2.0790, 66, 3350))}

def grid2(la0, lo0, R_, step, zoom, X0, Z0):
    mx = 111320 * math.cos(math.radians(la0))
    n = 2 * R_ // step + 1
    lon = lo0 + (np.arange(n) * step - R_) / mx
    lat = la0 - (np.arange(n) * step - R_) / MZ_
    X, _ = px(lat[0], lon, zoom); _, Y = px(lat, lon[0], zoom)
    tx0, tx1, ty0, ty1 = int(X[0] // 256), int(X[-1] // 256) + 1, int(Y[0] // 256), int(Y[-1] // 256) + 1
    ts = [(zoom, x, y) for y in range(ty0, ty1 + 1) for x in range(tx0, tx1 + 1)]
    with ThreadPoolExecutor(24) as ex: im = list(ex.map(fetch, ts))
    w = tx1 - tx0 + 1
    big = np.vstack([np.hstack(im[r * w:(r + 1) * w]) for r in range(ty1 - ty0 + 1)])
    big = ndi.gaussian_filter(big, 0.9)
    yy, xx = np.meshgrid(Y - ty0 * 256 - .5, X - tx0 * 256 - .5, indexing="ij")
    return ndi.map_coordinates(big, [yy, xx], order=1, mode="nearest"), lat, lon, mx

out_meta = {}
for k, (la0, lo0, (rla, rlo, hdg, ln)) in R.items():
    # מקום האזור בעולם: לפי קו האורך והרוחב האמיתיים, בקנה המידה של ישראל
    CX, CZ = (lo0 - LON0) * MX, -(la0 - LAT0) * MZ_
    parts = []
    for name, half, step, zoom in ((k, 40000, 160, 11), (k + "_c", 15000, 50, 12)):
        h, lat, lon, mx = grid2(la0, lo0, half, step, zoom, CX, CZ)
        if step == 50: h = ndi.gaussian_filter(h, 1.0)
        LA, LO = np.meshgrid(lat, lon, indexing="ij")
        # ים: שטחים נמוכים וגדולים (הים במקור הוא בדיוק 0). תעלות צרות וליד המסלול – יבשה
        low = ndi.binary_opening(h <= 0.25, iterations=2 if step == 160 else 5)
        lab, n = ndi.label(low)
        a = np.bincount(lab.ravel()); a[0] = 0
        edge = np.zeros(len(a), bool); edge[np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))] = True
        w = ((a * step * step > 1.2e7) & edge)[lab]  # רק מה שמגיע לקצה המפה: שטח נמוך סגור (כמו ליד פיומיצ׳ינו) הוא יבשה
        w = ndi.binary_dilation(w, iterations=2 if step == 160 else 5) & (h <= 0.6)
        t = math.radians(hdg)
        ex, nz = (LO - rlo) * mx, (LA - rla) * MZ_
        u, v = ex * math.sin(t) + nz * math.cos(t), ex * math.cos(t) - nz * math.sin(t)
        w &= ~((abs(u) < ln / 2 + 260) & (abs(v) < 420))
        cnt = np.bincount(ndi.label(w)[0].ravel()); w &= (cnt * step * step > 4e5)[ndi.label(w)[0]]
        h = np.where(w, 0, np.maximum(h, 0.8))
        parts.append(pack(name, h, w, np.zeros(h.shape, np.float32), step, CX - half, CZ - half))
        im = np.clip(h / max(1, np.percentile(h, 98)) * 190 + 50, 0, 255).astype(np.uint8); im = np.dstack([im] * 3); im[w] = [20, 60, 200]; im[(abs(u) < ln / 2) & (abs(v) < 60)] = [255, 0, 0]
        Image.fromarray(im).resize((600, 600)).save(f"{cache}/dbg_{name}.png")
    out_meta[k] = parts
json.dump(out_meta, open(f"{out}/regions.json", "w"))
