---
name: story-video
description: Faceless documentary-style STORY video for YouTube (5-8 min, 16:9) plus a 45-75 s vertical cut for Reels / TikTok / Shorts, from one story file - deep research with two sources per fact, a script with a hook in the first 10 seconds and a new open loop about every minute, narration, steady background music, illustrated AI stills animated in code (camera moves, route map, date card, counters, names roll, timeline, tags and place/time stamps), and three thumbnail options (A/B/C) to choose from. Our own skill (Remotion + Python). Use when the user asks for a story / documentary / "סיפור" / history video (e.g. a club's historic event), or "the new style" of videos.
---

# story-video – סרטון סיפור תיעודי (יוטיוב ארוך + גרסה קצרה לאורך)

סקיל שלנו (נכתב במאגר הזה, בלי קוד מסקילים אחרים; הבסיס הטכני – מ-`match-video` שלנו). Remotion + Python + ffmpeg + Pillow.
קובץ אחד לסיפור (`story.json`) → `story_en.mp4` (1920×1080, 5–8 דק׳) + `story_en_v.mp4` (1080×1920, 45–75 שנ׳) + 3 תמונות שער.

**לכתוב למשתמש בעברית, פשוט וקצר.** הסרטון עצמו באנגלית (קהל רחב יותר); עברית אפשרית (`--lang he`).
המאגר ציבורי: פרויקט הסיפור, התמונות והסרטונים – רק ב-scratchpad, לא ב-commit.

## השיטה (למה זה עובד)
1. **סיפור אמיתי עם מתח**, לא רשימת עובדות: מה קרה, למה זה חשוב, ומה אף אחד לא ידע אז.
2. **הוק ב-10 השניות הראשונות** – הרגע הכי חזק בסיפור (או שאלה שאין לה תשובה עדיין), ורק אחר כך "איך הגענו לכאן".
3. **לולאה פתוחה בערך כל דקה** – כל פרק נגמר במשפט שמבטיח משהו בהמשך ("But the plane wasn't done yet.",
   "What happened next would take ten years to answer."). כל פרק = `chapter` חדש.
4. **שער (תמונה + 2–4 מילים)** הוא חצי מההצלחה: 3 אפשרויות, המשתמש בוחר (ביוטיוב: "Test & compare" מריץ את שלושתן).
5. **תמונה משתנה כל 4–8 שניות** – אף פעם לא מסך סטטי: תמונות עם תנועת מצלמה, ובין לבין כרטיסי קוד (תאריך, מפה, מספר, ציר שנים).

## תהליך

### 1. מחקר (בלי לנחש)
- WebSearch, כמה חיפושים בבת אחת. **כל עובדה משני מקורות לפחות** (אתר המועדון, BBC, Guardian, Britannica, מוזיאון, דו"ח רשמי).
  כשמקורות חלוקים – לבחור את הרשמי, או לנסח בזהירות ("about 22", "a house, then a hut"). בלי "אגדות" שיש להן מקור אחד.
- ציטוט – רק מילה במילה ממקור מדווח, אחרת בלי ציטוט.
- לשמור `research.md` בתיקיית הסיפור: עובדה + קישורים.
- **אסון / מוות:** טון מכבד. בלי תיאורים גרפיים, בלי גופות או פצועים בתמונות, בלי "קליקבייט" על מותם של אנשים. רשימת השמות (`names`) – בשקט.

### 2. תסריט → אישור המשתמש (לפני כל קרדיט)
```bash
SK=$PWD/.claude/skills/story-video          # משורש המאגר
S=<scratchpad>/story-<slug>
$SK/scripts/new_story.sh $S                 # מעתיק תבנית, מתקין (NODE_MODULES=<נתיב> לחסוך התקנה), בונה דוגמה
```
- לכתוב `$S/story.json` (מבנה למטה; דוגמה: `examples/sample_story.json`). ארוך: 5–8 פרקים, 35–60 סצנות, 650–1000 מילים.
- קצר (`short.scenes`): 6–10 סצנות – ההוק, 3–4 רגעים חזקים, וסיום בשאלה לתגובות או "Full story on our YouTube".
  **ההוק לפי הסקיל `video-hooks`** (6–10 אפשרויות, ציון ב-`hookscore.py`, 3 הטובות למשתמש לבחירה). הסצנה הראשונה בקצר – `hook`
  עם `bg` (תמונה): מלאה כבר בפריים 0, פותחת ברגע השיא ולא בהתחלה הכרונולוגית; החתימה מופיעה רק אחרי 2 שניות.
  גם כל חלק בסדרה בהמשכים נפתח ב-`hook` משלו. בדיקה: פריים 0 (`npx remotion still ... --frame=0`).
- `say`: הקריינות, `|` מפריד בין כתוביות (≤ 55 תווים). `spoken`: אותו טקסט לקריין, מספרים במילים, באותו מספר `|`.
- **לשלוח למשתמש את התסריט המלא** (קריינות + כל טקסט על המסך) ואת הערכת הקרדיטים, ולחכות לאישור.
- בדיקת מבנה בחינם: `$SK/scripts/render.sh en --silent` (משכים לפי אורך הטקסט).

### 3. תמונות (Creative Claw, קרדיטים – אחרי האישור)
```bash
python3 $SK/scripts/images.py $S/story.json --project $S
```
- כל `img:<שם>` הוא משבצת; ב-`images` לכל שם: `ai` (פרומפט) או `ask` (רק המשתמש מספק).
- `generate_image` (קודם `get_model_params`), 16:9, **סגנון אחד לכל הסרטון** (למשל "painted editorial illustration, muted
  cinematic colors, film grain") – לכתוב אותו בכל פרומפט. **בלי טקסט, לוגואים, ספונסרים, ובלי פנים של אנשים אמיתיים** –
  דמויות מרחוק / מאחור / בצללית, חפצים, מקומות, מזג אוויר. 10–16 תמונות לסרטון ארוך: כל תמונה משמשת פעמיים-שלוש
  בתנועות מצלמה שונות (`move`). את הקצר בונים מאותן תמונות (נחתכות לאורך לבד).
- לשמור ל-`$S/public/img/<שם>.jpg`. משבצת ריקה לא שוברת כלום.

### 4. קריינות ומוזיקה
- קובץ לכל סצנה שיש בה `say`, לפי הסדר: `$S/audio/en/01.wav`... ולקצר `$S/audio/en_v/01.wav`... (סצנה בלי `say` לא נספרת).
- הקול שלנו: `speech/gemini-3.8-flash-tts`, `fenrir`, סגנון לסיפור: "measured British documentary narrator, warm, serious,
  building tension, never shouting". אפשר לשלוח כמה סצנות בקריאה אחת ולחתוך בשתיקות – אבל קובץ לכל סצנה פשוט יותר.
- מוזיקה **חובה**: ElevenLabs (`music/elevenlabs-music-v2.5`) – רקע תיעודי-דרמטי, אנרגיה קבועה מההתחלה (בלי פתיחה שקטה),
  בלי שירה. לשמור כ-`$S/audio/music.mp3`. `build.py` מערבב אותה לבד מתחת לקריין בעוצמה קבועה (נמתחת / חוזרת בלופ אם קצרה).
  לבדוק: `ffmpeg -ss 30 -t 1 -i out/story_en.mp4 -af volumedetect -f null -` גם באמצע וגם בסוף.

### 5. רינדור ובדיקה
```bash
cd $S
STILL=900 $SK/scripts/render.sh en          # פריים בודד → out/still_en.png
$SK/scripts/render.sh en                    # → out/story_en.mp4 (בערך 3 דקות לדקת סרטון)
$SK/scripts/render.sh en --vertical         # → out/story_en_v.mp4
```
לבדוק כמה פריימים (תגית / חותמת / כתובית לא עולות אחת על השנייה), ואז `SendUserFile`. הפלט כבר yuv420p.

### 6. תמונות שער (A / B / C)
- 3 תמונות AI **שונות באמת** (רגע אחר / זווית אחרת / רגש אחר), 16:9, בלי טקסט, ועם מקום ריק בצד לכותרת.
- `python3 $SK/scripts/thumb.py <תמונה> $S/thumbs/A.jpg --title "THE *THIRD* ATTEMPT" --tag "1958" --side left`
  (`*מילה*` = בצבע ההדגשה; `--vertical` לשער של רילס). 2–4 מילים שלא חוזרות על הכותרת של הסרטון.
- לשלוח את שלושתן; המשתמש בוחר, או מעלה את שלושתן ל-"Test & compare" ביוטיוב.

### 7. פרסום וספרייה
- טקסטים: כותרת ליוטיוב (≤ 60 תווים, סקרנות בלי שקר), תיאור עם פרקים (`0:00 ...` – הזמנים מ-`src/data/video.json` → `chapters`),
  טקסט לרילס/טיקטוק + השאלה לתגובות, 3–5 תגיות. סימון AI: "AI-generated illustrations".
- הקצר לאינסטגרם/פייסבוק – דרך הדלת של צוות (`tsevet/tools/post.py send ... --item <id>`), רק אחרי אישור בכרטיס.
- הספרייה: `content_library/tools/library.py add item.json` (כמו בשלב 7 של `match-video`), `topic`: "סיפור".

### 8. סדרה בהמשכים לטיקטוק (PART 1/5, 2/5...)
- מחלקים את הסצנות של הגרסה הארוכה ל-4–6 חלקים של 60–90 שניות, לפי הפרקים. כל חלק נגמר רגע לפני התשובה (שאלה / משפט מותח).
- לכל חלק: משפט פתיחה קצר ("Part two. ...") ומשפט סיום ("Part three, tomorrow. Follow, so you don't miss it.") – **להציג למשתמש ולקבל אישור** לפני הקריינות.
- `story_pN.json` = עותק של story.json עם `short.scenes` = [פתיחה] + סצנות החלק + [סיום] ו-`"part": "PART N/5"` (תגית קבועה בראש המסך).
  הקריינות: `audio/en_pN/NN.wav` (קישורים לקבצים של הגרסה הארוכה + המשפטים החדשים), ולפני כל בנייה `ln -sfn en_pN audio/en_v`, ואז
  `build.py story_pN.json --lang en --project . --vertical` + `npx remotion render` (כמו ב-`render.sh`).
- **מפה בלאורך:** תמונת 16:9 נחתכת וערים נופלות מחוץ למסך – לייצר מפה 9:16 נפרדת ולמקם את הנקודות מחדש (לבדוק בפריים).
- מעלים חלק ביום, באותה שעה. בכיתוב: "Part N/5" + "Follow for part N+1". לענות לתגובות לפני החלק הבא.

## מבנה story.json
שדות ראשיים: `title`, `accent` (צבע הדגשה), `brand` (חתימה בפינה), `images`, `scenes`, `short.scenes`.

לכל סצנה: `type`, `say`, `spoken`, `chapter` (פרק חדש בפס העליון), `bg` (תמונת רקע), `dim` (0–1), `hold` (משך מינימלי בשניות),
`tone` (`archive` = ספיה + גרעין – לסיפורים מהעבר), `tag` (מילים קצרות על פס אדום: "THIRD ATTEMPT"), `stamp` (מקום/שעה, נכתב
כמו מכונת כתיבה: "MUNICH-RIEM · 15:03").

| type | שדות |
|---|---|
| `hook` | `kicker`, `title` (`*מילה*` מודגשת), `sub` – לפתיחה ולתחילת פרק. כשהיא הראשונה בסרטון – הכול מלא בפריים 0; באמצע – נכנס מילה אחרי מילה |
| `shot` | `photos` (רשימה – מתחלפות בתוך הסצנה) או `photo`, `move` (in/out/left/right/up/down), `title`, `text` |
| `date` | `date`, `time`, `place` |
| `map` | `title`, `points: [{label, x, y}]` (0–1 על המסך), `plane` (true/false). עם `bg` של מפה – לכוון את הנקודות אליה |
| `count` | `value`, `prefix`, `suffix`, `label`, `sub` |
| `names` | `title`, `names: [{name, role}]`, `note` |
| `quote` | `text` (רק מילה במילה), `who`, `role`, `photo` |
| `years` | `title`, `items: [{year, text}]` (3–5) |
| `question` | `title`, `sub` – סיום |

סוג סצנה חדש: רכיב ב-`template/src/scenes/story.tsx`, שורה ב-`SCENES` ב-`Film.tsx` וטיפוס ב-`types.ts`.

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

## עלות משוערת (Creative Claw)
תמונות 12 קרדיטים ליחידה (10–16 + 3 לשער), קריינות ~4 לקטע, מוזיקה 8–17 לקטע. סרטון ארוך + קצר: בערך 200–300 קרדיטים.
הרינדור עצמו בחינם. **תמיד להגיד למשתמש את ההערכה ולחכות לאישור לפני יצירה.**

## זכויות
- הקוד שלנו. הגופן Rubik (OFL) – `template/public/fonts/`.
- איורי AI – בלי סמלים, לוגואים או פנים של אנשים אמיתיים. צילומי ארכיון – רק אם למשתמש יש זכות להשתמש בהם.
