#!/usr/bin/env python3
"""איזה סגנון מראה לסרטון הבא, ומה תפס עד עכשיו.

  pick.py united|haifa              הצעה לסרטון הבא + טבלת התוצאות של העמוד
  pick.py list                      כל הסגנונות
  pick.py united --file lib.json    מקובץ שמור (library.py get) במקום מהשרת

הסגנון של כל סרטון נקרא מ-`summary` בספרייה: `סגנון: <id>` (`סגנון: רגיל` = המראה הקבוע). סרטון בלי הסימון = רגיל.
משווים צפיות אחרי יום מול הסרטונים הרגילים של אותו עמוד, באותה רשת ובאותו סוג אורך. 1.5 = פי אחד וחצי מהרגיל.
"""
import json
import os
import re
import subprocess
import sys
from statistics import median

HERE = os.path.dirname(os.path.abspath(__file__))
LIB = os.path.join(HERE, '..', '..', '..', '..', 'content_library', 'tools', 'library.py')
NORMAL = 'רגיל'
# סבב ניסוי ראשון לכל עמוד: שונים מאוד זה מזה, הפנים ברורות. סגנון שנכשל יוצא, והבא בתור נכנס
FIRST = {'united': ['newsflash', 'ransom', 'magazine', 'spy', 'vhs', 'swiss'],
         'haifa': ['comic', 'neon', 'casefile', 'whiteboard', 'shadowplay', 'stickers']}
ACTIVE, TRIES = 6, 3  # כמה סגנונות בניסוי במקביל, וכמה סרטונים לפני שמחליטים


def skins():
    src = open(os.path.join(HERE, 'skins.ts'), encoding='utf-8').read()
    all_ = {m[0]: (m[1] or m[2], m[3]) for m in re.findall(r"^  (\w+): S\((?:'([^']*)'|\"([^\"]*)\"), '(\w+)'", src, re.M)}
    hidden = re.findall(r"'(\w+)'", re.search(r'NO_FACE = \[(.*?)\]', src, re.S).group(1))
    return all_, hidden


def style_of(item, known):
    m = re.search(r'סגנון:\s*([\w]+)', item.get('summary') or '')
    return m.group(1) if m and m.group(1) in known else NORMAL


def results(lib, page, known):
    """[(תאריך, id, סגנון, {רשת: צפיות אחרי יום}, ארוך?)] מהישן לחדש. רק סרטונים לאורך."""
    rows = []
    for it in lib['items']:
        if it.get('page') != page or 'לאורך' not in it.get('kind', ''):
            continue
        st = lib.get('stats', {}).get(it['id'], {})
        views = {n: v['day1']['views'] for n, v in st.items()
                 if isinstance(v, dict) and (v.get('day1') or {}).get('views') is not None}
        rows.append((it.get('created', ''), it.get('order', 0), it['id'], style_of(it, known), views, it['kind'].startswith('ארוך')))
    rows.sort()
    return [(r[0], *r[2:]) for r in rows]


def scores(rows):
    """{סגנון: [יחס לרגיל לכל סרטון]}. סרטון בלי מספרים, או בלי רגיל להשוות אליו – לא נספר."""
    base = {}
    for _, _, style, views, long_ in rows:
        if style == NORMAL:
            for net, n in views.items():
                base.setdefault((net, long_), []).append(n)
    out = {}
    for _, _, style, views, long_ in rows:
        r = [n / max(1, median(base[(net, long_)])) for net, n in views.items() if (net, long_) in base]
        if style != NORMAL and r:
            out.setdefault(style, []).append(median(r))
    return out


def suggest(rows, sc, page, known, hidden):
    used = [r[2] for r in rows]
    order = FIRST[page] + [s for s in known if s not in hidden and s not in sum(FIRST.values(), [])]
    lost = [s for s in order if len(sc.get(s, [])) >= TRIES and median(sc[s]) < 1]
    active = [s for s in order if s not in lost][:ACTIVE]
    # סרטון רביעי בלי רגיל → רגיל, כדי שתמיד יהיה למה להשוות
    if len(used) >= 3 and NORMAL not in used[-3:]:
        return NORMAL, active, lost
    pool = [s for s in active if s not in used[-2:]]
    winners = [s for s in pool if len(sc.get(s, [])) >= TRIES]
    fresh = [s for s in pool if used.count(s) < TRIES]
    return min(fresh or winners or pool, key=used.count), active, lost


def main():
    known, hidden = skins()
    cmd = sys.argv[1] if len(sys.argv) > 1 else ''
    if cmd == 'list':
        for i, (he, g) in known.items():
            print(f'{i:13} {g:7} {he}{"  (לא רואים פנים)" if i in hidden else ""}')
        return
    if cmd not in FIRST:
        sys.exit(__doc__)
    if '--file' in sys.argv:
        lib = json.load(open(sys.argv[sys.argv.index('--file') + 1], encoding='utf-8'))
    else:
        got = subprocess.run([sys.executable, LIB, 'get'], capture_output=True, text=True)
        if got.returncode:
            sys.exit(got.stderr or got.stdout)
        lib = json.loads(got.stdout)
    rows = results(lib, cmd, known)
    sc = scores(rows)
    nxt, active, lost = suggest(rows, sc, cmd, known, hidden)
    print(f'לסרטון הבא: {nxt}' + (f' ({known[nxt][0]})' if nxt in known else ' (בלי style – סרטון להשוואה)'))
    print('בניסוי:', ', '.join(active), '| יצאו:', ', '.join(lost) or 'אין')
    for s, r in sorted(sc.items(), key=lambda x: -median(x[1])):
        print(f'  {s:13} פי {median(r):.2f} מהרגיל · {len(r)} סרטונים' + ('' if len(r) >= TRIES else ' (מעט מדי כדי להחליט)'))


if __name__ == '__main__':
    main()
