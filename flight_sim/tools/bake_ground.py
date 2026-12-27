#!/usr/bin/env python3
"""אופה את חומרי הקרקע והעצים מצילומים (CC0: Poly Haven, ambientCG). הרצה: bake_ground.py <ph> <ac> <פלט>
det.webp: 12 שכבות, כל אחת צילום מחולק בממוצע שלו (כך הצבע נקבע בשיידר והפרטים מהצילום). leaf.webp: גושי עלים ועלי דקל עם שקיפות."""
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

PH, AC, OUT = sys.argv[1:4]
S = 512
rs = np.random.RandomState(3)
lin = lambda im: (np.asarray(im.convert('RGB'), np.float32) / 255) ** 2.2


def ac(n, k='Color'):
    return Image.open(f'{AC}/{n}_1K-JPG_{n}_1K-JPG_{k}.jpg')


def pnoise(n, f):
    a = np.fft.rfft2(rs.standard_normal((n, n)))
    k = np.hypot(np.fft.fftfreq(n)[:, None] * n, np.fft.rfftfreq(n)[None] * n)
    x = np.fft.irfft2(a * np.exp(-(k / f) ** 2), s=(n, n))
    return (x - x.mean()) / x.std()


def norm(a, k=1.0, sat=1.0, flat=0.0):
    """מחלק בממוצע; flat מוריד כתמים גדולים שמסגירים חזרה"""
    if flat:
        im = np.stack([np.fft.irfft2(np.fft.rfft2(a[:, :, c]) * np.exp(-(np.hypot(np.fft.fftfreq(S)[:, None] * S, np.fft.rfftfreq(S)[None] * S) / 2.2) ** 2), s=(S, S)) for c in range(3)], 2)
        a = a / (im * flat + im.mean((0, 1)) * (1 - flat))
    r = a / a.mean((0, 1))
    l = r.mean(2, keepdims=True)
    r = np.clip(l + (r - l) * sat, 0, 9) ** k
    return r / r.mean((0, 1))


def ph(n, **k):
    return norm(lin(Image.open(f'{PH}/{n}.jpg').resize((S, S), Image.LANCZOS)), **k)


