#!/usr/bin/env python3
"""אפקטים לסרטון "מדבר למצלמה": גוזרים את הדמות מהרקע בכל פריים, ומציירים את האפקט מאחוריה (או סביבה).

שימוש:
  python3 effects.py CLIP.mp4 --effect reel-fan [--reels a.jpg b.jpg ...] [--text "..."] [--start 0 --end 3]
  python3 effects.py CLIP.mp4 --effect orbit --preview 1.5     # פריים אחד לדוגמה (PNG) לפני רינדור מלא

האפקטים (שמות): reel-fan, frame-break, headline-wall, envelope-tumble, glass-type, couch-wall,
ui-world, paper-cut, orbit, ferris-wheel. הפלט: 1080x1920, yuv420p, עם הסאונד המקורי.
הגזירה: מודל selfie multiclass של MediaPipe דרך ai-edge-litert (רץ במחשב, בלי לשלוח את הסרטון לשום מקום).
"""
import argparse, math, os, random, subprocess, sys, urllib.request
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "video-tools"))
from lib import FONT, _font, is_rtl, out_path, probe, ENC, AUDIO_ENC  # noqa: E402

W, H = 1080, 1920
MODEL_URL = ("https://storage.googleapis.com/mediapipe-models/image_segmenter/"
             "selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite")
MODEL = Path(os.environ.get("VIDEO_EFFECTS_CACHE", Path.home() / ".cache" / "video-effects")) / "selfie_multiclass_256x256.tflite"
SERIF = next((p for p in ["/usr/share/fonts/truetype/freefont/FreeSerifBold.ttf",
                          "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf"] if Path(p).exists()), None)
EFFECTS = {}


def effect(name):
    def reg(cls):
        EFFECTS[name] = cls
        return cls
    return reg


# ---------- עזרים: תזמון ותנועה ----------

def clamp(x, a=0.0, b=1.0):
    return max(a, min(b, x))


def ease_out(x):
    x = clamp(x)
    return 1 - (1 - x) ** 3


def ease_back(x, s=1.7):
    """נכנס עם "קפיצה" קטנה מעבר ליעד."""
    x = clamp(x) - 1
    return x * x * ((s + 1) * x + s) + 1


def font(size, weight=800):
    return _font(int(size), weight)


def serif(size):
    return ImageFont.truetype(SERIF, int(size), layout_engine=ImageFont.Layout.RAQM) if SERIF else font(size, 700)


def text(draw, xy, s, f, fill, anchor="mm", **kw):
    draw.text(xy, s, font=f, fill=fill, anchor=anchor, direction="rtl" if is_rtl(s) else "ltr", **kw)


def rounded(img, r):
    """פינות מעוגלות לתמונה (RGBA)."""
    img = img.convert("RGBA")
    m = Image.new("L", (img.width * 3, img.height * 3), 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, m.width - 1, m.height - 1), r * 3, fill=255)
    m = m.resize(img.size, Image.LANCZOS)
    a = np.minimum(np.asarray(img.getchannel("A")), np.asarray(m))
    img.putalpha(Image.fromarray(a))
    return img


def cover(img, w, h):
    """ממלא מלבן w*h (חיתוך מרכזי)."""
    img = img.convert("RGB")
    s = max(w / img.width, h / img.height)
    img = img.resize((max(w, round(img.width * s)), max(h, round(img.height * s))), Image.LANCZOS)
    x, y = (img.width - w) // 2, (img.height - h) // 2
    return img.crop((x, y, x + w, y + h))


