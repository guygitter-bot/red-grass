#!/usr/bin/env python3
"""הדלת של "צוות" – הכלי של Claude: שולח סרטון / תמונה + כיתוב ככרטיס פוסט שמחכה לאישור הבעלים.

  python3 post.py send video.mp4 caption.txt [--when "2026-12-19 20:30"] [--targets instagram,facebook] [--item <id>]
  python3 post.py link <card-id> <item-id>   # קישור כרטיס שכבר נשלח לסרטון בספריית התוכן
  python3 post.py check            # האם יש חיבור ומפתח

--item = מזהה הסרטון בספריית התוכן (כמו ב-item.json). גרסה חדשה עם אותו item דורסת את הכרטיס שעוד מחכה לאישור. עם קישור, צוות שולח לספרייה לבד את המספרים של אינסטגרם
ופייסבוק – יום ושבוע אחרי הפרסום.

הכרטיס נכנס לשיחה "📱 העלאות" באפליקציה, והבעלים מקבל התראה. **שום דבר לא עולה לרשתות עד שהוא לוחץ "לאשר".**
--when = שעון ישראל (ריק = מיד אחרי האישור). סרטון = ריל, תמונה = פוסט.

המפתח ("מפתח הדלת" מהגדרות ← פייסבוק ואינסטגרם) נשמר כ-network secret בסביבה, והפרוקסי מוסיף אותו לבקשות
לשרת. לכן כאן נשלח ערך דמה (או TSEVET_DOOR_KEY אם הוגדר – רק לבדיקה מקומית). לעולם לא להדפיס את המפתח.
"""
import json
import mimetypes
import os
import subprocess
import sys
import urllib.error
import urllib.parse
import urllib.request

API = os.environ.get('TSEVET_API', 'https://tsevet-api.guygitter.workers.dev')
KEY = os.environ.get('TSEVET_DOOR_KEY', 'door_proxy-injects-the-real-key')


def request(method, path, data=None, ctype='application/json'):
    body = data if isinstance(data, (bytes, type(None))) else json.dumps(data).encode()
    headers = {'authorization': f'Bearer {KEY}', 'content-type': ctype, 'user-agent': 'tsevet-door-tool/1.0'}
    if body is not None:
        headers['content-length'] = str(len(body))
    req = urllib.request.Request(f'{API}{path}', data=body, method=method, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=300) as r:
            return json.loads(r.read() or b'{}')
    except urllib.error.HTTPError as e:
        msg = e.read().decode('utf-8', 'replace')[:300]
        sys.exit(f'שגיאה {e.code} מהשרת ({path}): {msg}')
    except urllib.error.URLError as e:
        sys.exit(f'אין חיבור לשרת ({e.reason}).')


def probe(path):
    try:
        out = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries',
                              'stream=width,height:format=duration', '-of', 'json', path],
                             capture_output=True, text=True, check=True).stdout
        j = json.loads(out)
        s = (j.get('streams') or [{}])[0]
        return {'w': s.get('width', 0), 'h': s.get('height', 0), 'dur': round(float(j.get('format', {}).get('duration', 0)))}
    except Exception:
        return {}


def send(media, caption_path, when=None, targets=None, item=None):
    ctype = mimetypes.guess_type(media)[0] or ''
    if not (ctype.startswith('video/') or ctype.startswith('image/')):
        sys.exit('צריך סרטון או תמונה')
    with open(media, 'rb') as f:
        data = f.read()
    if len(data) > 95 * 1024 * 1024:
        sys.exit('הקובץ גדול מ-95MB')
    with open(caption_path, encoding='utf-8') as f:
        text = f.read().strip()
    q = {'type': ctype, 'name': os.path.basename(media), **probe(media)}
    up = request('PUT', '/door/upload?' + urllib.parse.urlencode(q), data, ctype)
    body = {'file': up['id'], 'text': text, 'kind': 'reel' if ctype.startswith('video/') else 'post'}
    if when:
        body['when'] = when
    if targets:
        body['targets'] = targets
    if item:
        body['item'] = item
    r = request('POST', '/door/post', body)
    if r.get('replaced'):
        print(f"הכרטיס {r['id']} עודכן לגרסה החדשה (הקודמת נדרסה)" + (' (מתוזמן)' if r.get('when') else '') + ' – מחכה לאישור הבעלים.')
    else:
        print(f"נשלח כרטיס {r['id']} לשיחה \"📱 העלאות\"" + (' (מתוזמן)' if r.get('when') else '') + ' – מחכה לאישור הבעלים.')


def main():
    args = sys.argv[1:]
    cmd = args.pop(0) if args else ''
    if cmd == 'check':
        # מפתח נכון: בקשה ריקה נדחית בגלל התוכן (400) ולא בגלל המפתח (401)
        req = urllib.request.Request(f'{API}/door/post', data=b'{}', method='POST',
                                     headers={'authorization': f'Bearer {KEY}', 'content-type': 'application/json',
                                              'user-agent': 'tsevet-door-tool/1.0'})
        try:
            urllib.request.urlopen(req, timeout=60)
            print('יש חיבור ומפתח')
        except urllib.error.HTTPError as e:
            print('אין מפתח תקין (401)' if e.code == 401 else 'יש חיבור ומפתח')
        return
    if cmd == 'link' and len(args) == 2:
        r = request('POST', '/door/item', {'post': args[0], 'item': args[1]})
        print(f"הכרטיס {r['id']} מקושר ל-{r['item']}")
        return
    if cmd == 'send' and len(args) >= 2:
        when = targets = item = None
        if '--item' in args:
            item = args[args.index('--item') + 1]
        if '--when' in args:
            when = args[args.index('--when') + 1]
        if '--targets' in args:
            targets = args[args.index('--targets') + 1].split(',')
        return send(args[0], args[1], when, targets, item)
    print(__doc__)


if __name__ == '__main__':
    main()
