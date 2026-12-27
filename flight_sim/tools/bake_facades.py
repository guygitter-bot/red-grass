#!/usr/bin/env python3
"""אופה את חזיתות הבניינים: מציירים כל חזית כמפת גובה (מרפסות בולטות, חלונות שקועים), מעל טיח ובטון מצולמים (CC0),
ומחשבים ממנה הצללה עדינה. הרצה: bake_facades.py <תיקיית חומרים> <תיקיית פלט>
כל שכבה: 8 מפתחים (3.3 מ') על 8 קומות (3.1 מ'). פלט: fac_c.webp (צבע) ו-fac_h.webp (R גובה, G זכוכית, B ברק)."""
import sys
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from PIL import Image

SRC, OUT = sys.argv[1], sys.argv[2]
N = 2048
BW, FH = 3.3, 3.1
PX, PY = N / (8 * BW), N / (8 * FH)
HLO, HR = -0.5, 2.0  # טווח הגובה שנשמר


def noise(rs, fx, fy, p=1.0):
    """רעש שחוזר על עצמו; fx, fy = כמה הוא נמתח"""
    f = np.fft.rfft2(rs.standard_normal((N, N)).astype(np.float32))
    ky = np.fft.fftfreq(N)[:, None] * N
    kx = np.fft.rfftfreq(N)[None] * N
    k = np.sqrt((kx / fx) ** 2 + (ky / fy) ** 2)
    n = np.fft.irfft2(f * np.exp(-k * k * p), s=(N, N)).astype(np.float32)
    n = (n - n.mean()) / n.std()
    return np.clip(n * 0.22 + 0.5, 0, 1)


