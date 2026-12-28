"""אופה את הגרפיקה של המכונה: צילומי חפצים אמיתיים (מוזיאון המטרופוליטן, CC0) על לוחות אמייל, ומסגרת / אותיות / כפתור מזהב.
python3 casino/tools/bake_art.py <תיקייה עם cut/<מספר>.png ו-raw/<מספר>.jpg> casino/web/public/art      (צריך Pillow, numpy, scipy, fonttools+brotli)

מספרי החפצים = objectID באתר המוזיאון (metmuseum.org/art/collection/search/<מספר>).
התמונות: huggingface.co/datasets/metmuseum/openaccess (המאגר הרשמי). הגזירה מהרקע: BiRefNet_lite (MIT).
"""
import sys
from pathlib import Path

import numpy as np
from fontTools.ttLib import TTFont
from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFilter, ImageFont
from scipy import ndimage as nd

SRC, OUT = Path(sys.argv[1]), Path(sys.argv[2])
WEB = Path(__file__).resolve().parents[1] / 'web'
RUBIK = Path(__file__).resolve().parents[2] / '.claude/skills/video-tools/fonts/Rubik.ttf'
cinzel = TTFont(WEB / 'node_modules/@fontsource/cinzel/files/cinzel-latin-900-normal.woff2')
cinzel.flavor = None
cinzel.save(SRC / 'cinzel.ttf')
CINZEL = SRC / 'cinzel.ttf'

# סמל: (מספר החפץ, צבע הלוח, גודל החפץ בתוך הלוח, סיבוב)
SYMBOLS = {
    'mask': (545147, (150, 8, 22), .97, 0),       # מסכת הזהב של חתנפר – הג'וקר
    'scarab': (545530, (20, 40, 150), .84, 0),    # טבעת החרפושית של סית־התור־יונת – הבונוס
    'bird': (545376, (88, 16, 120), .95, 0),      # תליון ציפור מכונפת
    'collar': (547900, (130, 14, 70), .84, 0),    # ענק זהב ואבני חן
    'ram': (547771, (12, 84, 60), .84, 0),        # קמע ראש איל
    'crown': (547376, (16, 44, 120), .86, 0),     # צמיד נחשים
    'falcon': (547556, (150, 74, 6), .86, 0),     # הנץ הורוס
    'hippo': (544227, (120, 40, 10), .9, 0),      # ההיפופוטם הכחול
    'eye': (547767, (8, 78, 96), .8, 0),          # עין הורוס
    'ring': (549200, (74, 20, 98), .82, 0),       # טבעת החותם של תות ענח' אמון
    'chalice': (548339, (134, 60, 8), .86, 0),    # גביע לוטוס
}

# ---------- זהב: מסכה -> תבליט -> השתקפויות ----------
RAMP_AT = [0, .16, .3, .42, .52, .6, .7, .82, .92, 1]
RAMP = np.array([[38, 14, 2], [92, 44, 8], [170, 98, 20], [120, 62, 10], [214, 150, 44], [255, 240, 176],
                 [255, 206, 88], [226, 158, 40], [255, 236, 160], [255, 255, 238]], float)


def gold(mask, bevel, grain=.012, flat=.5):
    """mask: L. מחזיר תמונת זהב עם שוליים משופעים, לפי כיוון המשטח."""
    a = np.asarray(mask, float) / 255
    d = nd.distance_transform_edt(a > .5)
    t = np.clip(d / bevel, 0, 1)
    h = nd.gaussian_filter(np.sin(t * np.pi / 2) * bevel, max(.6, bevel * .1))
    gy, gx = np.gradient(h)
    n = 1 / np.sqrt(gx**2 + gy**2 + 1)
    yy = np.linspace(-.13, .13, a.shape[0])[:, None]
    xx = np.linspace(0, 9, a.shape[1])[None]
    up = (gy * .82 + gx * .4) * n                       # פונה לאור שלמעלה משמאל
    v = flat + up * .62 + yy + .035 * np.sin(xx + 6 * yy)
    v += nd.gaussian_filter(np.random.default_rng(1).normal(0, 1, a.shape), (.6, 3)) * grain
    rgb = np.stack([np.interp(np.clip(v, 0, 1), RAMP_AT, RAMP[:, c]) for c in range(3)], -1)
    return Image.fromarray(np.dstack([rgb, a * 255]).astype('uint8'), 'RGBA')


