"""הכנת נכסים לאפליקציה: מקטין, ממיר ל-WebP, ומחלץ מכל דף ספרייטים את 8 החפצים לאטלס מסודר.
שימוש: python3 prep_assets.py <תיקיית מקור> <web/public/assets> <עולם> [עולם...]   (רק העולמות שצוינו; השאר נשארים כמו שהם)
קלט: bg_<עולם>.jpg, sp_<עולם>.png (רשת 4×2 עם שקיפות), g_<עולם>.jpg, wood.jpg
פלט גם: ../../src/data/sprites.json – לכל חפץ: מיקום באטלס (u,v,w,h) ויחס רוחב/גובה."""
import json, os, sys
import numpy as np
from PIL import Image, ImageFilter

src, out = sys.argv[1], sys.argv[2]
WORLDS = sys.argv[3:]
CELL = 384  # תא באטלס (הסט הגבוה תופס CELL×2)


def seamless(im):
    """תופר את הקצוות: מיזוג עם גרסה מוזזת בחצי, כדי שלא יראו קו בין אריחים."""
    a = np.asarray(im.convert('RGB')).astype(float)
    n = a.shape[0]
    m = n // 10
    for axis in (0, 1):
        a = np.moveaxis(a, axis, 0)
        t = np.linspace(0, 1, m)[:, None, None]
        head = a[:m] * t + a[n - m:] * (1 - t)
        a = np.concatenate([head, a[m:n - m]], 0)
        a = np.moveaxis(a, 0, axis)
        # החיתוך מקצר ב-m פיקסלים; ההגדלה מחזירה לגודל
    return Image.fromarray(a.astype('uint8'))


def flatten(im, r=90):
    """מוריד כתמי בהירות גדולים שחוזרים על עצמם."""
    a = np.asarray(im).astype(float)
    b = np.asarray(im.filter(ImageFilter.GaussianBlur(r))).astype(float)
    return Image.fromarray(np.clip(a - (b - b.mean((0, 1))) * .8, 0, 255).astype('uint8'))


def soften(a, r):
    """טשטוש ריבועי מהיר (סכום מצטבר) למערך דו־ממדי."""
    for ax in (0, 1):
        p = np.pad(a, [(r + 1, r) if i == ax else (0, 0) for i in (0, 1)], mode='edge')
        c = np.cumsum(p, ax)
        n = c.shape[ax]
        a = (np.take(c, range(2 * r + 1, n), ax) - np.take(c, range(0, n - 2 * r - 1), ax)) / (2 * r + 1)
    return a


def bleed(im):
    """צובע פיקסלים שקופים בצבע השכנים, כדי שלא תהיה הילה בקצוות העלים."""
    a = np.asarray(im).astype(float)
    alpha = a[..., 3:4] / 255
    col = a[..., :3] * (alpha > .9)
    w = (alpha > .9).astype(float)
    for r in (2, 6, 20):
        chans = [soften(col[..., i], r) for i in range(3)]
        ww = soften(w[..., 0], r)[..., None]
        fill = np.stack(chans, -1) / np.maximum(ww, 1e-4)
        need = (w < .5) & (ww > .001)
        col = np.where(need, fill, col)
        w = np.where(need, 1., w)
    return Image.fromarray(np.dstack([np.clip(col, 0, 255), a[..., 3]]).astype('uint8'), 'RGBA')


dst = os.path.join(out, '../../src/data/sprites.json')
sprites = json.load(open(dst)) if os.path.exists(dst) else {}
for w in WORLDS:
    Image.open(f'{src}/bg_{w}.jpg').convert('RGB').resize((2048, 878), Image.LANCZOS).save(f'{out}/bg_{w}.webp', quality=80)
    g = seamless(flatten(Image.open(f'{src}/g_{w}.jpg').convert('RGB'))) if w != 'kitchen' else Image.open(f'{src}/g_{w}.jpg').convert('RGB')
    g.resize((768, 768), Image.LANCZOS).save(f'{out}/g_{w}.webp', quality=80)
    im = Image.open(f'{src}/sp_{w}.png').convert('RGBA')
    A = np.asarray(im)[..., 3] > 40
    rows = A.sum(1)
    n = A.shape[0]
    # השורה הריקה שמפרידה בין הגבוהים לנמוכים
    mid = range(int(n * .45), int(n * .75))
    cut = min(mid, key=lambda y: rows[max(0, y - 6):y + 6].sum())
    atlas = Image.new('RGBA', (CELL * 4, CELL * 3), (0, 0, 0, 0))
    items = []
    for r, (y0, y1) in enumerate([(0, cut), (cut, n)]):
        band = A[y0:y1]
        cols = band.sum(0)
        xs = [0]
        for k in (1, 2, 3):
            c = int(n * k / 4)
            rng = range(c - n // 14, c + n // 14)
            xs.append(min(rng, key=lambda x: (cols[max(0, x - 4):x + 4].sum(), abs(x - c))))
        xs.append(n)
        for k in range(4):
            sub = band[:, xs[k]:xs[k + 1]]
            yy, xx = np.where(sub)
            box = (xs[k] + xx.min(), y0 + yy.min(), xs[k] + xx.max() + 1, y0 + yy.max() + 1)
            cr = im.crop(tuple(int(v) for v in box))
            H = CELL * 2 if r == 0 else CELL
            pad = 10
            s = min((CELL - 2 * pad) / cr.width, (H - 2 * pad) / cr.height)
            cr = cr.resize((max(1, round(cr.width * s)), max(1, round(cr.height * s))), Image.LANCZOS)
            X = CELL * k + (CELL - cr.width) // 2
            Y = (0 if r == 0 else CELL * 2) + H - pad - cr.height
            atlas.paste(cr, (X, Y))
            W_, H_ = atlas.size
            items.append({'u': round(X / W_, 5), 'v': round(1 - (Y + cr.height) / H_, 5), 'w': round(cr.width / W_, 5),
                          'h': round(cr.height / H_, 5), 'ar': round(cr.width / cr.height, 4)})
    bleed(atlas).save(f'{out}/sp_{w}.webp', quality=84, exact=True, alpha_quality=90)
    sprites[w] = items
if os.path.exists(f'{src}/wood.jpg'):
    seamless(Image.open(f'{src}/wood.jpg')).resize((768, 768), Image.LANCZOS).save(f'{out}/wood.webp', quality=82)
os.makedirs(os.path.dirname(dst), exist_ok=True)
json.dump(sprites, open(dst, 'w'), indent=1)
