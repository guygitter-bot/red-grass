---
name: video-effects
description: >-
  10 effects for a "talking to camera" video (one person, from the chest up): the person is cut out of the background
  in every frame and the effect is drawn behind or around them - reel-fan (a fan of reels opens above the head),
  frame-break (the video shrinks into a reel frame and the head pops out of it), headline-wall (newspaper clippings
  stick to the wall), envelope-tumble (an envelope falls and reels slide out), glass-type (a huge glossy pink word behind
  the head), couch-wall (a wall of reels), ui-world (you inside a chat screen, a command types itself), paper-cut
  (you become a sticker in a scrapbook), orbit (phones orbit around you), ferris-wheel (a big wheel with reels behind you).
  Use when the user attaches a video and says /video-effects, "אפקט", "אפקטים לסרטון", "מניפה", "הראש יוצא מהמסגרת",
  "גזירי עיתון", "מעטפה", "אותיות זכוכית", "קיר רילים", "מדבקה", "טלפונים מסתובבים", "גלגל ענק", or names an effect above.
---

# video-effects

עשרה אפקטים לסרטון שבו מישהו מדבר למצלמה. הדמות נגזרת מהרקע בכל פריים, והאפקט מצויר מאחוריה (או סביבה) –
הכול כאן, בלי שירות חיצוני ובלי עלות. הרעיונות בהשראת רשימה שפורסמה באתר hodaya-ai.com; הקוד והעיצוב שלנו.

| שם | מה רואים | קלט אופציונלי |
|---|---|---|
| `reel-fan` | מניפה של 9 רילים נפתחת בחצי עיגול מעל הראש | `--reels` (9) |
| `frame-break` | הסרטון מתכווץ לכרטיס ריל עם לב/תגובה/שיתוף, הרקע מחשיך, והראש יוצא מעל הכרטיס | – |
| `headline-wall` | גזירי עיתון עם כותרות נדבקים על הקיר מאחור | `--text "כותרת 1 / כותרת 2 / ..."` (עד 6) |
| `envelope-tumble` | מעטפה חומה נופלת ומתהפכת, נעצרת מעל הראש, נפתחת ו-5 רילים מחליקים ממנה | `--reels` (5) |
| `glass-type` | מילה ענקית באותיות ורודות מבריקות מאחורי הראש, נכנסת בקפיצה | `--text "השם"` |
| `couch-wall` | קיר שלם של רילים ממלא את הרקע, אחד אחרי השני | `--reels` (12) |
| `ui-world` | מסך צ'אט כהה, הסרטון בכרטיס והראש יוצא ממנו, קבצים נכנסים לתיבה ונכתבת פקודה | `--text "/video-effects"`, `--title "ברכה"`, `--reels` (6) |
| `paper-cut` | הדמות הופכת למדבקה עם שוליים לבנים על דף קרטון עם פתקים, נייר דבק ומדבקות; משפט מאותיות גזורות מעל הראש | `--text "המשפט"` |
| `orbit` | 4 טלפונים עם רילים מסתובבים סביב הדמות בגובה החזה (מלפנים גדולים, מאחור מוסתרים) | `--reels` (4) |
| `ferris-wheel` | גלגל ענק לבן עם נורות מסתובב לאט מאחור, ובכל קרון ריל | `--reels` (8) |

## מה לעשות
1. מצא את הקבצים שצורפו: `ls -t /root/.claude/uploads/*/*`. הסרטון (.mp4/.mov) + צילומי מסך של רילים (אם יש).
2. אם המשתמש לא בחר אפקט – הצג את הטבלה בקצרה ושאל איזה. אם האפקט צריך טקסט (כותרות / שם / משפט) ולא נכתב – שאל.
   **אפקט אחד בכל פעם** (קל לתקן; אפשר אחר כך להריץ אפקט נוסף על הפלט).
3. התקנה (פעם בשיחה, כחצי דקה): `pip install -q ai-edge-litert`. מודל הגזירה (16MB) יורד לבד בפעם הראשונה.
4. **קודם פריים לדוגמה** ולחכות לאישור:
```bash
mkdir -p /tmp/video-out
python3 /home/user/red-grass/.claude/skills/video-effects/effects.py CLIP.mp4 --effect reel-fan --preview 2 --out /tmp/video-out/preview.png
```
   שלח את ה-PNG עם `SendUserFile` ושאל אם להמשיך.
5. אחרי אישור – רינדור מלא (כ-6 שניות עבודה לכל שנייה של אפקט):
```bash
python3 /home/user/red-grass/.claude/skills/video-effects/effects.py CLIP.mp4 --effect reel-fan --reels r1.jpg r2.jpg ... --out /tmp/video-out
```
   אפשרויות: `--start 0 --end 3` (מתי האפקט מופיע ונעלם; `--end -1` = עד סוף הסרטון). בלי `--reels` לוקחים פריימים מהסרטון עצמו.
6. שלח את שורת `OUTPUT:` עם `SendUserFile` (`display: "render"`). ענה בעברית פשוטה וקצרה, ואיך לבקש שינוי
   ("עד הסוף", "משנייה 5", "כותרות אחרות").

## מגבלות
- הכי טוב: מצלמה יציבה (חצובה), אדם אחד מהחזה ומעלה באמצע, קצת מקום מעל הראש. מיקום האפקט נקבע לפי הראש בפריים הראשון של האפקט.
- הגזירה מהירה ולא מושלמת: בשיער פזור או ברקע בצבע דומה לבגדים הקצוות יכולים להיות מעט מחוספסים.
- הפלט תמיד 1080x1920 (חיתוך מרכזי), yuv420p, עם הסאונד המקורי.
- אין אייקונים / לוגו של חברות אמיתיות – הכול מצויר כאן (לב, בועה, חץ; מסך צ'אט כללי).