def roof():
    """גג שטוח מלמעלה: יריעות זיפות מסוידות, תפרים, שלוליות יבשות וטלאים"""
    a = np.ones((S, S, 3), np.float32) * 0.6
    a *= norm(lin(Image.open(f'{PH}/rough_concrete.jpg').resize((S, S), Image.LANCZOS)), 0.45, 0.4, 0.8)
    y = np.arange(S)
    for i in range(12):
        c = int((i + 0.5) * S / 12)
        a[:, max(0, c - 2):c + 2] *= 0.72
        a[:, i * S // 12:(i + 1) * S // 12] *= rs.uniform(0.9, 1.08)
    for _ in range(16):
        x, z, w, h = rs.randint(0, S - 90), rs.randint(0, S - 90), rs.randint(20, 90), rs.randint(20, 90)
        a[z:z + h, x:x + w] *= rs.uniform(0.72, 1.2)
    n = pnoise(S, 5)
    m = pnoise(S, 22)
    a *= np.clip(1.0 - 0.22 * np.clip(n - 0.3, 0, 1.2) - 0.06 * m, 0.35, 1.3)[:, :, None]
    ring = np.exp(-((n - 0.45) / 0.07) ** 2)
    a *= (1 - 0.14 * ring)[:, :, None]
    return norm(a)


def canopy(leaf):
    """יער מלמעלה: צמרות צפופות"""
    n = 1024
    W = Image.new('RGB', (n, n), (9, 12, 6))
    for d in range(4):
        for _ in range(150):
            s = rs.randint(80, 170)
            t = leaf[rs.randint(3)].resize((s, s), Image.LANCZOS).rotate(rs.randint(360))
            k = (0.35, 0.6, 0.85, 1.1)[d] * rs.uniform(0.8, 1.2)
            c = t.convert('RGB').point(lambda v, k=k: min(255, int(v * k)))
            x, y = rs.randint(n), rs.randint(n)
            for ox in (0, -n):
                for oy in (0, -n):
                    W.paste(c, (x + ox, y + oy), t.getchannel('A'))
    return norm(lin(W.resize((S, S), Image.LANCZOS)), 0.9, 0.25)


def leaves(name):
    im = ac(name).convert('RGB').resize((1024, 1024))
    op = ac(name, 'Opacity').convert('L').resize((1024, 1024))
    from scipy import ndimage as nd
    lab, n = nd.label(np.asarray(op) > 128)
    out = []
    for q in nd.find_objects(lab):
        h, w = q[0].stop - q[0].start, q[1].stop - q[1].start
        if h * w < 9000:
            continue
        b = (q[1].start, q[0].start, q[1].stop, q[0].stop)
        l = im.crop(b).convert('RGBA')
        l.putalpha(op.crop(b))
        out.append(l)
    return out


def clump(L, seed, size=1024, n=1500, ls=46, tone=(1, 1, 1)):
    """גוש ענפים: הרבה עלים קטנים, הפנימיים כהים"""
    r = np.random.RandomState(seed)
    W = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    lobes = [(r.uniform(-0.5, 0.5), r.uniform(-0.42, 0.42), r.uniform(0.2, 0.42)) for _ in range(11)]
    for i in range(n):
        d = i / n
        cx, cy, cr = lobes[r.randint(len(lobes))]
        a, q = r.uniform(0, 6.283), np.sqrt(r.rand()) * cr
        x, y = cx + np.cos(a) * q, cy + np.sin(a) * q
        if np.hypot(x, y) > 0.82:
            continue
        l = L[r.randint(len(L))]
        s = ls * r.uniform(0.7, 1.35) / max(l.size)
        l = l.resize((max(4, int(l.width * s)), max(4, int(l.height * s * r.uniform(0.45, 1)))), Image.LANCZOS).rotate(r.randint(360), expand=True)
        k = (0.28 + 0.85 * d) * r.uniform(0.7, 1.25) * (1 - 0.3 * y)
        c = np.asarray(l, np.float32).copy()
        c[:, :, :3] = np.clip(c[:, :, :3] * k * np.array(tone), 0, 255)
        l = Image.fromarray(c.astype(np.uint8), 'RGBA')
        W.alpha_composite(l, (int(np.clip((x * 0.5 + 0.5) * size - l.width / 2, 0, size - l.width)), int(np.clip((y * 0.5 + 0.5) * size - l.height / 2, 0, size - l.height))))
    return W


def frond(size=1024):
    """כף דקל: ציר ועלעלים"""
    r = np.random.RandomState(8)
    W = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(W)
    for i in range(170):
        t = i / 170
        y = size * (0.97 - 0.92 * t)
        L = size * 0.44 * np.sin(np.pi * min(1, t * 0.9 + 0.12)) ** 0.7
        for s in (-1, 1):
            k = r.uniform(0.55, 1.15)
            c = (int(92 * k), int(104 * k), int(46 * k), 255)
            x1 = size / 2 + s * L * r.uniform(0.85, 1.05)
            y1 = y - L * 0.5
            d.polygon([(size / 2, y - 4), (size / 2, y + 4), (x1, y1)], fill=c)
    d.line([(size / 2, size * 0.98), (size / 2, size * 0.05)], fill=(120, 108, 62, 255), width=9)
    return W


if __name__ == '__main__':
    A, B = leaves('LeafSet024'), leaves('LeafSet002')
    cl = [clump(A, 1, tone=(0.62, 0.70, 0.55)), clump(A, 2, tone=(0.70, 0.74, 0.55)), clump(B, 3, n=1300, ls=62, tone=(0.66, 0.66, 0.62)), frond()]
    W = Image.new('RGBA', (1024, 1024))
    for i, c in enumerate(cl):
        c = c.resize((512, 512), Image.LANCZOS)
        # ממלאים את הצבע מתחת לשקוף כדי שלא יהיו שוליים שחורים
        a = np.asarray(c, np.float32).copy()
        m = a[:, :, 3:] / 255
        blur = [np.asarray(Image.fromarray(np.clip(a[:, :, k] * m[:, :, 0], 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(9)), np.float32) for k in range(3)]
        bm = np.asarray(Image.fromarray((m[:, :, 0] * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(9)), np.float32) / 255
        mean = (a[:, :, :3] * m).sum((0, 1)) / m.sum()
        fill = np.where(bm[:, :, None] > 0.04, np.stack(blur, 2) / np.maximum(bm, 0.04)[:, :, None], mean)
        a[:, :, :3] = a[:, :, :3] * m + fill * (1 - m)
        W.paste(Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), 'RGBA'), ((i % 2) * 512, (i // 2) * 512))
    W.save(f'{OUT}/leaf.webp', quality=80, exact=True, method=4)
    D = [
        ph('aerial_asphalt_01', sat=0.3, flat=0.7), ph('concrete_wall_008', k=1.6, sat=0.5, flat=0.8), ph('aerial_ground_rock', flat=0.7), ph('aerial_grass_rock', sat=0.3, flat=0.85),
        ph('sand_01', flat=0.7, sat=0.8), ph('dirt_aerial_03', flat=0.7), ph('aerial_rocks_02', sat=0.15, flat=0.6), ph('painted_plaster_wall', k=1.4),
        roof(), ph('roof_09', sat=0.8, flat=0.6), canopy(cl), norm(lin(ac('Grass004').resize((S, S), Image.LANCZOS)), 1, 0.4, 0.7)]
    W = Image.new('RGB', (S * 4, S * 3))
    for i, a in enumerate(D):
        W.paste(Image.fromarray((np.clip(a / 2.6, 0, 1) ** (1 / 2.2) * 255 + 0.5).astype(np.uint8)), ((i % 4) * S, (i // 4) * S))
    W.save(f'{OUT}/det.webp', quality=80, method=4)
