# תמונות הגוף, הראש והשיער של כל דמות -> תמונה אחת קטנה. python3 -I tools/bake_people_tex.py <Rocketbox/Assets> web/public/folk
import glob, json, os, sys
import numpy as np
from PIL import Image, ImageFilter
src, out = sys.argv[1:3]
here = os.path.dirname(os.path.abspath(__file__))
os.makedirs(out, exist_ok=True)


def tex(d, name):
    f = [x for x in glob.glob(f'{d}/Textures/*_color.tga') if name in os.path.basename(x)]
    return Image.open(f[0]) if f else None


def bleed(im, size=512):
    """צבע השיער ממשיך גם אל תוך השקוף, כדי שהקצוות לא יצאו שחורים"""
    a = np.asarray(im).astype(np.float32) / 255
    al = a[..., 3:]
    pre = Image.fromarray((np.concatenate([a[..., :3] * al, al], -1) * 255).astype(np.uint8)).resize((size, size), Image.LANCZOS)
    p = np.asarray(pre).astype(np.float32) / 255
    rgb, w = p[..., :3].copy(), p[..., 3:].copy()
    out = rgb / np.maximum(w, 1e-3)
    done = np.clip(w * 2, 0, 1)
    for r in (2, 5, 12, 30, 80):
        b = np.asarray(pre.filter(ImageFilter.GaussianBlur(r))).astype(np.float32) / 255
        c = b[..., :3] / np.maximum(b[..., 3:], 1e-3)
        ok = (b[..., 3:] > 0.02).astype(np.float32) * (1 - done)
        out = out * (1 - ok) + c * ok
        done = np.maximum(done, ok)
    out = out * done + rgb.sum((0, 1)) / max(w.sum(), 1e-3) * (1 - done)
    return Image.fromarray((np.clip(np.concatenate([out, w], -1), 0, 1) * 255).astype(np.uint8))


def bake(e):
    f = f"{out}/{e['id']}.webp"
    if e.get('cow'):
        tex(f"{src}/Animals/{e['src']}", 'cow').convert('RGB').resize((1024, 1024), Image.LANCZOS).save(f, quality=82, method=6)
    else:
        d = f"{src}/Avatars/{e['src']}"
        im = Image.new('RGBA', (1024, 1536), (0, 0, 0, 255))
        im.paste(tex(d, 'body').convert('RGB').resize((1024, 1024), Image.LANCZOS), (0, 0))
        im.paste(tex(d, 'head').convert('RGB').resize((512, 512), Image.LANCZOS), (0, 1024))
        im.paste((12, 13, 15), (0, 0, 9, 9))  # הטלפון
        hair = tex(d, 'opacity')
        if hair:
            im.paste(bleed(hair.convert('RGBA')), (512, 1024))
        im.save(f, quality=82, alpha_quality=80, method=6, exact=True)
    return f, os.path.getsize(f)


if __name__ == '__main__':
    from concurrent.futures import ThreadPoolExecutor
    with ThreadPoolExecutor(4) as p:
        for r in p.map(bake, json.load(open(f'{here}/people.json'))):
            print(*r)
