#!/usr/bin/env python3
"""מה תופס עכשיו בכדורגל, לפי נתונים ציבוריים: סרטוני טיק-טוק שעקפו את החציון של החשבון שלהם, והנצפים ביוטיוב החודש.

  scout.py united|haifa [--days 14] [--json]

בלי מפתחות ובלי הורדת סרטונים: רק רשימות (yt-dlp --flat-playlist).
"""
import argparse
import json
import subprocess
import time
import urllib.parse
from concurrent.futures import ThreadPoolExecutor
from statistics import median

PAGES = {
    'united': {'own': 'weloveunited777',
               'accounts': ['unitedpeoplestv', 'theunitedstand', 'utdfaithfuls', 'manutd'],
               'searches': ['manchester united', 'man utd fans reaction']},
    'haifa': {'own': 'fc.green.love',
              'accounts': ['maccabihaifafc', 'one.co.il', 'sport5il'],
              'searches': ['מכבי חיפה', 'ליגת העל כדורגל']},
}
MONTH_BY_VIEWS = 'CAMSBAgEEAE%253D'  # מסנן של יוטיוב: החודש האחרון, לפי צפיות


def listing(url, n):
    try:
        out = subprocess.run(['yt-dlp', '--flat-playlist', '-J', '--playlist-items', f'1-{n}', url],
                             capture_output=True, text=True, timeout=50).stdout
        return [e for e in (json.loads(out).get('entries') or []) if e]
    except (subprocess.TimeoutExpired, ValueError, AttributeError):
        return []


def one_line(text, size=110):
    return ' '.join((text or '').split())[:size]


def account(name, days, n=30):
    rows = [e for e in listing(f'https://www.tiktok.com/@{name}', n) if e.get('view_count')]
    if len(rows) < 5:
        return name, None, []
    mid = median(e['view_count'] for e in rows)
    now = time.time()
    out = []
    for e in rows:
        age = (now - (e.get('timestamp') or 0)) / 86400
        if age <= days:
            v = e['view_count']
            out.append({'account': name, 'times': round(v / mid, 1), 'views': v, 'days': round(age, 1), 'sec': e.get('duration'),
                        'comments_per_1000': round(1000 * (e.get('comment_count') or 0) / v, 1),
                        'text': one_line(e.get('description') or e.get('title')), 'url': e.get('url')})
    return name, mid, out


def search(query):
    q = urllib.parse.quote(query)
    rows = listing(f'https://www.youtube.com/results?search_query={q}&sp={MONTH_BY_VIEWS}', 60)
    rows.sort(key=lambda e: -(e.get('view_count') or 0))
    return [{'views': e.get('view_count'), 'sec': e.get('duration'), 'channel': e.get('channel'), 'title': one_line(e.get('title'))}
            for e in rows[:10]]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('page', choices=PAGES)
    ap.add_argument('--days', type=int, default=14)
    ap.add_argument('--json', action='store_true')
    a = ap.parse_args()
    p = PAGES[a.page]
    with ThreadPoolExecutor(6) as ex:
        accounts = list(ex.map(lambda n: account(n, a.days), [p['own'], *p['accounts']]))
        videos = dict(zip(p['searches'], ex.map(search, p['searches'])))
    if a.json:
        print(json.dumps({'accounts': accounts, 'youtube': videos}, ensure_ascii=False, indent=1))
        return
    for name, mid, rows in accounts:
        if mid is None:
            print(f'\n@{name}: לא נטען, או פחות מ-5 סרטונים')
            continue
        print(f"\n@{name}{' (שלנו)' if name == p['own'] else ''} – חציון {mid:,.0f} צפיות")
        for r in sorted(rows, key=lambda r: -r['times'])[:8]:
            print(f"  פי {r['times']:<5} {r['views']:>9,} | לפני {r['days']} ימים | {r['sec']} שנ׳ | {r['comments_per_1000']} תגובות ל-1000 | {r['text']}")
    for q, rows in videos.items():
        print(f'\nיוטיוב, הנצפים החודש: {q}' + ('' if rows else ' – לא נטען'))
        for r in rows:
            print(f"  {r['views'] or 0:>9,} | {r['sec']} שנ׳ | {r['channel']} | {r['title']}")


if __name__ == '__main__':
    main()
