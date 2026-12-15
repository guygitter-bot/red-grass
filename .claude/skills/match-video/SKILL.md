---
name: match-video
description: Weekly football match-analysis video in Hebrew AND English from one data file - research the finished match from many sources, write a bilingual script, ask the user for the photos it needs (crests, players, key moments) and generate atmosphere images with AI, narrate, and render two broadcast-style animated videos (dark pitch background, chapter rail, live score bug, stats bars, goal timeline, player of the match, table, takeaways, next fixture). Our own skill (Remotion + Python). Use when the user asks for a match analysis / סיכום משחק / ניתוח משחק video, or when the weekly scheduled task fires after a match.
---

# match-video – סרטון ניתוח משחק (עברית + אנגלית)

סקיל שלנו (נכתב במאגר הזה, בלי קוד מסקילים אחרים). Remotion (רישיון חינמי ליחידים ולחברות עד 3 עובדים) + Python + ffmpeg.
קובץ נתונים אחד למשחק (`match.json`) → שני סרטונים: `match_he.mp4` (מימין לשמאל) ו-`match_en.mp4`.

**לכתוב למשתמש בעברית, פשוט וקצר.** המאגר ציבורי: פרויקט המשחק, התמונות של המשתמש והסרטונים – רק ב-scratchpad, לא ב-commit.

## תהליך לכל משחק

### 1. מחקר (בלי לנחש)
- למצוא את המשחק שהסתיים (WebSearch, כמה חיפושים בבת אחת): תוצאה, מבקיעים ודקות, כרטיסים, חילופים, סטטיסטיקות
  (החזקה, בעיטות, למסגרת, xG, קרנות), הטבלה אחרי המחזור, המשחק הבא, ציטוטים של המאמן / שחקנים.
- **כל עובדה מלפחות שני מקורות** (אתר המועדון / הליגה, BBC, ESPN, Sky, Guardian, אתרי סטטיסטיקה). כשמקורות חלוקים – לבחור את הרשמי ולציין.
  xG משתנה בין ספקים – לכתוב באיזה ספק השתמשנו. ציטוט רק מילה במילה ממקור מדווח, אחרת לא לשים ציטוט.
- לשמור `research.md` בתיקיית המשחק: כל נתון + קישור + תאריך. ניתוח ("ההגנה חלשה") מנוסח כדעה ונשען על נתון.

### 2. פרויקט ותסריט
```bash
SK=$PWD/.claude/skills/match-video          # משורש המאגר
S=<scratchpad>/match-<date>-<opponent>
$SK/scripts/new_match.sh $S                 # מעתיק תבנית, מתקין, בונה את הדוגמה
```
לכתוב את `$S/match.json` (מבנה למטה; דוגמה מלאה: `examples/sample_match.json`). 8–10 סצנות, 60–100 שניות.
- `say`: הקריינות, `|` מפריד בין כתוביות. כתובית ≤ 55 תווים.
- `spoken` (לא חובה): אותו טקסט לקריין, עם מספרים במילים ("שתיים אחת"), באותו מספר של `|`.
- כל טקסט: מחרוזת אחת או `{"he": ..., "en": ...}`. כותבים את שתי השפות במקביל, כל אחת בניסוח טבעי (לא תרגום מילולי).

### 3. תמונות – קודם לשאול את המשתמש
```bash
python3 $SK/scripts/images.py $S/match.json --project $S
```
- לשלוח למשתמש את רשימת "לבקש מהמשתמש" (ממוספרת, בעברית), ולחכות. תמונה שהגיעה → `$S/public/img/<שם>.jpg|png`
  (סמל: PNG שקוף, אם יש). אפשר לחתוך / להסיר רקע לבן עם Pillow.
- משבצות עם `ai` שהמשתמש לא שלח → Creative Claw `generate_image` (קודם `get_model_params`; 16:9). **בלי סמלים, לוגואים,
  טקסט או פנים של שחקנים אמיתיים** – רק אווירה, אצטדיון, קהל, כדור. להגיד למשתמש כמה קרדיטים זה עולה לפני.
- משבצת שנשארה ריקה לא שוברת כלום: סמל → עיגול עם הקיצור, תמונת שחקן → סמל הקבוצה, רגע מפתח → רקע המגרש.

### 4. קריינות (Creative Claw, עולה קרדיטים – להעריך קודם עם `estimate_generation`)
- קובץ לכל סצנה שיש בה `say`, לפי הסדר: `$S/audio/he/01.wav`, `02.wav`... (סצנה בלי `say` לא נספרת). הטקסט: `spoken` אם יש, אחרת `say`, בלי `|`.
- עברית: `speech/gemini-3.8-flash-tts`, הקול "Eitan the Narrator" (`voice_hkpuo7p70xmj`), סגנון:
  "energetic Israeli sports analyst, confident, clear". אנגלית: אותו מודל, הקול `fenrir`, סגנון
  "energetic British football analyst, confident, punchy broadcast delivery" (לשמור עליו בכל השבועות).
- להמיר ל-wav עם ffmpeg אם הגיע mp3. `build.py` מודד את האורך ומצמיד את הכתוביות לשתיקות.

### 5. בדיקה ורינדור
```bash
cd $S
STILL=300 $SK/scripts/render.sh he      # פריים בודד → out/still_he.png
$SK/scripts/render.sh he                # → out/match_he.mp4 (בערך 3 דקות לדקת סרטון)
$SK/scripts/render.sh en
```
`--silent` = בלי קריינות (בדיקת מבנה בחינם). לבדוק פריימים משתי השפות (מספרים כמו "2–1" לא מתהפכים בעברית), ואז
`SendUserFile` לשני הסרטונים. הפלט כבר yuv420p.