def photo(name, rep=1):
    im = Image.open(f'{SRC}/{name}.jpg').convert('RGB').resize((N // rep, N // rep), Image.LANCZOS)
    a = np.tile((np.asarray(im, np.float32) / 255) ** 2.2, (rep, rep, 1))
    return a / a.mean((0, 1))


class Wall:
    def __init__(s, seed, col, tex, rep=2, amp=1.0):
        s.rs = np.random.RandomState(seed)
        s.tex = photo(tex, rep) ** amp
        s.C = np.ones((N, N, 3), np.float32) * np.array(col, np.float32) * s.tex
        s.H = np.zeros((N, N), np.float32)
        s.G = np.zeros((N, N), np.float32)
        s.R = np.full((N, N), 0.1, np.float32)

    def sl(s, x0, y0, x1, y1):
        """מטרים -> פיקסלים; y מלמטה"""
        a, b = int(round(x0 * PX)), int(round(x1 * PX))
        c, d = int(round(N - y1 * PY)), int(round(N - y0 * PY))
        return slice(max(0, c), min(N, max(d, c + 1))), slice(max(0, a), min(N, max(b, a + 1)))

    def rect(s, x0, y0, x1, y1, h=None, col=None, glass=0.0, rough=0.1, tex=True, dh=None):
        q = s.sl(x0, y0, x1, y1)
        if h is not None:
            s.H[q] = h
        if dh is not None:
            s.H[q] += dh
        if col is not None:
            c = np.array(col, np.float32)
            s.C[q] = c * (s.tex[q] if tex else 1)
        s.G[q] = glass
        s.R[q] = rough
        return q

    def glass(s, x0, y0, x1, y1, h, frame=(0.62, 0.62, 0.6), panes=2, curtain=None):
        """חלון: מסגרת, שמשות, ופנים חדר עם וילון"""
        rs = s.rs
        f = 0.055
        s.rect(x0, y0, x1, y1, h + 0.04, frame, tex=False, rough=0.4)
        w = (x1 - x0 - f) / panes
        inside = rs.uniform(0.012, 0.05)
        cur = rs.rand() if curtain is None else curtain
        for k in range(panes):
            a, b = x0 + f + k * w, x0 + (k + 1) * w
            q = s.rect(a, y0 + f, b, y1 - f, h, (inside, inside * 1.12, inside * 1.2), 1, 0.95, tex=False)
            n = s.C[q].shape
            g = np.linspace(1.9, 0.6, n[0])[:, None, None]
            s.C[q] *= g
            if cur < 0.4 and rs.rand() < 0.75:
                # וילון בהיר עם קפלים
                part = rs.uniform(0.35, 1)
                q2 = s.sl(a, y0 + f, a + (b - a) * part, y1 - f) if rs.rand() < 0.5 else s.sl(b - (b - a) * part, y0 + f, b, y1 - f)
                m = s.C[q2].shape
                fold = 0.8 + 0.25 * np.sin(np.linspace(0, m[1] / 6, m[1]))[None, :, None]
                s.C[q2] = np.array([[(0.30, 0.28, 0.24), (0.36, 0.35, 0.33), (0.20, 0.17, 0.13)][rs.randint(3)]]) * fold

    def shutter(s, x0, y0, x1, y1, h, col, part=1.0):
        """תריס גלילה: שלבים אופקיים"""
        yb = y1 - (y1 - y0) * part
        q = s.rect(x0, yb, x1, y1, h, col, tex=False, rough=0.25)
        n = s.C[q].shape[0]
        st = (np.arange(n) / PY / 0.09) % 1
        s.C[q] *= (0.72 + 0.4 * st)[:, None, None]

    def ac(s, x, y, h=0.0):
        """מנוע מזגן עם גריל ורצועת לכלוך מתחתיו"""
        w, t = 0.85, 0.6
        s.rect(x, y, x + w, y + t, h + 0.36, (0.60, 0.60, 0.57), tex=False, rough=0.3)
        q = s.sl(x + 0.05, y + 0.05, x + 0.6, y + t - 0.05)
        a = np.zeros(s.H[q].shape)
        yy, xx = np.mgrid[0:a.shape[0], 0:a.shape[1]]
        r = np.hypot((yy / a.shape[0] - 0.5) * 2, (xx / a.shape[1] - 0.5) * 2)
        m = (r < 0.95)
        s.C[q][m] = (0.13 + 0.12 * ((r * 7) % 1 > 0.5))[m][:, None]
        s.streak(x + 0.1, y - s.rs.uniform(0.8, 2.4), x + w - 0.2, y, 0.45)

    def streak(s, x0, y0, x1, y1, k):
        """נזילה כהה שנחלשת כלפי מטה"""
        q = s.sl(x0, max(0, y0), x1, y1)
        a = s.C[q]
        if a.size == 0:
            return
        g = np.linspace(1, 0, a.shape[0])[:, None, None]
        v = np.clip(s.rs.uniform(0, 1.3, a.shape[1]), 0, 1)
        v = np.convolve(v, np.ones(9) / 9, 'same')[None, :, None]
        a *= 1 - 0.75 * k * g * v * (1 - s.G[q][:, :, None])

    def laundry(s, x0, x1, y, h):
        x = x0
        while x < x1 - 0.3:
            w = s.rs.uniform(0.25, 0.7)
            c = [(0.62, 0.62, 0.62), (0.10, 0.14, 0.30), (0.45, 0.10, 0.09), (0.12, 0.13, 0.14), (0.50, 0.44, 0.28), (0.16, 0.30, 0.34)][s.rs.randint(6)]
            s.rect(x, y - s.rs.uniform(0.4, 0.95), min(x + w, x1), y, h, c, tex=False)
            x += w + s.rs.uniform(0.02, 0.3)

    def finish(s, dirt=0.35):
        rs = s.rs
        big = noise(rs, 5, 4)
        run = noise(rs, 130, 5)
        fine = noise(rs, 60, 60)
        d = np.clip(1.12 - dirt * (0.7 * big + 0.9 * np.clip(run - 0.42, 0, 1) * 1.6 + 0.25 * fine), 0.3, 1.15)[:, :, None]
        g = s.G[:, :, None]
        s.C *= d * (1 - g) + g
        # הצללה מהגובה: כמה שמיים רואה כל נקודה
        H = s.H[::2, ::2]
        n = N // 2
        ppm = PX / 2
        occ = np.zeros_like(H)
        tot = 0
        for k in range(16):
            t = k / 16 * 2 * np.pi
            dx, dy = np.cos(t), np.sin(t)
            w = 0.55 + 0.75 * max(0, dy) + 0.2 * abs(dx)  # רוב האור מלמעלה
            hz = np.zeros_like(H)
            for dist in (0.05, 0.11, 0.2, 0.36, 0.62, 1.0, 1.6, 2.5):
                o = np.roll(H, (int(round(dist * ppm * dy)), int(round(-dist * ppm * dx))), (0, 1))
                hz = np.maximum(hz, (o - H) / dist)
            occ += w * (hz / np.sqrt(1 + hz * hz))
            tot += w
        ao = np.clip(1 - 1.12 * occ / tot, 0.05, 1) ** 1.25
        c = s.C.reshape(n, 2, n, 2, 3).mean((1, 3))
        g = s.G.reshape(n, 2, n, 2).mean((1, 3))
        c = c * (ao[:, :, None] * (1 - 0.35 * g[:, :, None]) + 0.35 * g[:, :, None])
        h = s.H.reshape(n, 2, n, 2).mean((1, 3))
        r = s.R.reshape(n, 2, n, 2).mean((1, 3))
        A = (np.clip(c, 0, 1) ** (1 / 2.2) * 255 + 0.5).astype(np.uint8)
        B = (np.clip(np.stack([(h - HLO) / HR, g, r], 2), 0, 1) * 255 + 0.5).astype(np.uint8)
        return A, B


SH = [(0.55, 0.54, 0.51), (0.62, 0.62, 0.60), (0.42, 0.38, 0.32), (0.30, 0.25, 0.19), (0.50, 0.50, 0.47)]


def cells():
    for f in range(8):
        for b in range(8):
            yield b, f, b * BW, f * FH


def bauhaus():
    """בית לבן ותיק: חלונות עם ארגז תריס, מרפסות עם מעקה בנוי"""
    w = Wall(1, (0.68, 0.665, 0.63), 'painted_plaster_wall')
    rs = w.rs
    for b, f, x, y in cells():
        if b in (2, 3, 6, 7):
            if b in (2, 6):
                X = x + 0.25
                W = 2 * BW - 0.5
                # הפתח: דלת הזזה כהה בפנים
                w.rect(X, y + 0.1, X + W, y + 2.75, -0.35, (0.30, 0.29, 0.27))
                if rs.rand() < 0.45:
                    # מרפסת שנסגרה בתריסים
                    c = SH[rs.randint(5)]
                    for k in range(4):
                        a = X + W * k / 4
                        if rs.rand() < 0.75:
                            w.shutter(a, y + 1.05, a + W / 4 - 0.05, y + 2.7, 1.0, c, rs.uniform(0.6, 1))
                        else:
                            w.glass(a, y + 1.05, a + W / 4 - 0.05, y + 2.7, 0.95, panes=1)
                else:
                    w.glass(X + 0.7, y + 0.2, X + W - 1.4, y + 2.45, -0.45, panes=3)
                    if rs.rand() < 0.5:
                        w.laundry(X + 0.3, X + rs.uniform(2, W), y + 1.6, 0.8)
                w.rect(X - 0.1, y - 0.08, X + W + 0.1, y + 1.02, 1.1, np.array([0.60, 0.59, 0.56]) * rs.uniform(0.85, 1.08))
                w.rect(X - 0.12, y + 0.98, X + W + 0.12, y + 1.06, 1.16, (0.66, 0.65, 0.62))
                w.rect(X - 0.12, y - 0.12, X + W + 0.12, y + 0.04, 1.14, (0.45, 0.44, 0.42))
                w.streak(X, y - 0.9, X + W, y - 0.1, 0.35)
            continue
        small = b in (0, 5) and rs.rand() < 0.5
        a0, a1 = (x + 1.15, x + 2.0) if small else (x + 0.75, x + 2.55)
        y0, y1 = y + (1.45 if small else 1.0), y + 2.35
        w.rect(a0 - 0.1, y0 - 0.12, a1 + 0.1, y0, 0.12, (0.52, 0.51, 0.48))
        w.glass(a0, y0, a1, y1, -0.22, panes=1 if small else 2)
        if not small:
            w.rect(a0 - 0.06, y1, a1 + 0.06, y1 + 0.3, 0.1, (0.57, 0.56, 0.53))
            if rs.rand() < 0.6:
                w.shutter(a0, y0, a1, y1, -0.1, SH[rs.randint(5)], rs.choice([1, 1, 0.5, 0.35, 0.7]))
        w.streak(a0 - 0.1, y0 - rs.uniform(0.5, 1.3), a1 + 0.1, y0 - 0.12, 0.38)
        if rs.rand() < 0.38:
            w.ac(x + rs.uniform(0.2, 2.1), y + 0.2)
    for x in (1 * BW, 5 * BW + 0.1):
        w.rect(x - 0.06, 0, x + 0.06, 8 * FH, 0.12, (0.50, 0.49, 0.46), rough=0.3)
    return w.finish(0.28)


def block():
    """שיכון: בטון ושפריץ, מרפסות סגורות בתריסים שונים, מזגנים וכביסה"""
    w = Wall(2, (0.57, 0.54, 0.48), 'rough_concrete', amp=0.6)
    rs = w.rs
    for b, f, x, y in cells():
        w.rect(x, y - 0.12, x + BW, y + 0.12, 0.06, (0.44, 0.42, 0.38))
        if b in (0, 3, 4, 7):
            # מרפסת שירות / סלון, בולטת
            x0, x1 = x + 0.12, x + BW - 0.12
            w.rect(x0, y - 0.1, x1, y + 2.85, 0.75, np.array([0.58, 0.55, 0.49]) * rs.uniform(0.85, 1.1))
            k = rs.rand()
            if k < 0.55:
                c = SH[rs.randint(5)]
                for j in range(2):
                    a = x0 + 0.12 + j * 1.42
                    w.rect(a, y + 1.05, a + 1.36, y + 2.55, 0.55, (0.1, 0.1, 0.1))
                    w.shutter(a, y + 1.05, a + 1.36, y + 2.55, 0.68, c, rs.choice([1, 1, 0.8, 0.5, 0.25]))
            elif k < 0.8:
                w.glass(x0 + 0.12, y + 1.05, x1 - 0.12, y + 2.55, 0.6, panes=4)
            else:
                w.rect(x0 + 0.1, y + 1.05, x1 - 0.1, y + 2.65, -0.3, (0.12, 0.115, 0.10))
                if rs.rand() < 0.7:
                    w.laundry(x0 + 0.2, x1 - 0.2, y + 1.9, 0.72)
            w.streak(x0, y + 0.0, x1, y + 1.0, 0.3)
        elif b in (1, 6):
            w.rect(x + 0.7, y + 0.85, x + 2.6, y + 0.97, 0.12, (0.46, 0.44, 0.40))
            w.glass(x + 0.75, y + 0.97, x + 2.55, y + 2.3, -0.2)
            if rs.rand() < 0.65:
                w.shutter(x + 0.75, y + 0.97, x + 2.55, y + 2.3, -0.08, SH[rs.randint(5)], rs.choice([1, 1, 0.6, 0.4]))
            if rs.rand() < 0.5:
                w.ac(x + rs.uniform(0.2, 2.1), y + 0.18)
            w.streak(x + 0.7, y - 0.4, x + 2.6, y + 0.85, 0.42)
        else:
            w.glass(x + 1.2, y + 1.35, x + 2.1, y + 2.25, -0.2, panes=1)
            w.streak(x + 1.1, y + 0.1, x + 2.2, y + 1.35, 0.4)
            if rs.rand() < 0.6:
                w.ac(x + rs.uniform(0.1, 1.2), y + rs.uniform(0.2, 0.6))
    for x in (2 * BW + 0.4, 5 * BW + 2.8):
        w.rect(x, 0, x + 0.13, 8 * FH, 0.14, (0.36, 0.35, 0.33), rough=0.3)
    return w.finish(0.40)


def modern():
    """בניין מגורים חדש: אבן בהירה, מרפסות עם מעקה זכוכית"""
    w = Wall(3, (0.58, 0.55, 0.49), 'concrete_wall_008')
    rs = w.rs
    for b, f, x, y in cells():
        for j in range(4):
            w.rect(x, y + j * FH / 4, x + BW, y + j * FH / 4 + 0.018, -0.02, (0.34, 0.32, 0.28))
        for j in range(3):
            w.rect(x + j * 1.1, y, x + j * 1.1 + 0.015, y + FH, -0.02, (0.36, 0.34, 0.30))
    for b, f, x, y in cells():
        if b in (0, 4):
            X, W = x + 0.1, 2 * BW - 0.2
            w.rect(X, y + 0.1, X + W, y + 2.85, -0.45, (0.42, 0.40, 0.36))
            w.glass(X + 0.4, y + 0.15, X + W - 0.5, y + 2.6, -0.5, (0.10, 0.10, 0.105), panes=4)
            w.rect(X, y - 0.22, X + W, y + 0.1, 1.4, (0.62, 0.61, 0.58))
            q = w.sl(X, y + 0.1, X + W, y + 1.1)
            # מעקה זכוכית חצי שקוף
            w.C[q] = w.C[q] * 0.55 + np.array([0.10, 0.13, 0.135])
            w.G[q] = 0.6
            w.R[q] = 0.85
            w.H[q] = 1.36
            w.rect(X, y + 1.08, X + W, y + 1.13, 1.42, (0.45, 0.45, 0.45), tex=False, rough=0.7)
            if rs.rand() < 0.5:
                p = X + rs.uniform(0.3, W - 1.2)
                w.rect(p, y + 1.13, p + rs.uniform(0.5, 1), y + rs.uniform(1.4, 1.9), 1.0, (0.05, 0.09, 0.03), tex=False)
        elif b in (2, 6):
            w.glass(x + 0.45, y + 0.35, x + 2.85, y + 2.55, -0.25, (0.10, 0.10, 0.105), panes=2)
            if rs.rand() < 0.5:
                w.shutter(x + 0.45, y + 0.35, x + 2.85, y + 2.55, -0.15, (0.33, 0.32, 0.30), rs.choice([1, 0.5, 0.3]))
        elif b in (3, 7):
            w.glass(x + 1.1, y + 1.0, x + 2.2, y + 2.5, -0.25, (0.10, 0.10, 0.105), panes=1)
            q = w.rect(x + 0.1, y + 0.3, x + 0.9, y + 2.7, -0.12, (0.20, 0.19, 0.17), tex=False)
            n = w.C[q].shape[0]
            w.C[q] *= (0.5 + 0.8 * ((np.arange(n) / PY / 0.12) % 1 > 0.4))[:, None, None]
    return w.finish(0.18)


def stone():
    """אבן ירושלמית: נדבכים, חלונות גבוהים, סורגים"""
    w = Wall(4, (0.62, 0.53, 0.40), 'white_sandstone_bricks', 8, 0.8)
    rs = w.rs
    L = 0.31
    for r in range(80):
        off = rs.uniform(0, 0.6)
        x = -off
        while x < 8 * BW:
            l = rs.uniform(0.35, 0.8)
            q = w.sl(max(0, x), r * L, min(8 * BW, x + l), (r + 1) * L)
            w.C[q] *= rs.uniform(0.80, 1.14) * np.array([1, rs.uniform(0.97, 1.02), rs.uniform(0.92, 1.04)])
            w.H[q] = rs.uniform(-0.02, 0.02)
            w.rect(x, r * L, x + 0.02, (r + 1) * L, -0.03, (0.36, 0.30, 0.22))
            x += l
        w.rect(0, r * L, 8 * BW, r * L + 0.02, -0.03, (0.36, 0.30, 0.22))
    for b, f, x, y in cells():
        if b in (3, 7) and rs.rand() < 0.8:
            w.rect(x + 0.3, y + 0.15, x + 3.0, y + 2.6, -0.35, (0.40, 0.34, 0.26))
            w.glass(x + 0.7, y + 0.15, x + 2.6, y + 2.4, -0.4, panes=2)
            w.rect(x + 0.1, y - 0.15, x + 3.2, y + 0.1, 1.1, (0.58, 0.50, 0.38))
            for k in range(26):
                a = x + 0.12 + k * 0.119
                w.rect(a, y + 0.1, a + 0.03, y + 1.05, 1.05, (0.05, 0.05, 0.05), tex=False)
            w.rect(x + 0.1, y + 1.03, x + 3.2, y + 1.09, 1.08, (0.06, 0.06, 0.06), tex=False)
            continue
        two = rs.rand() < 0.4
        for a in ([x + 0.45, x + 1.95] if two else [x + 1.0]):
            ww = 0.9 if two else 1.3
            w.rect(a - 0.14, y + 0.72, a + ww + 0.14, y + 2.55, 0.05, (0.66, 0.57, 0.44))
            w.rect(a - 0.16, y + 0.72, a + ww + 0.16, y + 0.86, 0.14, (0.60, 0.52, 0.40))
            w.glass(a, y + 0.86, a + ww, y + 2.4, -0.25, (0.55, 0.55, 0.52), panes=1 if two else 2)
            if rs.rand() < 0.45:
                w.shutter(a, y + 0.86, a + ww, y + 2.4, -0.12, SH[rs.randint(5)], rs.choice([1, 0.6, 0.4]))
            w.streak(a - 0.1, y - 0.2, a + ww + 0.1, y + 0.72, 0.28)
        if rs.rand() < 0.16:
            w.ac(x + 2.2, y + 0.15)
    return w.finish(0.34)


def office():
    """משרדים: פסי חלונות בין רצועות בטון"""
    w = Wall(5, (0.52, 0.51, 0.485), 'concrete_wall_008')
    rs = w.rs
    for b, f, x, y in cells():
        w.rect(x, y, x + BW, y + 0.95, 0.18, np.array([0.53, 0.52, 0.49]) * rs.uniform(0.93, 1.05))
        w.rect(x, y, x + 0.02, y + 0.95, 0.12, (0.25, 0.25, 0.24))
        w.rect(x, y + 0.95, x + BW, y + 1.02, 0.24, (0.58, 0.57, 0.54))
        w.glass(x, y + 1.02, x + BW, y + 2.85, -0.12, (0.20, 0.205, 0.21), panes=3, curtain=rs.uniform(0.25, 1))
        if rs.rand() < 0.35:
            w.shutter(x + 0.06, y + 1.05, x + BW - 0.06, y + 2.8, -0.1, (0.50, 0.50, 0.48), rs.uniform(0.2, 0.9))
        w.rect(x, y + 2.85, x + BW, y + FH, 0.18, (0.50, 0.49, 0.465))
        w.streak(x, y + 0.1, x + BW, y + 0.95, 0.2)
        if b % 2 == 0:
            w.rect(x - 0.02 if b else 0, y, x + 0.28, y + FH, 0.3, (0.56, 0.55, 0.52))
    return w.finish(0.34)


def curtain():
    """מגדל זכוכית: שמשות עם גוונים שונים, ורצועת תקרה"""
    w = Wall(6, (0.3, 0.3, 0.3), 'plastered_wall_04')
    rs = w.rs
    w.G[:] = 0
    for b, f, x, y in cells():
        for k in range(2):
            a = x + k * BW / 2
            t = rs.uniform(0.7, 1.3)
            base = np.array([0.065, 0.088, 0.105]) * t
            q = w.rect(a, y + 0.75, a + BW / 2, y + FH, 0, base, 1, 0.96, tex=False)
            n = w.C[q].shape[0]
            w.C[q] *= np.linspace(0.75, 1.35, n)[:, None, None]
            if rs.rand() < 0.3:
                d = rs.uniform(0.25, 1.0)
                q = w.rect(a + 0.05, y + FH - 2.3 * d, a + BW / 2 - 0.02, y + FH, 0, np.array([0.20, 0.215, 0.215]) * rs.uniform(0.7, 1.1), 0.8, 0.9, tex=False)
            if rs.rand() < 0.12:
                w.rect(a + 0.2, y + FH - 0.5, a + 1.3, y + FH - 0.42, 0, (0.7, 0.68, 0.6), 0.8, 0.9, tex=False)
            w.rect(a, y, a + BW / 2, y + 0.75, 0.0, np.array([0.105, 0.125, 0.14]) * rs.uniform(0.85, 1.12), 0.85, 0.85, tex=False)
            w.rect(a, y, a + 0.06, y + FH, 0.1, (0.26, 0.27, 0.28), tex=False, rough=0.6)
        w.rect(x, y + 0.73, x + BW, y + 0.78, 0.07, (0.24, 0.25, 0.26), tex=False, rough=0.6)
        w.rect(x, y - 0.03, x + BW, y + 0.05, 0.09, (0.26, 0.27, 0.28), tex=False, rough=0.6)
    return w.finish(0.08)


def azrieli():
    """סבכה לבנה של אלומיניום עם חלונות מרובעים"""
    w = Wall(7, (0.66, 0.67, 0.665), 'plastered_wall_04')
    rs = w.rs
    for b, f, x, y in cells():
        w.rect(x, y, x + 0.015, y + FH, 0.0, (0.35, 0.35, 0.35))
        w.rect(x, y + 0.02, x + BW, y + 0.035, 0.0, (0.35, 0.35, 0.35))
        w.rect(x + 0.42, y + 0.55, x + BW - 0.42, y + 2.75, -0.1, (0.52, 0.53, 0.53))
        w.glass(x + 0.5, y + 0.62, x + BW - 0.5, y + 2.68, -0.32, (0.42, 0.43, 0.44), panes=2, curtain=rs.uniform(0.2, 1))
        q = w.sl(x + 0.55, y + 0.68, x + BW - 0.55, y + 2.62)
        w.C[q] += np.array([0.03, 0.045, 0.055]) * rs.uniform(0.6, 1.4)
    return w.finish(0.16)


def shed():
    """מבנה תעשייה: פח גלי מוכתם ודלתות גדולות"""
    w = Wall(8, (0.45, 0.46, 0.45), 'plastered_wall_04')
    g = (np.arange(N) / PX / 0.33) % 1
    w.C *= (0.82 + 0.3 * np.sin(g * 6.283))[None, :, None]
    w.H += (0.03 * np.sin(g * 6.283))[None, :]
    rs = w.rs
    for b, f, x, y in cells():
        if f % 2 == 1:
            w.rect(x, y - 0.03, x + BW, y + 0.04, 0.05, (0.3, 0.3, 0.3))
        if f in (3, 7):
            w.glass(x + 0.1, y + 1.2, x + BW - 0.1, y + 2.2, -0.05, panes=3)
        w.streak(x, y, x + BW, y + FH, 0.25)
    return w.finish(0.6)


def street():
    """קומת קרקע, שמונה סוגים (שורה לכל סוג): חנויות, עמודים, לובי, חניה"""
    w = Wall(9, (0.50, 0.48, 0.44), 'rough_concrete')
    rs = w.rs
    signs = [(0.40, 0.04, 0.03), (0.03, 0.10, 0.30), (0.05, 0.22, 0.12), (0.62, 0.60, 0.55), (0.50, 0.33, 0.05), (0.04, 0.04, 0.045), (0.35, 0.36, 0.37)]
    for b, f, x, y in cells():
        if f in (0, 1, 2):
            c = signs[rs.randint(7)]
            w.glass(x + 0.15, y + 0.1, x + BW - 0.15, y + 2.15, -0.3, (0.15, 0.15, 0.15), panes=3, curtain=1)
            # מוצרים בחלון הראווה
            for k in range(9):
                a = x + 0.25 + rs.uniform(0, 2.5)
                z = y + rs.choice([0.2, 0.2, 0.75, 1.25])
                w.rect(a, z, a + rs.uniform(0.12, 0.4), z + rs.uniform(0.2, 0.5), -0.3, np.array([(0.30, 0.24, 0.16), (0.22, 0.22, 0.22), (0.20, 0.07, 0.05), (0.07, 0.11, 0.16)][rs.randint(4)]) * rs.uniform(0.4, 1), 0.7, 0.8, tex=False)
            w.rect(x + 0.2, y + 1.98, x + BW - 0.2, y + 2.06, -0.3, (0.8, 0.72, 0.5), 0.7, 0.8, tex=False)
            if rs.rand() < 0.25:
                w.shutter(x + 0.15, y + 0.1, x + BW - 0.15, y + 2.2, -0.12, (0.36, 0.36, 0.35), 1)
            w.rect(x + 0.05, y + 2.2, x + BW - 0.05, y + 2.85, 0.15, c, tex=False, rough=0.3)
            a = x + 0.4
            while a < x + BW - 0.7:
                l = rs.uniform(0.08, 0.2)
                w.rect(a, y + 2.38, a + l, y + 2.68, 0.2, (0.72, 0.72, 0.70) if sum(c) < 1.2 else (0.05, 0.05, 0.06), tex=False)
                a += l + 0.07
            if rs.rand() < 0.45:
                q = w.rect(x + 0.05, y + 1.95, x + BW - 0.05, y + 2.3, 1.3, c, tex=False)
                m = w.C[q].shape[1]
                w.C[q] *= (0.6 + 0.9 * ((np.arange(m) / PX / 0.5) % 1 > 0.5))[None, :, None]
        elif f in (3, 4, 5):
            # קומת עמודים עם מכוניות בצל
            w.rect(x, y, x + BW, y + 2.8, -0.5, (0.055, 0.052, 0.048))
            if rs.rand() < 0.6:
                cc = [(0.35, 0.35, 0.35), (0.05, 0.05, 0.055), (0.16, 0.17, 0.18), (0.18, 0.03, 0.03)][rs.randint(4)]
                w.rect(x + 0.7, y + 0.3, x + 2.7, y + 0.95, -0.42, cc, tex=False, rough=0.7)
                w.rect(x + 0.95, y + 0.95, x + 2.4, y + 1.45, -0.42, (0.02, 0.025, 0.03), tex=False, rough=0.9)
            w.rect(x, y, x + 0.4, y + FH, 0, (0.46, 0.44, 0.40))
            w.rect(x, y + 2.75, x + BW, y + FH, 0.05, (0.48, 0.46, 0.42))
        else:
            if b % 4 == 1:
                w.glass(x + 0.3, y + 0.1, x + BW - 0.3, y + 2.6, -0.4, (0.1, 0.1, 0.1), panes=2, curtain=1)
                w.rect(x - 0.2, y + 2.6, x + BW + 0.2, y + 2.8, 1.4, (0.5, 0.49, 0.46))
            elif b % 4 == 3:
                w.shutter(x + 0.3, y + 0.05, x + BW - 0.3, y + 2.4, -0.2, (0.33, 0.33, 0.32), 1)
            else:
                w.glass(x + 0.9, y + 1.0, x + 2.4, y + 2.3, -0.2)
                for k in range(12):
                    w.rect(x + 0.9 + k * 0.127, y + 1.0, x + 0.93 + k * 0.127, y + 2.3, 0.05, (0.3, 0.3, 0.3), tex=False)
                w.streak(x + 0.8, y, x + 2.5, y + 1, 0.4)
    return w.finish(0.5)


LAYERS = [bauhaus, block, modern, stone, office, curtain, azrieli, shed, street]


def run(i):
    return LAYERS[i]()


if __name__ == '__main__':
    with ProcessPoolExecutor(4) as ex:
        r = list(ex.map(run, range(len(LAYERS))))
    n = N // 2
    for k, (name, q) in enumerate((('fac_c', 82), ('fac_h', 86))):
        W = Image.new('RGB', (n * 3, n * 3))
        for i, a in enumerate(r):
            W.paste(Image.fromarray(a[k]), ((i % 3) * n, (i // 3) * n))
        W.save(f'{OUT}/{name}.webp', quality=q, method=4)
