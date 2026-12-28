#!/usr/bin/env python3
"""ספריית תוכן – הכלי של Claude: מעלה סרטון לספרייה, וקורא את הנתונים.

  python3 library.py add item.json     # מעלה את הקבצים ושומר את הפריט
  python3 library.py get               # כל הפריטים והמספרים (JSON) – כדי ללמוד מה עובד
  python3 library.py check             # האם יש חיבור ומפתח
  python3 library.py plan <id> plan.json   # לוח תכנון: מתי מעלים (מחליף את כל המועדים של הסרטון)
  python3 library.py plan <id>             # המועדים הנוכחיים של הסרטון
  python3 library.py draft <id> [n]        # לשלוח את הסרטון (מספר n, מ-0) כטיוטה לטיק-טוק של העמוד

בנק תמונות (צילומים אמיתיים שהמשתמש מעלה, לכל עמוד):
  python3 library.py photos [page]                         # רשימת התמונות (JSON: id, page, name, kind, key, w, h), חדשות קודם
  # used = מתי הופיעה לאחרונה בסרטון. הסדר: אלה שלא הופיעו קודם, ואז מהישנות לחדשות – לבחור מלמעלה
  python3 library.py photo-used <item-id> <photo-id> [...]  # לרשום אילו תמונות מהבנק הופיעו בסרטון (הראשונה = ההוק)
  python3 library.py photo <id|שם> <dest_dir> [page]       # מוריד תמונה לתיקייה ומדפיס את הנתיב (לפי id, אחרת שם שמכיל את הטקסט)
  python3 library.py photo-add <file> <שם> <kind> <page>  # מעלה תמונה (jpg/png/webp, עד 8MB)
  kind: player / coach / stadium / crest / fans / moment / other · page: united / haifa

plan.json – רשימת מועדים: [{"video": "חלק 1", "platforms": ["tiktok"], "date": "2026-12-18", "time": "21:00", "note": "..."}]
  (platforms: tiktok / instagram / youtube / facebook. המשתמש משנה מהלוח – לקרוא לפני שמחליפים, כדי לא לדרוס שינוי שלו)

item.json – כמו פריט באפליקציה, אבל במקום מזהי קבצים נותנים נתיבים מקומיים:
  {"id": "2026-12-15-bruno", "title": "...", "page": "united", "category": "now", "topic": "ברונו", "kind": "...", "created": "2026-12-14",
   "order": 2, "summary": "...", "thumb_path": "/abs/thumb.jpg",
   "videos": [{"label": "קצר לאורך", "path": "/abs/bruno_en_v.mp4", "file": "bruno_en_v.mp4"}],
   "texts": [{"label": "תיאור לטיקטוק", "text": "..."}], "ai": "..."}
page: "united" (מנצ'סטר יונייטד) או "haifa" (מכבי חיפה) – לאיזה עמוד הסרטון שייך; בלי – united.
category: "now" (רלוונטי עכשיו) או "story" (סיפורים והיסטוריה); בלי – לפי הנושא ("סיפור" → story).
בלי thumb_path – נלקח פריים מהשנייה 2 של הסרטון הראשון (ffmpeg).
order חסר – אחרי הפריט האחרון. פריט עם אותו id מתעדכן (המספרים שהמשתמש רשם נשמרים).

המפתח: נשמר כ"network secret" בסביבה, והפרוקסי מוסיף אותו לבקשות לשרת. לכן כאן נשלח ערך דמה
(או SIFRIYA_KEY אם הוגדר – רק לבדיקה מקומית). לעולם לא להדפיס את המפתח.
"""
import json
import os
import re
import subprocess
import sys
import tempfile
import urllib.error
import urllib.parse
import urllib.request

API = os.environ.get('SIFRIYA_API', 'https://sifriyat-tochen-api.guygitter.workers.dev')
KEY = os.environ.get('SIFRIYA_KEY', 'proxy-injects-the-real-key')


def request(method, path, data=None, ctype='application/json'):
    body = data if isinstance(data, (bytes, type(None))) else json.dumps(data).encode()
    req = urllib.request.Request(f'{API}{path}', data=body, method=method,
                                 headers={'authorization': f'Bearer {KEY}', 'content-type': ctype,
                                          'user-agent': 'sifriyat-tochen-tool/1.0'})
    try:
        with urllib.request.urlopen(req, timeout=300) as r:
            return json.loads(r.read() or b'{}')
    except urllib.error.HTTPError as e:
        msg = e.read().decode('utf-8', 'replace')[:300]
        sys.exit(f'שגיאה {e.code} מהשרת ({path}): {msg}')
    except urllib.error.URLError as e:
        sys.exit(f'אין חיבור לשרת ({e.reason}). אולי הכתובת לא מותרת ברשת של הסביבה, או שאין מפתח.')


def upload(path):
    with open(path, 'rb') as f:
        data = f.read()
    if len(data) > 95 * 1024 * 1024:
        sys.exit(f'{path}: גדול מ-95MB')
    return request('PUT', '/upload', data, 'application/octet-stream')['key']


def thumb_from(video):
    out = os.path.join(tempfile.mkdtemp(), 'thumb.jpg')
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-ss', '2', '-i', video, '-frames:v', '1',
                    '-vf', 'scale=540:-2', '-q:v', '4', out], check=True)
    return out