### 6. גרסה קצרה לאורך (טיק-טוק / רילס, באנגלית)
- ב-`match.json` בלוק `short.scenes`: 5–6 סצנות, 30–45 שניות, באותו מבנה כמו `scenes`. הסדר המומלץ: `opener` עם `kicker`
  שתופס (נתון מפתיע, למשל "25 shots. 1 goal.") → `scoreline` → `stats` (2–3 שורות) → `quote` או `moment` → `table` → `next`
  שהקריינות שלו נגמרת **בשאלה שמזמינה תגובות** (דעה, לא עובדה). בלי `timeline` ו-`takeaways` – ארוכים מדי.
- קריינות: `$S/audio/en_v/01.wav`... (אותו קול), ואז `$SK/scripts/render.sh en --vertical` → `out/match_en_v.mp4` (1080×1920).
  במצב לאורך אין פס פרקים, והטקסט נשאר רחוק מהשוליים (הכפתורים של טיק-טוק מכסים למטה ובצד).
- לצרף טקסט לפוסט: שורה ראשונה שתופסת, 2–3 משפטים, השאלה לתגובות, 3–5 תגיות (#MUFC #PremierLeague...).

### 7. לשמור בספריית התוכן (כל סרטון, גם לא של משחק)
כל סרטון שמסיימים נכנס ל"ספריית תוכן – We Love United": Artifact פרטי ב-claude.ai,
slug `3688598c-5013-4d18-8df8-2f1a54b0d209` (https://claude.ai/artifact/7jZubGJaFJZenwUByn5YQ8). המשתמש רושם שם צפיות ולייקים.
- `upload_asset` (כלי claude-artifacts): כל קובץ mp4 + תמונה ממוזערת (`ffmpeg -ss 2 -i X -frames:v 1 -vf scale=540:-2 thumb.jpg`).
- `db_write` (op `set`) ל-`items/<YYYY-MM-DD>-<נושא>` עם: `title`, `topic` (נושא בעברית: "ניתוח משחק", "ברונו", "פוצ׳טינו"... –
  אותו נושא = אותה מילה בדיוק), `kind`, `created`, `order` (גדול מהקודם), `thumb` (מזהה), `summary`,
  `videos: [{label, asset, file}]`, `texts: [{label, text}]` (תיאור לטיקטוק / אינסטגרם, תגובה ראשונה, כותרת ותיאור ליוטיוב), `ai` (מה לסמן ב-AI).
- **לא לגעת ב-`stats/*`** – שם הנתונים שהמשתמש רושם. לפני רעיון לסרטון חדש: `db_query` על `stats` ו-`items` כדי לראות איזה נושא הביא יותר צפיות.
- אם אין גישה לכלי claude-artifacts (למשל במשימה המתוזמנת) – לכתוב בסוף הדיווח שהסרטון עוד לא בספרייה.

## מבנה match.json
שדות ראשיים: `focus` (home/away – הקבוצה שלנו, צבע ההדגשה), `home` / `away` (`name`, `short` 3 אותיות, `color`, `crest`),
`score` [בית, חוץ], `competition`, `date`, `venue`, `brand` (חתימה בפינה), `images` (תיאור לכל משבצת: `ask`, `ai`), `scenes`.

לכל סצנה: `type`, `say`, `spoken`, `chapter` (פרק חדש בפס העליון; סצנה בלי – ממשיכה את הקודם), `bg` (תמונת רקע), `dim` (0–1, החשכה), `hold` (משך מינימלי בשניות).

| type | שדות |
|---|---|
| `opener` | `kicker` – שתי הקבוצות, התוצאה, תחרות ותאריך |
| `scoreline` | `title`, `goals: [{min, side, who, note}]` |
| `timeline` | `title`, `events: [{min, side, kind: goal/yellow/red/sub/var, who}]`, `length` (90 / 120) |
| `stats` | `title`, `rows: [{label, home, away, unit}]` |
| `moment` | `photo`, `min`, `title`, `text` – תמונה מלאה ברקע |
| `player` | `photo`, `side`, `name`, `role`, `rating`, `facts: []` |
| `quote` | `photo`, `who`, `role`, `text` |
| `table` | `title`, `rows: [{pos, team, played, pts, focus, photo}]` (`photo` – תמונה עגולה ליד השם) |
| `takeaways` | `title`, `items: []` (2–4) |
| `next` | `opponent`, `short`, `crest`, `date`, `competition`, `venue` |

סוג סצנה חדש: רכיב ב-`template/src/scenes/`, שורה ב-`SCENES` ב-`Film.tsx` וטיפוס ב-`types.ts`.

## כל שבוע אוטומטית
משימה מתוזמנת (רק אחרי שהמשתמש אישר) שבודקת בלילה אם הקבוצה שיחקה היום; אם כן – שלבים 1–3 (מחקר, תסריט, רשימת תמונות),
ואז עוצרת ומחכה לתמונות מהמשתמש. קריינות ורינדור – רק אחרי שהוא שלח / אישר.

## זכויות
- הקוד שלנו. הגופן Rubik (OFL) – `template/public/fonts/`.
- סמלים, תמונות של שחקנים וצילומי משחק שייכים למועדונים ולצלמים: בסדר לשימוש אישי; בפרסום פומבי יש סיכון לחסימה,
  ושימוש מסחרי דורש זכויות. לא להבטיח למשתמש שמותר.
