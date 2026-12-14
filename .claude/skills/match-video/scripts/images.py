#!/usr/bin/env python3
"""רשימת התמונות של המשחק: מה כבר יש, מה לבקש מהמשתמש ומה ליצור ב-AI.

שימוש: python3 images.py match.json [--project DIR]
כל "img:<שם>" ב-match.json הוא משבצת. התיאור שלה ב-"images": {"<שם>": {"ask": "...", "ai": "<פרומפט>" או null}}.
ai = null → רק המשתמש יכול לספק (סמלים, שחקנים אמיתיים, רגעים מהמשחק). פרומפט → אפשר ליצור ב-AI (אווירה, אצטדיון בלי סמלים).
"""
import argparse
import json
import os
import re

IMG_EXT = ('.jpg', '.jpeg', '.png', '.webp')


def refs(v, out):
    if isinstance(v, dict):
        for x in v.values():
            refs(x, out)
    elif isinstance(v, list):
        for x in v:
            refs(x, out)
    elif isinstance(v, str) and v.startswith('img:'):
        out.append(v[4:])
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('match')
    ap.add_argument('--project', default='.')
    a = ap.parse_args()
    m = json.load(open(a.match, encoding='utf-8'))
    info = m.get('images', {})
    names = list(dict.fromkeys(refs({k: v for k, v in m.items() if k != 'images'}, [])))
    have, ask, ai = [], [], []
    for n in names:
        found = any(os.path.exists(os.path.join(a.project, 'public', 'img', n + e)) for e in IMG_EXT)
        d = info.get(n, {})
        desc = d.get('ask', n)
        desc = desc.get('he', desc.get('en', n)) if isinstance(desc, dict) else desc
        if found:
            have.append((n, desc))
        elif d.get('ai'):
            ai.append((n, desc, d['ai']))
        else:
            ask.append((n, desc))
    print('יש כבר:' if have else 'עוד אין תמונות.')
    for n, d in have:
        print(f'  ✓ {n} – {d}')
    if ask:
        print('לבקש מהמשתמש:')
        for k, (n, d) in enumerate(ask, 1):
            print(f'  {k}. {d}   ({n})')
    if ai:
        print('ליצור ב-AI (אם המשתמש לא שולח):')
        for n, d, p in ai:
            print(f'  • {n} – {d}\n      prompt: {p}')
    missing = [n for n in names if n not in info]
    if missing:
        print('אין תיאור ב-"images" ל:', ', '.join(missing))
    bad = [n for n in names if not re.fullmatch(r'[a-z0-9_]+', n)]
    if bad:
        print('שם משבצת לא תקין (רק a-z, 0-9, _):', ', '.join(bad))


if __name__ == '__main__':
    main()