def add(spec_path):
    with open(spec_path, encoding='utf-8') as f:
        item = json.load(f)
    videos = item.get('videos') or []
    if not videos:
        sys.exit('אין סרטונים בפריט')
    thumb = item.pop('thumb_path', None) or thumb_from(videos[0]['path'])
    item['thumb'] = upload(thumb)
    for v in videos:
        v['key'] = upload(v.pop('path'))
        v.setdefault('file', os.path.basename(v['key']))
    if 'order' not in item:
        lib = request('POST', '/get', {})
        item['order'] = max([i['order'] for i in lib['items']] + [0]) + 1
    r = request('POST', '/item', {'item': item})
    print(f"נשמר: {r['item']['id']} ({len(r['item']['videos'])} סרטונים)")


def plan(item_id, path=None):
    if not path:
        print(json.dumps(request('POST', '/get', {}).get('plans', {}).get(item_id, []), ensure_ascii=False, indent=1))
        return
    with open(path, encoding='utf-8') as f:
        entries = json.load(f)
    r = request('POST', '/plan', {'id': item_id, 'plan': entries})
    print(f"לוח תכנון: {item_id} – {len(r['plan'])} מועדים")


def draft(item_id, video='0'):
    # שליחת הסרטון כטיוטה לתיבה בטיק-טוק של העמוד (מפרסמים משם ידנית)
    r = request('POST', '/tiktok-draft', {'id': item_id, 'video': int(video)})
    print(f"נשלח לטיק-טוק כטיוטה: {item_id} ({r['publishId']})")


def photos(page=''):
    body = {'page': page} if page else {}
    keep = ('id', 'page', 'name', 'kind', 'key', 'w', 'h')
    return [{k: p.get(k) for k in keep} for p in request('POST', '/photos', body)['photos']]


def used_dates(items):
    # לכל תמונה: התאריך האחרון שהופיעה, לפי השורה "תמונות: <id>, <id>" בתקציר של הפריט
    out = {}
    for it in items:
        m = re.search(r'תמונות: ([0-9a-f, ]+)', it.get('summary') or '')
        for i in re.findall(r'[0-9a-f]{16}', m.group(1)) if m else []:
            out[i] = max(out.get(i, ''), it.get('created') or '')
    return out


def photo_list(page=''):
    used = used_dates(request('POST', '/get', {})['items'])
    rows = [{**p, 'used': used.get(p['id'], '')} for p in photos(page)]
    rows.sort(key=lambda p: p['used'])
    print(json.dumps(rows, ensure_ascii=False, indent=1))


def photo_used(item_id, *ids):
    known = {p['id'] for p in photos()}
    bad = [i for i in ids if i not in known]
    if bad:
        sys.exit(f"אין בבנק: {', '.join(bad)}")
    item = next((i for i in request('POST', '/get', {})['items'] if i['id'] == item_id), None)
    if not item:
        sys.exit(f'אין פריט {item_id}')
    text = re.sub(r'\s*תמונות: [0-9a-f, ]+', '', item.get('summary') or '').strip()
    line = f"תמונות: {', '.join(ids)}"
    item['summary'] = f'{text[:1000 - len(line) - 1]}\n{line}'  # השרת חותך ב-1000 תווים
    request('POST', '/item', {'item': item})
    print(f'נרשמו {len(ids)} תמונות: {item_id}')


def photo_get(query, dest, page=''):
    # לפי id מדויק; אחרת השם שמכיל את הטקסט (בלי רגישות לאותיות) – הראשונה (החדשה ביותר)
    found = photos(page)
    q = query.strip().lower()
    hit = next((p for p in found if p['id'] == query), None) or next((p for p in found if q and q in (p['name'] or '').lower()), None)
    if not hit:
        sys.exit(f'אין תמונה בשם "{query}" בבנק התמונות')
    req = urllib.request.Request(f"{API}/file/{hit['key']}", headers={'user-agent': 'sifriyat-tochen-tool/1.0'})
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            data = r.read()
    except urllib.error.URLError as e:
        sys.exit(f'ההורדה נכשלה ({e})')
    os.makedirs(dest, exist_ok=True)
    out = os.path.join(dest, f"{hit['id']}.{hit['key'].rsplit('.', 1)[-1]}")
    with open(out, 'wb') as f:
        f.write(data)
    print(out)


def photo_add(path, name, kind, page):
    with open(path, 'rb') as f:
        data = f.read()
    if len(data) > 8 * 1024 * 1024:
        sys.exit(f'{path}: גדול מ-8MB')
    q = urllib.parse.urlencode({'page': page, 'name': name, 'kind': kind})
    r = request('PUT', f'/photo-upload?{q}', data, 'application/octet-stream')['photo']
    print(f"נשמרה תמונה: {r['id']} ({r['name']}, {r['kind']}, {r['page']})")


def main():
    cmd = sys.argv[1] if len(sys.argv) > 1 else ''
    if cmd == 'add' and len(sys.argv) == 3:
        add(sys.argv[2])
    elif cmd == 'plan' and len(sys.argv) in (3, 4):
        plan(*sys.argv[2:])
    elif cmd == 'draft' and len(sys.argv) in (3, 4):
        draft(*sys.argv[2:])
    elif cmd == 'photos' and len(sys.argv) in (2, 3):
        photo_list(*sys.argv[2:])
    elif cmd == 'photo' and len(sys.argv) in (4, 5):
        photo_get(*sys.argv[2:])
    elif cmd == 'photo-used' and len(sys.argv) > 3:
        photo_used(*sys.argv[2:])
    elif cmd == 'photo-add' and len(sys.argv) == 6:
        photo_add(*sys.argv[2:])
    elif cmd == 'get':
        print(json.dumps(request('POST', '/get', {}), ensure_ascii=False, indent=1))
    elif cmd == 'check':
        r = request('POST', '/get', {})
        print(f"מחובר ({r['role']}), {len(r['items'])} סרטונים בספרייה")
    else:
        sys.exit(__doc__)


if __name__ == '__main__':
    main()