def shadow(img, blur=14, alpha=110, off=(0, 10)):
    """צל רך מתחת לשכבה (מחזיר שכבה גדולה יותר עם הצל + השכבה)."""
    pad = blur * 3
    out = Image.new("RGBA", (img.width + 2 * pad, img.height + 2 * pad), (0, 0, 0, 0))
    a = img.getchannel("A").point(lambda v: v * alpha // 255)
    sh = Image.new("RGBA", img.size, (0, 0, 0, 255))
    sh.putalpha(a)
    out.alpha_composite(sh, (pad + off[0], pad + off[1]))
    out = out.filter(ImageFilter.GaussianBlur(blur))
    out.alpha_composite(img, (pad, pad))
    return out


def paste_center(layer, img, cx, cy, scale=1.0, angle=0.0, alpha=1.0):
    """מדביק תמונה על שכבה לפי מרכז, עם הגדלה, סיבוב (מעלות, נגד כיוון השעון) ושקיפות."""
    if scale <= 0.01 or alpha <= 0.01:
        return
    if scale != 1:
        img = img.resize((max(1, round(img.width * scale)), max(1, round(img.height * scale))), Image.BICUBIC)
    if angle:
        img = img.rotate(angle, Image.BICUBIC, expand=True)
    if alpha < 1:
        img = img.copy()
        img.putalpha(img.getchannel("A").point(lambda v: int(v * alpha)))
    x, y = round(cx - img.width / 2), round(cy - img.height / 2)
    _alpha_paste(layer, img, x, y)


def _alpha_paste(layer, img, x, y):
    """alpha_composite שמסתדר גם עם מיקום מחוץ למסגרת."""
    x, y = int(round(x)), int(round(y))
    x0, y0 = max(0, x), max(0, y)
    x1, y1 = min(layer.width, x + img.width), min(layer.height, y + img.height)
    if x1 <= x0 or y1 <= y0:
        return
    layer.alpha_composite(img.crop((x0 - x, y0 - y, x1 - x, y1 - y)), (x0, y0))


# ---------- גזירת הדמות ----------

class Matte:
    """מסכה של האדם בכל פריים (0..1), עם החלקה בין פריימים כדי שהקצוות לא ירצדו."""

    def __init__(self):
        if not MODEL.exists():
            MODEL.parent.mkdir(parents=True, exist_ok=True)
            print("מוריד את מודל הגזירה (פעם אחת)...", flush=True)
            urllib.request.urlretrieve(MODEL_URL, MODEL)
        try:
            from ai_edge_litert.interpreter import Interpreter
        except ImportError:
            sys.exit("חסר: pip install -q ai-edge-litert")
        self.it = Interpreter(model_path=str(MODEL), num_threads=os.cpu_count() or 2)
        self.it.allocate_tensors()
        self.inp = self.it.get_input_details()[0]["index"]
        self.outp = self.it.get_output_details()[0]["index"]
        self.prev = None

    def __call__(self, frame):
        small = np.asarray(Image.fromarray(frame).resize((256, 256), Image.BILINEAR), np.float32) / 255.0
        self.it.set_tensor(self.inp, small[None])
        self.it.invoke()
        bg = self.it.get_tensor(self.outp)[0, :, :, 0]  # קטגוריה 0 = רקע
        m = np.clip(1.0 - bg, 0, 1).astype(np.float32)
        if self.prev is not None and self.prev.shape == m.shape:
            m = 0.6 * m + 0.4 * self.prev
        self.prev = m
        img = Image.fromarray((m * 255).astype(np.uint8)).resize((W, H), Image.BILINEAR)
        img = img.filter(ImageFilter.GaussianBlur(1.5))
        a = np.asarray(img).astype(np.float32) / 255.0
        # קצה חד יותר (סיגמואיד סביב 0.5) – פחות "הילה" מסביב לדמות
        return np.clip((a - 0.5) * 2.2 + 0.5, 0, 1)


def anchors(mask):
    """נקודות עוגן מהמסכה: קודקוד הראש, מרכז אופקי של הראש, וגובה ראש משוער."""
    rows = np.where(mask.max(axis=1) > 0.5)[0]
    if not len(rows):
        return {"top": H * 0.2, "cx": W / 2, "head": H * 0.12, "found": False}
    top = int(rows[0])
    band = mask[top:top + int(H * 0.1)]
    cols = np.where(band.max(axis=0) > 0.5)[0]
    cx = float(cols.mean()) if len(cols) else W / 2
    width = float(cols.max() - cols.min()) if len(cols) else W * 0.2
    return {"top": float(top), "cx": cx, "head": max(H * 0.09, min(H * 0.16, width * 1.35)), "found": True}


# ---------- קלט: תמונות "רילים" ----------

def reel_images(args, n, clip):
    """צילומי מסך שצורפו; אם אין מספיק – פריימים מהסרטון עצמו (בפיזור לאורכו)."""
    imgs = [Image.open(p).convert("RGB") for p in (args.reels or [])]
    if len(imgs) < n:
        dur = max(0.5, probe(clip)["duration"])
        need = n - len(imgs)
        for i in range(need):
            t = dur * (i + 0.5) / need
            raw = subprocess.run(["ffmpeg", "-v", "error", "-ss", f"{t:.2f}", "-i", clip, "-frames:v", "1",
                                  "-vf", f"scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H}",
                                  "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], capture_output=True).stdout
            if len(raw) == W * H * 3:
                imgs.append(Image.frombytes("RGB", (W, H), raw))
        if not imgs:
            imgs = [Image.new("RGB", (W, H), (90, 90, 100))]
    return [imgs[i % len(imgs)] for i in range(n)]


def reel_card(img, w, border=5, radius=None):
    """כרטיס בצורת ריל (9:16) עם מסגרת לבנה ופינות מעוגלות."""
    h = round(w * 16 / 9)
    r = radius if radius is not None else max(6, w // 10)
    card = Image.new("RGBA", (w, h), (255, 255, 255, 255))
    card = rounded(card, r)
    inner = rounded(cover(img, w - 2 * border, h - 2 * border).convert("RGBA"), max(2, r - border))
    card.alpha_composite(inner, (border, border))
    return card


def phone(img, w):
    """טלפון: מסגרת שחורה, "אי" למעלה, והריל בתוכו."""
    h = round(w * 2.05)
    b = max(4, w // 22)
    body = rounded(Image.new("RGBA", (w, h), (20, 20, 24, 255)), w // 6)
    scr = rounded(cover(img, w - 2 * b, h - 2 * b).convert("RGBA"), w // 7)
    body.alpha_composite(scr, (b, b))
    d = ImageDraw.Draw(body)
    pw = w // 3
    d.rounded_rectangle(((w - pw) // 2, b + w // 18, (w + pw) // 2, b + w // 18 + w // 11), w // 22, fill=(10, 10, 12, 255))
    d.rounded_rectangle((1, 1, w - 2, h - 2), w // 6, outline=(70, 70, 78, 255), width=2)
    return body


# ---------- הרכבה ----------

def over(base, layer, keep=None):
    """שכבה (RGBA) מעל הבסיס; keep = מסכה (0..1) של מה שנשאר מלפנים (הדמות)."""
    la = np.asarray(layer).astype(np.float32)
    a = la[..., 3:4] / 255.0
    if keep is not None:
        a = a * (1.0 - keep[..., None])
    return base * (1 - a) + la[..., :3] * a


def fade(t, start, end, fin=0.0, fout=0.25):
    """שקיפות כללית של האפקט: מופיע בתחילת החלון ונעלם בסופו."""
    if t < start or t > end:
        return 0.0
    a = 1.0 if fin <= 0 else clamp((t - start) / fin)
    return min(a, clamp((end - t) / fout) if fout > 0 else 1.0)


class Effect:
    """בסיס: אפקט "מאחורי הדמות". כל אפקט מצייר שכבת RGBA בגודל המסך לפי הזמן (lt = שניות מתחילת האפקט)."""
    needs_reels = 0
    fade_in = 0.0

    def __init__(self, args, clip, anchor):
        self.args, self.clip, self.a = args, clip, anchor
        self.rng = random.Random(7)
        self.reels = reel_images(args, self.needs_reels, clip) if self.needs_reels else []
        self.setup()

    def setup(self):
        pass

    def layer(self, lt):
        raise NotImplementedError

    def render(self, frame, mask, lt, alpha):
        lay = self.layer(lt)
        if alpha < 1:
            lay.putalpha(lay.getchannel("A").point(lambda v: int(v * alpha)))
        return over(frame.astype(np.float32), lay, keep=mask)


# ---------- 1. מניפת רילים מעל הראש ----------

@effect("reel-fan")
class ReelFan(Effect):
    needs_reels = 9

    def setup(self):
        self.cards = [shadow(reel_card(im, 140, 5), 8, 90, (0, 6)) for im in self.reels]
        n = len(self.cards)
        self.angles = [-64 + 128 * i / (n - 1) for i in range(n)]
        self.order = sorted(range(n), key=lambda i: abs(self.angles[i]))  # מהאמצע החוצה
        self.px, self.py = self.a["cx"], self.a["top"] + self.a["head"] * 0.55
        self.r = self.a["head"] * 1.1 + 130

    def layer(self, lt):
        lay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        for k, i in enumerate(sorted(range(len(self.cards)), key=lambda i: -abs(self.angles[i]))):
            p = ease_back((lt - self.order.index(i) * 0.05) / 0.35, 1.2)
            if p <= 0:
                continue
            ang = self.angles[i] * p
            r = self.r * (0.35 + 0.65 * min(1, p))
            cx = self.px + r * math.sin(math.radians(ang))
            cy = self.py - r * math.cos(math.radians(ang))
            paste_center(lay, self.cards[i], cx, cy, 0.6 + 0.4 * min(1, p), -ang, clamp(p * 3))
        return lay


# ---------- 3. קיר כותרות מעיתון ----------

PAPERS = ["החדשות", "יומון הבוקר", "THE DAILY", "המבזק", "MORNING POST", "הכותרת"]


def clipping(headline, paper, w, rng):
    """גזיר עיתון: נייר בהיר, שם העיתון ותאריך בשורה העליונה, כותרת גדולה, קצוות לא ישרים."""
    rtl = is_rtl(headline)
    f = serif(44 if len(headline) < 40 else 36)
    meas = ImageDraw.Draw(Image.new("RGB", (4, 4)))
    words, lines, cur = headline.split(), [], ""
    for wd in words:
        t = (cur + " " + wd).strip()
        if meas.textlength(t, font=f, direction="rtl" if rtl else "ltr") <= w - 50 or not cur:
            cur = t
        else:
            lines.append(cur)
            cur = wd
    lines.append(cur)
    lh = int(f.size * 1.12)
    h = 70 + lh * len(lines) + 30
    img = Image.new("RGBA", (w, h), (243, 239, 226, 255))
    px = np.asarray(img).copy()
    noise = np.random.default_rng(rng.randint(0, 1 << 30)).integers(-10, 10, (h, w, 1))
    px[..., :3] = np.clip(px[..., :3].astype(int) + noise, 0, 255)
    img = Image.fromarray(px.astype(np.uint8))
    d = ImageDraw.Draw(img)
    small = serif(20)
    text(d, (24, 30), paper, small, (60, 60, 60, 255), "lm")
    text(d, (w - 24, 30), f"{rng.randint(1, 28)}.{rng.randint(1, 12)}.26", small, (90, 90, 90, 255), "rm")
    d.line((20, 50, w - 20, 50), fill=(70, 70, 70, 255), width=2)
    y = 66
    for ln in lines:
        text(d, (w - 26 if rtl else 26, y), ln, f, (22, 22, 22, 255), "ra" if rtl else "la")
        y += lh
    # קצוות קרועים: חותכים זיגזג קטן בשוליים
    m = Image.new("L", (w, h), 255)
    md = ImageDraw.Draw(m)
    for x in range(0, w, 6):
        md.rectangle((x, 0, x + 6, rng.randint(0, 4)), fill=0)
        md.rectangle((x, h - rng.randint(0, 5), x + 6, h), fill=0)
    img.putalpha(m)
    return shadow(img, 8, 100, (3, 6))


@effect("headline-wall")
class HeadlineWall(Effect):
    def setup(self):
        heads = [s.strip() for s in (self.args.text or "").split("/") if s.strip()] or [
            "הסרטון הזה שינה את כל הכללים", "כולם מדברים על זה", "הטרנד החדש שכבש את הרשת", "איך עושים את זה בעצמכם"]
        slots = [(0.2, 0.12), (0.8, 0.13), (0.5, 0.06), (0.17, 0.33), (0.83, 0.33), (0.5, 0.24)]
        n = min(len(heads), len(slots)) if len(heads) > 1 else 1
        if len(heads) <= 4:
            slots = [slots[i] for i in (0, 1, 3, 4)]
        self.items = []
        for i in range(min(len(heads), len(slots))):
            w = self.rng.choice([300, 330, 360, 390])
            img = clipping(heads[i], self.rng.choice(PAPERS), w, self.rng)
            sx, sy = slots[i]
            x = min(W - img.width / 2 + 30, max(img.width / 2 - 30, sx * W))
            self.items.append((img, x, sy * H + 100, self.rng.uniform(-6, 6), i * 0.35))

    def layer(self, lt):
        lay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        for img, x, y, ang, t0 in self.items:
            p = (lt - t0) / 0.22
            if p <= 0:
                continue
            paste_center(lay, img, x, y, 1.35 - 0.35 * ease_out(p), ang * (2 - ease_out(p)), clamp(p * 2))
        return lay


# ---------- 4. מעטפה נופלת ----------

@effect("envelope-tumble")
class Envelope(Effect):
    needs_reels = 5

    def setup(self):
        ew, eh = 400, 270
        self.ew, self.eh = ew, eh
        body = Image.new("RGBA", (ew, eh), (0, 0, 0, 0))
        d = ImageDraw.Draw(body)
        d.rounded_rectangle((0, 0, ew - 1, eh - 1), 14, fill=(196, 150, 98, 255))
        d.polygon([(0, eh), (ew / 2, eh * 0.45), (ew, eh)], fill=(181, 136, 86, 255))
        d.polygon([(0, 0), (ew * 0.5, eh * 0.55), (0, eh)], fill=(204, 160, 108, 255))
        d.polygon([(ew, 0), (ew * 0.5, eh * 0.55), (ew, eh)], fill=(204, 160, 108, 255))
        self.body = body
        self.cards = [shadow(reel_card(im, 130, 5), 6, 90, (0, 5)) for im in self.reels]
        self.cx, self.cy = self.a["cx"], max(eh / 2 + 40, self.a["top"] - eh / 2 - 60)
        self.targets = [(-300, -260, 18), (-140, -380, 8), (40, -420, -4), (200, -360, -12), (320, -240, -20)]

    def envelope(self, open_p):
        """המעטפה עם הדש: משולש שמתהפך מלמטה (סגור) למעלה (פתוח)."""
        ew, eh = self.ew, self.eh
        env = Image.new("RGBA", (ew, eh * 2), (0, 0, 0, 0))
        fh = eh * 0.58 * (1 - 2 * open_p)
        flap = [(0, eh / 2), (ew / 2, eh / 2 + fh), (ew, eh / 2)]
        d = ImageDraw.Draw(env)
        if fh <= 0:  # פתוח: הדש מאחור, מעל המעטפה
            d.polygon(flap, fill=(210, 168, 118, 255))
        env.alpha_composite(self.body, (0, eh // 2))
        if fh > 0:  # סגור: הדש מכסה את המעטפה
            ImageDraw.Draw(env).polygon(flap, fill=(170, 126, 78, 255))
        return env

    def layer(self, lt):
        lay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        fall = ease_out(lt / 0.8)
        y = -self.eh + (self.cy + self.eh) * fall
        ang = 540 * (1 - fall)
        op = clamp((lt - 0.8) / 0.3)
        # הרילים מאחורי המעטפה, מחליקים החוצה
        for i, (dx, dy, a) in enumerate(self.targets[:len(self.cards)]):
            p = ease_back((lt - 1.1 - i * 0.12) / 0.45, 1.1)
            if p > 0:
                paste_center(lay, self.cards[i], self.cx + dx * p, y + dy * p * 0.9 + 40 * (1 - p), 0.5 + 0.5 * min(1, p), a * p)
        env = self.envelope(op)
        paste_center(lay, shadow(env, 10, 90, (0, 8)), self.cx, y, 1.0, ang)
        return lay


# ---------- 5. אותיות זכוכית ענקיות ----------

@effect("glass-type")
class GlassType(Effect):
    def setup(self):
        word = (self.args.text or "WOW").strip()
        size = 300
        f = font(size, 900)
        meas = ImageDraw.Draw(Image.new("L", (4, 4)))
        d_ = "rtl" if is_rtl(word) else "ltr"
        tw = meas.textlength(word, font=f, direction=d_)
        size = int(size * min(1.0, 1000 / max(1, tw)))
        f = font(size, 900)
        tw = int(meas.textlength(word, font=f, direction=d_))
        pad = 40
        cw, ch = tw + 2 * pad, int(size * 1.35) + 2 * pad
        m = Image.new("L", (cw, ch), 0)
        ImageDraw.Draw(m).text((cw / 2, ch / 2), word, font=f, fill=255, anchor="mm", direction=d_,
                                stroke_width=max(3, size // 45), stroke_fill=255)
        m = m.filter(ImageFilter.GaussianBlur(1))
        A = np.asarray(m).astype(np.float32) / 255
        yy = np.linspace(0, 1, ch)[:, None]
        # גוף ורוד מבריק: בהיר למעלה, עמוק יותר למטה
        top, bot = np.array([255, 205, 228]), np.array([236, 120, 172])
        rgb = top * (1 - yy[..., None]) + bot * yy[..., None]
        rgb = np.broadcast_to(rgb, (ch, cw, 3)).copy()
        # "נפח": קצוות כהים יותר (ע"י טשטוש המסכה)
        inner = np.asarray(m.filter(ImageFilter.GaussianBlur(size / 14))).astype(np.float32) / 255
        rgb *= (0.78 + 0.22 * inner)[..., None]
        # ברק לבן למעלה: המסכה פחות עצמה מוזזת למטה
        sh = np.roll(A, size // 16, axis=0)
        gl = np.clip(A - sh, 0, 1)
        gl = np.asarray(Image.fromarray((gl * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(3))).astype(np.float32) / 255
        rgb = rgb * (1 - gl[..., None] * 0.9) + 255 * gl[..., None] * 0.9
        # שקיפות קלה של זכוכית
        alpha = A * 0.93
        img = Image.fromarray(np.dstack([np.clip(rgb, 0, 255), alpha * 255]).astype(np.uint8), "RGBA")
        # קו מתאר לבן
        ol = m.filter(ImageFilter.MaxFilter(7))
        out = Image.new("RGBA", (cw, ch), (255, 255, 255, 0))
        out.putalpha(ol)
        out.alpha_composite(img)
        self.img = shadow(out, 12, 70, (0, 10))
        self.y = max(self.img.height / 2 - 40, self.a["top"] - self.img.height * 0.12)

    def layer(self, lt):
        lay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        p = ease_back(lt / 0.45, 2.2)
        paste_center(lay, self.img, W / 2, self.y + 30 * (1 - min(1, p)), max(0.02, 0.4 + 0.6 * p), 0, clamp(lt / 0.15))
        return lay


# ---------- 6. קיר של רילים ----------

@effect("couch-wall")
class CouchWall(Effect):
    needs_reels = 12
    cols = 5

    def setup(self):
        g = 14
        w = (W - (self.cols + 1) * g) // self.cols
        h = round(w * 16 / 9)
        rows = math.ceil(H / (h + g)) + 1
        y0 = -((rows * (h + g) - H) // 2)
        self.tiles = []
        k = 0
        for r in range(rows):
            for c in range(self.cols):
                x = g + c * (w + g) + w / 2 + (w / 2 if r % 2 else 0) - (w / 4)
                self.tiles.append((x, y0 + r * (h + g) + h / 2, k % len(self.reels)))
                k += 1
        self.cards = [reel_card(im, w, 0, 14) for im in self.reels]
        order = list(range(len(self.tiles)))
        self.rng.shuffle(order)
        self.t0 = {i: n * (1.1 / len(order)) for n, i in enumerate(order)}

    def layer(self, lt):
        lay = Image.new("RGBA", (W, H), (18, 18, 22, int(255 * clamp(lt / 0.3) * 0.9)))
        for i, (x, y, k) in enumerate(self.tiles):
            p = ease_back((lt - self.t0[i]) / 0.25, 1.4)
            if p > 0:
                paste_center(lay, self.cards[k], x, y, max(0.05, min(1.05, p)), 0, clamp(p * 2))
        return lay


# ---------- 9. טלפונים במסלול ----------

@effect("orbit")
class Orbit(Effect):
    needs_reels = 4

    def setup(self):
        self.ph = [shadow(phone(im, 170), 10, 100, (0, 8)) for im in self.reels]
        self.cy = self.a["top"] + self.a["head"] * 2.5
        self.rx = 360

    def items(self, lt):
        out = []
        for i, img in enumerate(self.ph):
            th = lt * 2 * math.pi / 3.0 + i * 2 * math.pi / len(self.ph)
            z = math.sin(th)
            out.append((z, img, self.a["cx"] + self.rx * math.cos(th), self.cy + 40 * z, 0.6 + 0.35 * (z + 1) / 2))
        return sorted(out, key=lambda o: o[0])

    def render(self, frame, mask, lt, alpha):
        intro = ease_back(lt / 0.5, 1.2)
        back = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        front = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        for z, img, x, y, s in self.items(lt):
            paste_center(front if z > 0 else back, img, x, y, s * max(0.05, intro), 0, alpha * clamp(lt / 0.2))
        out = over(frame.astype(np.float32), back, keep=mask)
        return over(out, front)


# ---------- 10. גלגל ענק ----------

@effect("ferris-wheel")
class Ferris(Effect):
    needs_reels = 8

    def setup(self):
        self.R = 430
        self.cx, self.cy = self.a["cx"], self.a["top"] + self.a["head"] * 1.6
        s = 2
        R = self.R * s
        size = 2 * R + 80 * s
        c = size / 2
        wheel = Image.new("RGBA", (size, size), (0, 0, 0, 0))
        d = ImageDraw.Draw(wheel)
        white = (246, 246, 242, 255)
        for rr, wd in ((R, 9), (R * 0.88, 6), (R * 0.12, 8)):
            d.ellipse((c - rr, c - rr, c + rr, c + rr), outline=white, width=wd * s // 2 * 2)
        n = 18
        for i in range(n):
            a = 2 * math.pi * i / n
            d.line((c + R * 0.12 * math.cos(a), c + R * 0.12 * math.sin(a), c + R * math.cos(a), c + R * math.sin(a)), fill=white, width=3 * s)
            # חיזוקים בזיגזג בין שתי הטבעות
            b = 2 * math.pi * (i + 0.5) / n
            d.line((c + R * math.cos(a), c + R * math.sin(a), c + R * 0.88 * math.cos(b), c + R * 0.88 * math.sin(b)), fill=white, width=2 * s)
            d.line((c + R * 0.88 * math.cos(b), c + R * 0.88 * math.sin(b), c + R * math.cos(a + 2 * math.pi / n), c + R * math.sin(a + 2 * math.pi / n)), fill=white, width=2 * s)
        for i in range(48):  # נורות קטנות על החישוק
            a = 2 * math.pi * i / 48
            x, y = c + (R + 2 * s) * math.cos(a), c + (R + 2 * s) * math.sin(a)
            d.ellipse((x - 5 * s, y - 5 * s, x + 5 * s, y + 5 * s), fill=(255, 236, 170, 255))
        d.ellipse((c - 26 * s, c - 26 * s, c + 26 * s, c + 26 * s), fill=white)
        self.wheel = wheel.resize((size // s, size // s), Image.LANCZOS)
        legs = Image.new("RGBA", (W * s, H * s), (0, 0, 0, 0))
        ld = ImageDraw.Draw(legs)
        hx, hy = self.cx * s, self.cy * s
        for dx in (-0.55, 0.55):
            ld.line((hx, hy, hx + dx * R, H * s), fill=white, width=10 * s)
        self.legs = legs.resize((W, H), Image.LANCZOS)
        self.gond = []
        for im in self.reels:
            gw = 120
            card = reel_card(im, gw, 6, 16)
            g = Image.new("RGBA", (gw + 20, card.height + 44), (0, 0, 0, 0))
            gd = ImageDraw.Draw(g)
            gd.rounded_rectangle((0, 0, gw + 19, 22), 10, fill=(248, 248, 245, 255))
            g.alpha_composite(card, (10, 20))
            gd.rounded_rectangle((4, card.height + 14, gw + 15, card.height + 40), 10, fill=(220, 220, 215, 255))
            self.gond.append(shadow(g, 8, 90, (0, 6)))

    def layer(self, lt):
        lay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        p = ease_back(lt / 0.6, 1.0)
        a = clamp(lt / 0.3)
        rot = lt * 18  # מעלות בשנייה – לאט
        lay.alpha_composite(self.legs) if a >= 1 else paste_center(lay, self.legs, W / 2, H / 2, 1, 0, a)
        paste_center(lay, self.wheel, self.cx, self.cy, max(0.05, p), rot, a)
        for i, g in enumerate(self.gond):
            th = math.radians(-rot) + 2 * math.pi * i / len(self.gond) - math.pi / 2
            x = self.cx + self.R * max(0.05, p) * math.cos(th)
            y = self.cy + self.R * max(0.05, p) * math.sin(th) + g.height * 0.32
            paste_center(lay, g, x, y, max(0.05, p), 0, a)
        return lay


# ---------- 2. הדמות יוצאת מהמסגרת / 7. בתוך מסך של צ'אט ----------

def icon(kind, s=46, col=(255, 255, 255, 255)):
    """אייקונים פשוטים משלנו (לב, תגובה, שיתוף, שמירה) – ציור קווים."""
    k = 4
    img = Image.new("RGBA", (s * k, s * k), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    S, w = s * k, 4 * k
    if kind == "heart":
        pts = [(S / 2 + S * 0.42 * (16 * math.sin(t) ** 3) / 17,
                S * 0.48 - S * 0.42 * (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)) / 17)
               for t in np.linspace(0, 2 * math.pi, 80)]
        d.line(pts + [pts[0]], fill=col, width=w, joint="curve")
    elif kind == "comment":
        d.ellipse((S * 0.1, S * 0.1, S * 0.9, S * 0.86), outline=col, width=w)
        d.line((S * 0.24, S * 0.74, S * 0.12, S * 0.94, S * 0.4, S * 0.85), fill=col, width=w, joint="curve")
    elif kind == "share":
        d.line((S * 0.08, S * 0.12, S * 0.92, S * 0.12, S * 0.45, S * 0.9, S * 0.4, S * 0.48, S * 0.08, S * 0.12), fill=col, width=w, joint="curve")
        d.line((S * 0.4, S * 0.48, S * 0.92, S * 0.12), fill=col, width=w)
    elif kind == "save":
        d.line((S * 0.22, S * 0.08, S * 0.78, S * 0.08, S * 0.78, S * 0.92, S * 0.5, S * 0.68, S * 0.22, S * 0.92, S * 0.22, S * 0.08), fill=col, width=w, joint="curve")
    return img.resize((s, s), Image.LANCZOS)


class Framed(Effect):
    """הסרטון מתכווץ לכרטיס מעוגל, והראש של הדמות יוצא מעל הקצה העליון שלו."""
    final_scale = 0.66
    card_cy = 0.5

    def rect(self, s):
        """מלבן הכרטיס: הסרטון מוקטן פי s; הקצה העליון נחתך בגובה הסנטר כדי שהראש "יצא"."""
        cw, ch = W * s, H * s
        x0, y0 = W / 2 - cw / 2, H * self.card_cy - ch / 2
        chin = y0 + (self.a["top"] + self.a["head"] * 0.95) * s
        return x0, y0, cw, ch, chin

    def background(self, frame, lt):
        raise NotImplementedError

    def decorate(self, lay, lt, x0, top, cw, bottom):
        pass

    def render(self, frame, mask, lt, alpha):
        p = ease_out(lt / 0.7) * alpha
        s = 1 - (1 - self.final_scale) * p
        x0, y0, cw, ch, chin = self.rect(s)
        top = y0 + (chin - y0) * ease_out((lt - 0.45) / 0.5) * alpha
        bg = self.background(frame, lt, alpha)
        sw, sh = max(2, round(cw)), max(2, round(ch))
        fr = Image.fromarray(frame).resize((sw, sh), Image.BILINEAR)
        mk = Image.fromarray((mask * 255).astype(np.uint8)).resize((sw, sh), Image.BILINEAR)
        ix, iy = round(x0), round(y0)
        # הכרטיס: הסרטון המוקטן, חתוך מלמעלה
        crop_top = max(0, round(top - y0))
        card = fr.crop((0, crop_top, sw, sh)).convert("RGBA")
        card = rounded(card, round(42 * s))
        lay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        _alpha_paste(lay, shadow(card, 18, 120, (0, 14)), ix - 54, iy + crop_top - 54)
        self.decorate(lay, lt, x0, y0 + crop_top, cw, y0 + ch)
        out = over(bg, lay)
        # הדמות: מעל הכרטיס, רק עד התחתית שלו
        person = fr.convert("RGBA")
        a = np.asarray(mk).astype(np.float32)
        a[min(sh, max(0, round(y0 + ch - iy - 2))):] = 0
        person.putalpha(Image.fromarray(a.astype(np.uint8)))
        pl = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        _alpha_paste(pl, person, ix, iy)
        return over(out, pl)


@effect("frame-break")
class FrameBreak(Framed):
    def background(self, frame, lt, alpha):
        img = Image.fromarray(frame).resize((W // 8, H // 8)).filter(ImageFilter.GaussianBlur(3)).resize((W, H), Image.BILINEAR)
        k = 1 - 0.72 * alpha * ease_out(lt / 0.6)
        return np.asarray(img).astype(np.float32) * k

    def decorate(self, lay, lt, x0, top, cw, bottom):
        a = clamp((lt - 0.6) / 0.4)
        if a <= 0:
            return
        x = x0 + cw - 44
        y = bottom - 380
        f = font(20, 600)
        for kind, n in (("heart", "1.2K"), ("comment", "86"), ("share", "41"), ("save", "19")):
            paste_center(lay, icon(kind, 40), x, y, 1, 0, a)
            d = ImageDraw.Draw(lay)
            text(d, (x, y + 34), n, f, (255, 255, 255, int(230 * a)))
            y += 84


@effect("ui-world")
class UIWorld(Framed):
    final_scale = 0.5
    card_cy = 0.4
    needs_reels = 6

    def setup(self):
        self.thumbs = [rounded(cover(im, 76, 76).convert("RGBA"), 12) for im in self.reels]
        self.cmd = (self.args.text or "/video-effects").strip()

    def background(self, frame, lt, alpha):
        p = ease_out(lt / 0.6) * alpha
        dark = np.array([33, 33, 31], np.float32)
        return frame.astype(np.float32) * (1 - p) + dark * p

    def decorate(self, lay, lt, x0, top, cw, bottom):
        a = clamp((lt - 0.4) / 0.4)
        if a <= 0:
            return
        d = ImageDraw.Draw(lay)
        # ברכה למעלה עם כוכבית כתומה (ציור שלנו)
        gy = 230
        greet = self.args.title or "מה עושים היום?"
        gf = font(52, 500)
        tw = d.textlength(greet, font=gf, direction="rtl" if is_rtl(greet) else "ltr")
        cx = W / 2 + tw / 2 + 46 if is_rtl(greet) else W / 2 - tw / 2 - 46
        for i in range(8):
            t = math.pi * i / 8
            d.line((cx - 26 * math.cos(t), gy - 26 * math.sin(t), cx + 26 * math.cos(t), gy + 26 * math.sin(t)), fill=(217, 119, 87, int(255 * a)), width=7)
        text(d, (W / 2, gy), greet, gf, (236, 234, 228, int(255 * a)))
        # תיבת הכתיבה
        bx0, by0, bx1, by1 = 70, bottom + 50, W - 70, bottom + 330
        d.rounded_rectangle((bx0, by0, bx1, by1), 36, fill=(48, 48, 46, int(255 * a)), outline=(70, 70, 66, int(255 * a)), width=2)
        n = int(clamp((lt - 0.8) / 1.0) * len(self.thumbs) + 0.001)
        for i in range(n):
            _alpha_paste(lay, self.thumbs[i], bx0 + 26 + i * 88, by0 + 24)
        typed = clamp((lt - 1.9) / 0.8)
        f = font(40, 500)
        if typed > 0:
            text(d, (bx0 + 32, by0 + 150), self.cmd[:max(1, int(len(self.cmd) * typed))], f, (224, 122, 95, 255), "lm")
        else:
            text(d, (bx0 + 32, by0 + 150), "איך אפשר לעזור?", f, (150, 148, 140, int(255 * a)), "lm")
        text(d, (bx0 + 40, by1 - 50), "+", font(48, 400), (200, 198, 190, int(255 * a)))
        d.ellipse((bx1 - 90, by1 - 84, bx1 - 26, by1 - 20), fill=(217, 119, 87, int(255 * a)))
        ax, ay = bx1 - 58, by1 - 52  # חץ "שלח"
        d.line((ax, ay + 16, ax, ay - 16), fill=(255, 255, 255, int(255 * a)), width=5)
        d.line((ax - 13, ay - 3, ax, ay - 16, ax + 13, ay - 3), fill=(255, 255, 255, int(255 * a)), width=5)


# ---------- 8. מדבקה במחברת ----------

STICKER_COLORS = [(250, 214, 214), (214, 236, 214), (255, 241, 186), (210, 226, 250), (248, 244, 232)]


def star_pts(cx, cy, r, k=5, inner=0.45, rot=-90):
    return [(cx + (r if i % 2 == 0 else r * inner) * math.cos(math.radians(rot + 180 * i / k)),
             cy + (r if i % 2 == 0 else r * inner) * math.sin(math.radians(rot + 180 * i / k))) for i in range(2 * k)]


def sticker(kind, s):
    """מדבקות קטנות שלנו: לב, כוכב, פרח – עם שוליים לבנים."""
    k = 3
    S = s * k
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    c = S / 2
    if kind == "heart":
        pts = [(c + S * 0.4 * (16 * math.sin(t) ** 3) / 17,
                S * 0.47 - S * 0.4 * (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)) / 17)
               for t in np.linspace(0, 2 * math.pi, 80)]
        d.polygon(pts, fill=(255, 255, 255, 255))
        d.polygon([(c + (x - c) * 0.8, S * 0.47 + (y - S * 0.47) * 0.8) for x, y in pts], fill=(236, 150, 170, 255))
    elif kind == "star":
        d.polygon(star_pts(c, c, S * 0.48), fill=(255, 255, 255, 255))
        d.polygon(star_pts(c, c, S * 0.38), fill=(248, 214, 110, 255))
    elif kind == "flower":
        for i in range(6):
            a = math.pi * i / 3
            x, y = c + S * 0.24 * math.cos(a), c + S * 0.24 * math.sin(a)
            d.ellipse((x - S * 0.22, y - S * 0.22, x + S * 0.22, y + S * 0.22), fill=(255, 255, 255, 255))
        for i in range(6):
            a = math.pi * i / 3
            x, y = c + S * 0.24 * math.cos(a), c + S * 0.24 * math.sin(a)
            d.ellipse((x - S * 0.16, y - S * 0.16, x + S * 0.16, y + S * 0.16), fill=(246, 190, 140, 255))
        d.ellipse((c - S * 0.12, c - S * 0.12, c + S * 0.12, c + S * 0.12), fill=(236, 140, 90, 255))
    return shadow(img.resize((s, s), Image.LANCZOS), 4, 80, (2, 3))


@effect("paper-cut")
class PaperCut(Effect):
    def setup(self):
        rng = self.rng
        base = np.zeros((H, W, 3), np.float32) + np.array([200, 167, 124], np.float32)
        base += np.random.default_rng(3).normal(0, 7, (H, W, 1))
        bg = Image.fromarray(np.clip(base, 0, 255).astype(np.uint8)).convert("RGBA")
        for _ in range(9):  # פתקים
            w, h = rng.randint(200, 340), rng.randint(160, 280)
            note = Image.new("RGBA", (w, h), rng.choice(STICKER_COLORS) + (255,))
            nd = ImageDraw.Draw(note)
            if rng.random() < 0.5:
                for y in range(40, h, 26):
                    nd.line((14, y, w - 14, y), fill=(150, 160, 190, 150), width=2)
            paste_center(bg, shadow(note, 6, 70, (2, 5)), rng.choice([rng.randint(60, 360), rng.randint(720, 1020)]), rng.randint(120, H - 200), 1, rng.uniform(-8, 8))
        for _ in range(7):  # נייר דבק
            tape = Image.new("RGBA", (rng.randint(140, 220), 46), (238, 226, 196, 160))
            paste_center(bg, tape, rng.randint(60, W - 60), rng.randint(200, H - 200), 1, rng.uniform(-35, 35))
        self.bg = np.asarray(bg.convert("RGB")).astype(np.float32)
        self.stickers = [(sticker(k, s), x, y, t0) for k, s, x, y, t0 in (
            ("heart", 110, 150, 640, 0.5), ("star", 120, 920, 560, 0.65), ("flower", 100, 140, 1500, 0.8),
            ("star", 70, 930, 1180, 0.9), ("heart", 80, 950, 900, 1.0))]
        words = (self.args.text or "רגע, מה זה?").split()
        f = font(62, 900)
        self.words = []
        cols = [(250, 248, 240), (250, 205, 215), (205, 222, 250), (214, 236, 214)]
        for i, wd in enumerate(words):
            meas = ImageDraw.Draw(Image.new("RGBA", (4, 4))).textlength(wd, font=f, direction="rtl" if is_rtl(wd) else "ltr")
            tile = Image.new("RGBA", (int(meas) + 44, 100), cols[i % len(cols)] + (255,))
            text(ImageDraw.Draw(tile), (tile.width / 2, 50), wd, f, (30, 30, 30, 255) if i % 3 != 1 else (190, 40, 60, 255))
            self.words.append(shadow(tile, 5, 90, (2, 5)))
        gap = 16
        tot = sum(t.width - 30 for t in self.words) + gap * (len(self.words) - 1)
        rtl = any(is_rtl(wd) for wd in words)
        x = W / 2 + tot / 2 if rtl else W / 2 - tot / 2
        self.wpos = []
        for t in self.words:
            w = t.width - 30
            cx = x - w / 2 if rtl else x + w / 2
            self.wpos.append(cx)
            x = x - w - gap if rtl else x + w + gap
        self.wy = max(110, self.a["top"] - 150)

    def render(self, frame, mask, lt, alpha):
        p = clamp(lt / 0.25) * alpha
        f = frame.astype(np.float32)
        bg = self.bg * p + f * (1 - p)
        # שוליים לבנים עבים סביב הדמות (מדבקה) + צל
        mk = Image.fromarray((mask * 255).astype(np.uint8))
        edge = mk.filter(ImageFilter.MaxFilter(31)).filter(ImageFilter.GaussianBlur(2))
        sh = edge.filter(ImageFilter.GaussianBlur(12))
        e = np.asarray(edge).astype(np.float32)[..., None] / 255 * p
        s = np.roll(np.asarray(sh).astype(np.float32)[..., None] / 255, 12, axis=0) * 0.45 * p
        out = bg * (1 - s)
        out = out * (1 - e) + 255 * e
        lay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        for img, x, y, t0 in self.stickers:
            q = ease_back((lt - t0) / 0.3, 2)
            if q > 0:
                paste_center(lay, img, x, y, max(0.05, q), 0, alpha)
        for i, (t, x) in enumerate(zip(self.words, self.wpos)):
            q = ease_back((lt - 0.3 - i * 0.25) / 0.25, 2)
            if q > 0:
                paste_center(lay, t, x, self.wy, max(0.05, 1.3 - 0.3 * q), (-3, 2, -2, 3)[i % 4], alpha * clamp(q * 2))
        out = over(out, lay, keep=mask)
        m = mask[..., None]
        return out * (1 - m) + f * m


# ---------- ריצה ----------

def frames(src, start=None, count=None):
    """פריימים בגודל 1080x1920 (חיתוך מרכזי) כ-numpy."""
    cmd = ["ffmpeg", "-v", "error"]
    if start:
        cmd += ["-ss", f"{start:.3f}"]
    cmd += ["-i", src, "-vf", f"scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},setsar=1"]
    if count:
        cmd += ["-frames:v", str(count)]
    cmd += ["-f", "rawvideo", "-pix_fmt", "rgb24", "-"]
    p = subprocess.Popen(cmd, stdout=subprocess.PIPE)
    n = W * H * 3
    while True:
        b = p.stdout.read(n)
        if len(b) < n:
            break
        yield np.frombuffer(b, np.uint8).reshape(H, W, 3)
    p.wait()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("clip")
    ap.add_argument("--effect", required=True, choices=sorted(EFFECTS))
    ap.add_argument("--reels", nargs="*", help="צילומי מסך של רילים (אחרת: פריימים מהסרטון)")
    ap.add_argument("--text", help="כותרות (מופרדות ב-/), שם, משפט או פקודה – לפי האפקט")
    ap.add_argument("--title", help="ui-world: הברכה למעלה")
    ap.add_argument("--start", type=float, default=0.0)
    ap.add_argument("--end", type=float, default=3.0, help="שנייה שבה האפקט נעלם (-1 = עד הסוף)")
    ap.add_argument("--preview", type=float, help="מרנדר רק פריים אחד בזמן הזה (PNG) לאישור")
    ap.add_argument("--out")
    args = ap.parse_args()

    info = probe(args.clip)
    fps = min(30.0, info["fps"] or 30.0)
    end = info["duration"] if args.end < 0 else min(args.end, info["duration"] or args.end)
    matte = Matte()

    if args.preview is not None:
        f = next(frames(args.clip, args.preview, 1))
        m = matte(f)
        fx = EFFECTS[args.effect](args, args.clip, anchors(m))
        lt = args.preview - args.start
        out = fx.render(f, m, lt, fade(args.preview, args.start, end, fx.fade_in))
        dst = out_path(args.clip, f"{args.effect}_preview", args.out, ".png")
        Image.fromarray(np.clip(out, 0, 255).astype(np.uint8)).save(dst)
        print("OUTPUT:", dst)
        return

    dst = out_path(args.clip, args.effect, args.out)
    enc = ["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", f"{fps:.3f}",
           "-i", "-", "-i", args.clip, "-map", "0:v", "-map", "1:a?", *ENC, *AUDIO_ENC, "-shortest", dst]
    p = subprocess.Popen(enc, stdin=subprocess.PIPE)
    fx = None
    i = 0
    for f in frames_at(args.clip, fps):
        t = i / fps
        i += 1
        if args.start <= t <= end:
            m = matte(f)
            if fx is None:
                fx = EFFECTS[args.effect](args, args.clip, anchors(m))
            out = fx.render(f, m, t - args.start, fade(t, args.start, end, fx.fade_in))
            p.stdin.write(np.clip(out, 0, 255).astype(np.uint8).tobytes())
        else:
            p.stdin.write(f.tobytes())
        if i % 30 == 0:
            print(f"  {t:.1f}s", flush=True)
    p.stdin.close()
    if p.wait() != 0:
        sys.exit("הקידוד נכשל")
    print("OUTPUT:", dst)


def frames_at(src, fps):
    """פריימים בקצב קבוע (עד 30 לשנייה)."""
    cmd = ["ffmpeg", "-v", "error", "-i", src, "-vf",
           f"scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},setsar=1,fps={fps:.3f}",
           "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]
    p = subprocess.Popen(cmd, stdout=subprocess.PIPE)
    n = W * H * 3
    while True:
        b = p.stdout.read(n)
        if len(b) < n:
            break
        yield np.frombuffer(b, np.uint8).reshape(H, W, 3)
    p.wait()


if __name__ == "__main__":
    main()
