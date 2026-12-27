# אופה רעש תלת־ממדי שחוזר על עצמו לעננים: ערוץ 0 = צורה (Perlin-Worley), ערוץ 1 = פירוט (Worley). הרצה: python3 bake_noise.py ../web/public/world
import gzip, sys
import numpy as np
N = 64
rs = np.random.RandomState(7)
ax = (np.arange(N) + .5) / N
P = np.stack(np.meshgrid(ax, ax, ax, indexing="ij"), -1)

def worley(f):
    pts = rs.rand(f, f, f, 3)
    c = np.floor(P * f).astype(int); fr = P * f - c
    best = np.full((N, N, N), 9.)
    for i in (-1, 0, 1):
        for j in (-1, 0, 1):
            for k in (-1, 0, 1):
                o = np.array([i, j, k]); q = pts[(c[..., 0] + i) % f, (c[..., 1] + j) % f, (c[..., 2] + k) % f]
                best = np.minimum(best, ((q + o - fr) ** 2).sum(-1))
    return 1 - np.clip(np.sqrt(best), 0, 1)

def perlin(f):
    g = rs.normal(size=(f, f, f, 3)); g /= np.linalg.norm(g, axis=-1, keepdims=True)
    c = np.floor(P * f).astype(int); fr = P * f - c; u = fr ** 3 * (fr * (fr * 6 - 15) + 10); r = 0
    for i in (0, 1):
        for j in (0, 1):
            for k in (0, 1):
                d = fr - np.array([i, j, k]); q = g[(c[..., 0] + i) % f, (c[..., 1] + j) % f, (c[..., 2] + k) % f]
                w = (u[..., 0] if i else 1 - u[..., 0]) * (u[..., 1] if j else 1 - u[..., 1]) * (u[..., 2] if k else 1 - u[..., 2])
                r = r + w * (d * q).sum(-1)
    return r
norm = lambda a: (a - a.min()) / (a.max() - a.min())
per = norm(perlin(4) + .5 * perlin(8) + .25 * perlin(16))
wf = norm(worley(4) * .625 + worley(8) * .25 + worley(16) * .125)
shape = norm(per * .5 + wf * .5 + .25 * per * wf)
det = norm(worley(6) * .55 + worley(12) * .3 + worley(24) * .15)
out = np.stack([shape, det], -1)
raw = np.round(out * 255).astype(np.uint8)
d = np.diff(raw.astype(np.int16), axis=2, prepend=np.int16(0)).astype(np.uint8)
b = gzip.compress(d[..., 0].tobytes() + d[..., 1].tobytes(), 9, mtime=0)
open(sys.argv[1] + "/noise.bin", "wb").write(b); print(len(b) // 1024, "KB", np.percentile(shape, [5, 50, 95]), np.percentile(det, [5, 50, 95]))
