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
- **קודם ההוק** – לפי הסקיל `video-hooks` (`.claude/skills/video-hooks/SKILL.md`): 6–10 הוקים מ-3 סוגים לפחות, ציון ב-`hookscore.py`,
  ו-3 הטובים למשתמש לבחירה **לפני** שכותבים את שאר התסריט.
- ב-`match.json` בלוק `short.scenes`: 4–5 סצנות, **20–35 שניות**, באותו מבנה כמו `scenes`. **הסצנה הראשונה תמיד `hook`**
  (הכותרת והתמונה מלאות כבר בפריים הראשון, בלי לוגו; החתימה מופיעה רק אחרי 2 שניות). אחריה: `scoreline` או `moment` → `stats`
  (2–3 שורות) → `quote` או `moment` → `next` שהקריינות שלו נגמרת **בשאלה שמחייבת לבחור צד** (דעה, לא עובדה).
  בלי `opener` (איטי מדי לפתיחה בטיקטוק), בלי `timeline` ו-`takeaways`. ההבטחה של ההוק מתקיימת עד הסוף (לולאה פתוחה).
- לבדוק `STILL=0 $SK/scripts/render.sh en --vertical --silent` – בפריים הראשון ההוק כבר על המסך ולא נחתך.
- קריינות: `$S/audio/en_v/01.wav`... (אותו קול), ואז `$SK/scripts/render.sh en --vertical` → `out/match_en_v.mp4` (1080×1920).
  במצב לאורך אין פס פרקים, והטקסט נשאר רחוק מהשוליים (הכפתורים של טיק-טוק מכסים למטה ובצד).
- לצרף טקסט לפוסט: שורה ראשונה שתופסת, 2–3 משפטים, השאלה לתגובות, 3–5 תגיות (#MUFC #PremierLeague...).

### 7. לשמור בספריית התוכן (כל סרטון, גם לא של משחק)
כל סרטון שמסיימים נכנס ל**ספריית תוכן** (`content_library/`, https://sifriyat-tochen.pages.dev). המשתמש רושם שם צפיות ולייקים.
- לכתוב `item.json` ב-scratchpad: `id` (`<YYYY-MM-DD>-<נושא באנגלית>`), `title`, `topic` (בעברית: "ניתוח משחק", "ברונו", "פוצ׳טינו"...
  – אותו נושא = אותה מילה בדיוק), `kind`, `created`, `summary`, `videos: [{label, path, file}]` (נתיב מלא לכל mp4),
  `texts: [{label, text}]` (תיאור לטיקטוק / אינסטגרם, תגובה ראשונה, כותרת ותיאור ליוטיוב), `ai` (מה לסמן ב-AI).
- `python3 content_library/tools/library.py add item.json` (התמונה הממוזערת נלקחת מהסרטון לבד).
- לפני רעיון לסרטון חדש: `library.py get` – איזה נושא הביא יותר צפיות.
- אם הכלי מחזיר "אין חיבור" / 401 (אין מפתח או הכתובת חסומה) – לכתוב למשתמש שהסרטון עוד לא בספרייה, ושיש ליצור מפתח
  בהגדרות של האפליקציה ולשמור אותו דרך `request_credential` (לא בצ'אט).

## מבנה match.json
שדות ראשיים: `focus` (home/away – הקבוצה שלנו, צבע ההדגשה), `home` / `away` (`name`, `short` 3 אותיות, `color`, `crest`),
`score` [בית, חוץ], `competition`, `date`, `venue`, `brand` (חתימה בפינה), `images` (תיאור לכל משבצת: `ask`, `ai`), `scenes`.

לכל סצנה: `type`, `say`, `spoken`, `chapter` (פרק חדש בפס העליון; סצנה בלי – ממשיכה את הקודם), `bg` (תמונת רקע), `dim` (0–1, החשכה), `hold` (משך מינימלי בשניות).

| type | שדות |
|---|---|
| `opener` | `kicker` – שתי הקבוצות, התוצאה, תחרות ותאריך (בגרסה הארוכה) |
| `hook` | `photo`, `kicker`, `title` (3–7 מילים, `*מילה*` מודגשת), `sub` – הסצנה הראשונה בגרסה לאורך, מלאה כבר בפריים 0 |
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

## סגנון מראה (`style`, לא חובה)
`"style": "comic"` ברמה העליונה של ה-JSON (או בתוך `short`, רק לגרסה לאורך) מחליף צבעים, כותרות, עיבוד תמונות ורקעים בכל הסרטון. בלי `style` – המראה הקבוע.
בחירה: `python3 .claude/skills/video-studio/skins/pick.py united|haifa`; כל הרשימה: `pick.py list`. הכללים והבדיקה: `.claude/skills/video-studio/skins/README.md`. ב-`summary` בספרייה: `סגנון: <id>` / `סגנון: רגיל`.

## אפקטים על סצנה (`fx`, לא חובה)
בכל סצנה אפשר להוסיף `fx`: רשימה של אפקטים שנצמדים למילה הנאמרת. `at` = מספר הכתובית בסצנה (מ-1, לפי ה-`|`), `until` = עד איזו כתובית (בלי – עד סוף הסצנה).
```json
"fx": [{"kind": "circle", "x": 0.6, "y": 0.3, "r": 0.13, "at": 1}, {"kind": "slam", "text": {"he": "90+4", "en": "90+4"}, "y": 0.2, "at": 3}]
```
| kind | מה רואים | שדות |
|---|---|---|
| `slam` | מילה / מספר נוחתים על המסך כשהם נאמרים | `text` (1–2 מילים), `x`, `y` |
| `circle` | עיגול טוש שמצייר את עצמו סביב שחקן / מרחב | `x`, `y`, `r` |
| `arrow` | חץ שמצייר את עצמו (ריצה, מסירה, מרחב) | `fromX`, `fromY` → `x`, `y` |
| `cross` | X אדום על טעות / טענה שמפריכים | `x`, `y`, `r` |
| `rewind` | קלטת רצה אחורה בתחילת סצנה (כ-0.8 שנ׳) – לפני "למה זה קרה" | – |

- המיקום 0–1 על המסך (לא על התמונה, שנחתכת). **לבדוק ב-`STILL=<פריים>`** שהעיגול / החץ על הדבר הנכון, ושלא מכסים פנים, כותרת, כתובית או קרדיט צילום.
- 2–4 אפקטים לסרטון קצר, עד 2 בסצנה, ורק כשהם מסבירים משהו. לא לסמן על צילום מהלך שלא קרה בו. בסצנת אסון / מוות – בלי.
- לציין ב-`summary` בספריית התוכן אילו אפקטים היו, כדי להשוות צפיות. הקוד: `template/src/parts/fx.tsx`, זהה בשני הסקילים.

## כל שבוע אוטומטית
משימה מתוזמנת (רק אחרי שהמשתמש אישר) שבודקת בלילה אם הקבוצה שיחקה היום; אם כן – שלבים 1–3 (מחקר, תסריט, רשימת תמונות),
ואז עוצרת ומחכה לתמונות מהמשתמש. קריינות ורינדור – רק אחרי שהוא שלח / אישר.

## זכויות
- הקוד שלנו. הגופן Rubik (OFL) – `template/public/fonts/`.
- סמלים, תמונות של שחקנים וצילומי משחק שייכים למועדונים ולצלמים: בסדר לשימוש אישי; בפרסום פומבי יש סיכון לחסימה,
  ושימוש מסחרי דורש זכויות. לא להבטיח למשתמש שמותר.