def shadow(img, blur, dy=0, alpha=.7, color=(0, 0, 0), grow=0):
    a = img.getchannel('A')
    if grow:
        a = a.filter(ImageFilter.MaxFilter(grow * 2 + 1))
    a = a.filter(ImageFilter.GaussianBlur(blur)).point(lambda v: min(255, int(v * alpha)))
    s = Image.new('RGBA', img.size, color + (0,))
    s.putalpha(ImageChops.offset(a, 0, dy))
    return s


def lettering(text, size, font=CINZEL, pad=None, weight=None, bevel=None, direction='ltr', trim=True):
    f = ImageFont.truetype(str(font), size)
    if weight:
        f.set_variation_by_axes([weight])
    pad = pad or size // 4
    x0, y0, x1, y1 = f.getbbox(text, direction=direction)
    m = Image.new('L', (x1 - x0 + 2 * pad, (y1 - y0 if trim else size) + 2 * pad))
    ImageDraw.Draw(m).text((pad - x0, pad - (y0 if trim else 0)), text, 255, f, direction=direction)
    g = gold(m, bevel or size / 11, flat=.56)
    edge = Image.new('RGBA', m.size, (58, 6, 4, 0))
    edge.putalpha(m.filter(ImageFilter.MaxFilter(max(3, size // 34 * 2 + 1))).filter(ImageFilter.GaussianBlur(1)))
    c = Image.new('RGBA', m.size)
    for layer in (shadow(edge, size / 14, size // 20, .9), edge, g):
        c.alpha_composite(layer)
    return c


def rounded(size, box, r, fill=255):
    m = Image.new('L', size)
    ImageDraw.Draw(m).rounded_rectangle(box, r, fill=fill)
    return m


def save(img, name, q=88):
    img.save(OUT / f'{name}.webp', quality=q, method=6)


# ---------- סמלים ----------
TW, TH = 300, 320


def rays(cx, cy, n, w, h, soft):
    y, x = np.mgrid[0:h, 0:w]
    ang, r = np.arctan2(y - cy, x - cx), np.hypot(x - cx, y - cy)
    return (np.clip(np.cos(ang * n) * 2.5 + .3, 0, 1)) * np.clip(1 - r / soft, 0, 1)


def plate(color, special):
    s = (TW * 2, TH * 2)
    w, h = s
    y, x = np.mgrid[0:h, 0:w]
    r = np.hypot((x - w / 2) / w, (y - h * .42) / h)
    base = np.array(color, float)
    lum = np.clip(1.75 - r * 2.7, .16, 1.8)[..., None]
    rgb = base * lum + np.array([255, 190, 90]) * (np.clip(.42 - r, 0, 1)[..., None] * .5)
    ray = rays(w / 2, h * .45, 9 if not special else 12, w, h, w * .8)[..., None]
    rgb += ray * (np.array([255, 190, 70]) * (.55 if special else .13))
    p = Image.fromarray(np.clip(rgb, 0, 255).astype('uint8')).convert('RGBA')
    inner = rounded(s, (30, 30, w - 31, h - 31), 34)
    gloss = np.zeros((h, w))
    gloss[: h // 2] = np.linspace(60, 8, h // 2)[:, None]
    g = Image.new('RGBA', s, (255, 255, 255, 0))
    g.putalpha(ImageChops.multiply(Image.fromarray(gloss.astype('uint8')), inner))
    p.alpha_composite(g)
    p.putalpha(inner)
    ring = ImageChops.subtract(rounded(s, (12, 12, w - 13, h - 13), 46), rounded(s, (34, 34, w - 35, h - 35), 30))
    c = Image.new('RGBA', s)
    rim = gold(ring, 11)
    c.alpha_composite(shadow(rim, 8, 6, .8))
    c.alpha_composite(p)
    dark = Image.new('RGBA', s)
    dark.putalpha(ImageChops.multiply(shadow(rim, 12, 4, .9).getchannel('A'), inner))
    c.alpha_composite(dark)
    c.alpha_composite(rim)
    return c


for name, (oid, color, scale, rot) in SYMBOLS.items():
    special = name in ('mask', 'scarab')
    c = plate(color, special)
    o = Image.open(SRC / f'cut/{oid}.png')
    rgb, a = o.convert('RGB'), o.getchannel('A')
    # איזון בהירות אחיד לכל החפצים, ואז צבע וחדות
    arr = np.asarray(rgb, float)
    px = arr[np.asarray(a) > 200].mean(1)
    lo, hi = np.percentile(px, [1.5, 98.5])
    rgb = Image.fromarray(np.clip((arr - lo) / (hi - lo) * 246 + 5, 0, 255).astype('uint8'))
    rgb = ImageEnhance.Contrast(ImageEnhance.Color(rgb).enhance(.86 if name == 'scarab' else 1.35)).enhance(1.06)
    rgb.putalpha(a)
    if rot:
        rgb = rgb.rotate(rot, Image.BICUBIC, expand=True)
    label = name in ('mask', 'scarab')
    bw, bh = TW * 2 * scale - 40, TH * 2 * scale - (110 if label else 40)
    k = min(bw / rgb.width, bh / rgb.height)
    rgb = rgb.resize((int(rgb.width * k), int(rgb.height * k)), Image.LANCZOS).filter(ImageFilter.UnsharpMask(2, 70, 2))
    layer = Image.new('RGBA', c.size)
    layer.paste(rgb, ((c.width - rgb.width) // 2, (c.height - (84 if label else 0) - rgb.height) // 2))
    c.alpha_composite(shadow(layer, 34, 0, .65, (255, 196, 90), 6))
    c.alpha_composite(shadow(layer, 12, 16, .95))
    c.alpha_composite(layer)
    if label:
        t = lettering('WILD' if name == 'mask' else 'BONUS', 132 if name == 'mask' else 112, bevel=10)
        c.alpha_composite(t, ((c.width - t.width) // 2, c.height - t.height - 2))
    c = c.resize((TW, TH), Image.LANCZOS)
    save(c, name)
    # גרסה מרוחה לזמן הסיבוב
    b = np.asarray(c.resize((150, 160)), float)
    pre = b[..., :3] * b[..., 3:] / 255
    al = nd.uniform_filter1d(b[..., 3], 34, 0, mode='wrap')
    pre = nd.uniform_filter1d(pre, 34, 0, mode='wrap') * 255 / np.maximum(al, 1)[..., None]
    save(Image.fromarray(np.dstack([np.clip(pre, 0, 255), al]).astype('uint8'), 'RGBA'), f'{name}-blur', 70)

# ---------- מסגרת המכונה + נורות ----------
FW, FH, B = 1600, 1074, 70
outer = rounded((FW, FH), (4, 4, FW - 5, FH - 5), 64)
hole = rounded((FW, FH), (B, B, FW - B - 1, FH - B - 1), 14)
channel = ImageChops.subtract(rounded((FW, FH), (24, 24, FW - 25, FH - 25), 46), rounded((FW, FH), (52, 52, FW - 53, FH - 53), 24))
body = ImageChops.subtract(ImageChops.subtract(outer, hole), channel)
frame = Image.new('RGBA', (FW, FH))
red = Image.new('RGBA', (FW, FH), (86, 4, 10, 255))
red.putalpha(ImageChops.subtract(outer, hole))
frame.alpha_composite(red)
bars = Image.new('L', (FW, FH))
rw = (FW - 2 * B) / 5
for i in range(1, 5):
    ImageDraw.Draw(bars).rectangle((B + rw * i - 6, B - 6, B + rw * i + 5, FH - B + 5), fill=255)
gb = gold(bars, 6)
frame.alpha_composite(shadow(gb, 9, 0, .8))
frame.alpha_composite(gb)
gf = gold(body, 13)
s = shadow(gf, 16, 8, 1)
frame.alpha_composite(s)
frame.alpha_composite(gf)
spots = []
nx, ny = 26, 17
for i in range(nx):
    spots += [(60 + (FW - 120) * i / (nx - 1), 38), (60 + (FW - 120) * i / (nx - 1), FH - 38)]
for i in range(1, ny):
    spots += [(38, 60 + (FH - 120) * i / ny), (FW - 38, 60 + (FH - 120) * i / ny)]


def bulbs(which, lit):
    m = Image.new('RGBA', (FW, FH))
    d = ImageDraw.Draw(m)
    for i, (x, y) in enumerate(spots):
        if which is not None and (i // 2) % 2 != which:
            continue
        r = 9
        d.ellipse((x - r, y - r, x + r, y + r), fill=(255, 226, 140, 255) if lit else (120, 70, 20, 255))
        d.ellipse((x - 5, y - 6, x + 3, y + 1), fill=(255, 255, 240, 255) if lit else (190, 130, 60, 255))
    if lit:
        g = shadow(m, 14, 0, 1, (255, 170, 40), 7)
        g.alpha_composite(shadow(m, 5, 0, 1, (255, 200, 90), 2))
        g.alpha_composite(m)
        return g
    return m


frame.alpha_composite(bulbs(None, False))
save(frame, 'frame', 90)
save(bulbs(0, True).resize((800, 537), Image.LANCZOS), 'bulbs-a', 80)
save(bulbs(1, True).resize((800, 537), Image.LANCZOS), 'bulbs-b', 80)

# ---------- כפתור הסיבוב ----------
S = 420
y, x = np.mgrid[0:S, 0:S]
r = np.hypot(x - S / 2, y - S / 2)
disc = lambda R: Image.fromarray((np.clip(R - r + .5, 0, 1) * 255).astype('uint8'))
for name, col in (('spin', (206, 12, 22)), ('stop', (190, 104, 0))):
    b = Image.new('RGBA', (S, S))
    ring = gold(ImageChops.subtract(disc(196), disc(150)), 20)
    b.alpha_composite(shadow(ring, 10, 7, .9))
    dome = np.clip(1.25 - np.hypot((x - S / 2) / 170, (y - S * .4) / 190) * .85, .22, 1.3)[..., None]
    rgb = np.array(col) * dome + 255 * (np.clip(1 - np.hypot((x - S / 2) / 118, (y - S * .27) / 52), 0, 1)[..., None] ** .8) * .5
    core = Image.fromarray(np.clip(rgb, 0, 255).astype('uint8')).convert('RGBA')
    core.putalpha(disc(153))
    b.alpha_composite(core)
    b.alpha_composite(ring)
    save(b.resize((300, 300), Image.LANCZOS), f'btn-{name}')

# ---------- מטבע, כותרות, ספרות ----------
coin = Image.open(SRC / 'cut/39385.png')
coin = ImageEnhance.Color(ImageEnhance.Brightness(coin).enhance(1.25)).enhance(1.3)
save(coin.resize((160, 160), Image.LANCZOS), 'coin')
for name, text, size in (('logo', "Nefer's Gold", 230), ('casino', 'Play Money Palace', 200), ('big', 'BIG WIN', 210),
                         ('huge', 'HUGE WIN', 210), ('legend', 'EPIC WIN', 210), ('free', 'FREE SPINS', 210)):
    save(lettering(text, size), name)
for ch in '0123456789,':
    save(lettering(ch, 170, RUBIK, pad=14, weight=900, bevel=13, trim=False), 'n-' + ('c' if ch == ',' else ch), 84)

# ---------- דמויות גדולות: המסכה מעל המכונה, פסלון הזהב של אמון (544874) בצדדים ----------
for name, oid, h in (('queen', 545147, 520), ('statue', 544874, 900)):
    o = Image.open(SRC / f'cut/{oid}.png')
    o = o.resize((o.width * h // o.height, h), Image.LANCZOS)
    a = o.getchannel('A')
    o = ImageEnhance.Contrast(ImageEnhance.Color(o.convert('RGB')).enhance(1.25)).enhance(1.12)
    o.putalpha(a)
    save(o, name)

# ---------- רקע: תבליט אמיתי (מנתוחתפ השני, 548212) בתאורה חמה ----------
bg = Image.open(SRC / 'raw/548212.jpg').convert('RGB').crop((120, 120, 3900, 1420))
bg = bg.resize((1920, 660), Image.LANCZOS)
wall = Image.new('RGB', (1920, 1200))
wall.paste(bg, (0, 0))
wall.paste(bg.transpose(Image.FLIP_LEFT_RIGHT), (0, 600))
a = np.asarray(ImageEnhance.Color(wall).enhance(.5).filter(ImageFilter.GaussianBlur(2.2)), float)
y, x = np.mgrid[0:1200, 0:1920]
light = .13 + .75 * np.exp(-(((x - 960) / 700) ** 2 + ((y - 120) / 420) ** 2)) + .22 * np.exp(-(((x - 960) / 1100) ** 2 + ((y - 1200) / 260) ** 2))
a = a * light[..., None] * np.array([1.0, .62, .34])
save(Image.fromarray(np.clip(a, 0, 255).astype('uint8')), 'wall', 72)
print(sum(f.stat().st_size for f in OUT.glob('*.webp')) // 1024, 'KB')
