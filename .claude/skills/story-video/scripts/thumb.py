#!/usr/bin/env python3
"""תמונת שער ליוטיוב (1280×720) או לרילס (1080×1920): תמונה + כותרת קצרה ענקית עם קו מתאר + תגית צבעונית.

שימוש:
  python3 thumb.py <תמונה> <out.jpg> --title "THE THIRD ATTEMPT" [--tag "1958"] [--accent "#DA291C"] [--side left|right] [--vertical]

- הכותרת: 2–4 מילים, באותיות גדולות. מילה בין כוכביות (*SLUSH*) נצבעת בצבע ההדגשה.
- התמונה עצמה נוצרת ב-AI (Creative Claw) לפי SKILL.md – בלי טקסט בתוכה; הטקסט נוסף כאן (אחרת הוא יוצא משובש).
- עברית: עובד (Pillow עם raqm), כיוון לפי השפה.
"""
import argparse
import re
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont, features

FONT = Path(__file__).resolve().parents[1] / 'template' / 'public' / 'fonts' / 'Rubik.ttf'
RAQM = features.check('raqm')


def font(size, weight=900):
    f = ImageFont.truetype(str(FONT), size, layout_engine=ImageFont.Layout.RAQM if RAQM else ImageFont.Layout.BASIC)
    try:
        f.set_variation_by_axes([weight])
    except Exception:
        pass
    return f


def hex_rgb(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def cover(img, w, h):
    """חיתוך למילוי מלא (כמו object-fit: cover)."""
    r = max(w / img.width, h / img.height)
    img = img.resize((round(img.width * r), round(img.height * r)), Image.LANCZOS)
    x, y = (img.width - w) // 2, (img.height - h) // 2
    return img.crop((x, y, x + w, y + h))


def words_lines(words, f, maxw, draw):
    """שבירת שורות לפי רוחב."""
    lines, cur = [], []
    for w in words:
        test = ' '.join(x for x, _ in cur + [w])
        if cur and draw.textlength(test, font=f) > maxw:
            lines.append(cur)
            cur = [w]
        else:
            cur.append(w)
    if cur:
        lines.append(cur)
    return lines


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('image')
    ap.add_argument('out')
    ap.add_argument('--title', required=True)
    ap.add_argument('--tag')
    ap.add_argument('--accent', default='#DA291C')
    ap.add_argument('--side', choices=['left', 'right'], default='left')
    ap.add_argument('--vertical', action='store_true')
    a = ap.parse_args()
    W, H = (1080, 1920) if a.vertical else (1280, 720)
    acc = hex_rgb(a.accent)
    rtl = bool(re.search(r'[\u0590-\u05FF]', a.title))

    img = cover(Image.open(a.image).convert('RGB'), W, H)
    # החשכה בצד של הטקסט כדי שיהיה קריא
    shade = Image.new('L', (W, H), 0)
    sd = ImageDraw.Draw(shade)
    if a.vertical:
        for y in range(H):
            sd.line([(0, y), (W, y)], fill=int(200 * max(0, (y - H * 0.45) / (H * 0.55))))
    else:
        for x in range(W):
            t = x / W if a.side == 'right' else 1 - x / W
            sd.line([(x, 0), (x, H)], fill=int(210 * max(0, (t - 0.25) / 0.75)))
    img = Image.composite(Image.new('RGB', (W, H), (0, 0, 0)), img, shade)
    d = ImageDraw.Draw(img)

    # מילים: *מילה* = בצבע ההדגשה
    words = [(w.strip('*').upper(), w.startswith('*')) for w in a.title.split()]
    maxw = W * (0.86 if a.vertical else 0.56)
    size = 170 if a.vertical else 150
    while size > 50:
        f = font(size)
        lines = words_lines(words, f, maxw, d)
        if len(lines) <= 3 and all(d.textlength(' '.join(x for x, _ in ln), font=f) <= maxw for ln in lines):
            break
        size -= 6
    lh = int(size * 1.02)
    block = lh * len(lines)
    y = (H * 0.62 - block / 2) if a.vertical else (H - block) / 2
    stroke = max(6, size // 14)
    for ln in lines:
        text_w = d.textlength(' '.join(x for x, _ in ln), font=f)
        if a.vertical:
            x = (W - text_w) / 2
        else:
            x = 60 if a.side == 'left' else W - 60 - text_w
        order = list(reversed(ln)) if rtl and not RAQM else ln
        for w, hot in order:
            # צל רך מתחת
            d.text((x + 6, y + 8), w, font=f, fill=(0, 0, 0), stroke_width=stroke, stroke_fill=(0, 0, 0))
            d.text((x, y), w, font=f, fill=acc if hot else (255, 255, 255), stroke_width=stroke, stroke_fill=(0, 0, 0))
            x += d.textlength(w + ' ', font=f)
        y += lh

    if a.tag:
        tf = font(int(size * 0.42), 800)
        tw = d.textlength(a.tag, font=tf)
        pad = 18
        tx = (W - tw) / 2 - pad if a.vertical else (60 if a.side == 'left' else W - 60 - tw - 2 * pad)
        ty = (H * 0.62 - block / 2 - size * 0.75) if a.vertical else (H - block) / 2 - size * 0.62
        d.rectangle([tx + 8, ty + 8, tx + tw + 2 * pad + 8, ty + size * 0.5 + 8], fill=(0, 0, 0))
        d.rectangle([tx, ty, tx + tw + 2 * pad, ty + size * 0.5], fill=acc)
        d.text((tx + pad, ty + size * 0.03), a.tag, font=tf, fill=(255, 255, 255))

    img = img.filter(ImageFilter.UnsharpMask(radius=2, percent=60))
    img.save(a.out, quality=92)
    print(a.out)


if __name__ == '__main__':
    sys.exit(main())
