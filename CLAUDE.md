# הנחיות לעבודה במאגר

## תקשורת
- לכתוב למשתמשת **רק בעברית**, בשפה פשוטה ולא טכנית. היא לא מתכנתת ואין לה גישה ל-GitHub.
- הודעות commit ותיאורי PR: התיאור בעברית, הודעת ה-commit באנגלית.

## חיסכון במכסה
- לבחור את המודל הקטן ביותר שמתאים למשימה, ולהעביר אליו את העבודה (subagent עם מודל מתאים):
  - שינוי קטן (טקסט, צבע, כפתור, באג ממוקד) – המודל הקטן והזול ביותר.
  - פיצ'ר בינוני (מסך, שדה חדש, שינוי בכמה קבצים) – מודל בינוני.
  - רגיש (סנכרון, שרת, אבטחה, התראות, פתרון התנגשויות) – המודל הנוכחי.
- **Opus 5.6 כיועץ** (`.claude/skills/fable-advisor`): Opus 5.6 לא עושה את העבודה – הוא יועץ (`advisorModel` ב-`.claude/settings.json`).
  המבצע עדיף Sonnet (`/model sonnet`); פונים ליועץ לפני עבודה של ממש, כשנתקעים ולפני שמסיימים.
- לקרוא רק את הקבצים שהשינוי צריך. לא לסרוק את כל המאגר.
- תשובות קצרות.

## אפליקציית "סדר" (`seder/`)
אפליקציית משימות בעברית (RTL) למשתמשת אחת. **לקרוא קודם את `seder/README.md`** – שם מתואר הכול.
- `seder/web` – האפליקציה (React + Vite + Tailwind). עולה ל-https://seder-tasks.pages.dev.
- `seder/api` – שרת (Cloudflare Worker + Durable Object): סנכרון, סיסמה, התראות, בקשות לשינוי.
- עלייה לאוויר: אוטומטית אחרי מיזוג ל-main (`.github/workflows/seder.yml`).

### לפני כל שינוי
- **לבדוק אם יש PR פתוח מענף `seder/request-*`** (בקשות שנשלחו מתוך האפליקציה). אם הוא נוגע באותם קבצים –
  לשלב אותו בענף העבודה (merge) כדי שלא תהיה התנגשות, ולספר למשתמשת.
- לעבוד מעל `origin/main` העדכני.

### כללים בקוד
- הכול חייב לעבוד **בטלפון ובמחשב** (מסך רחב: `lg:`), **ובמצב לילה**: רקעים עם `bg-card` / `bg-page`, לא `bg-white`.
- לא לשבור נתונים קיימים: שדה חדש במשימה חייב לעבוד גם במשימות ישנות שאין להן אותו (הנתונים מסתנכרנים בין מכשירים).
- `useEffect` תמיד עם גוף בסוגריים מסולסלים (פונקציה שמחזירה ערך גרמה לקריסה ב-Chrome החדש).
- הערות בקוד בעברית, באותו סגנון כמו הקוד הקיים.

### בדיקה לפני שליחה
- `cd seder/web && npm test && npm run build`
- `cd seder/api && npm test`
- לשינוי במסכים: לבדוק בדפדפן (Playwright מותקן; לבנות עם `VITE_API_URL` לשרת מקומי).

### אחרי שה-PR מוכן
- לתת למשתמשת **קישור למיזוג** ולהסביר במשפט מה לבדוק אחרי העלייה (בדרך כלל: לסגור ולפתוח את האפליקציה).
- PR שנפתח בשיחה ממוזג ב-GitHub. בקשות שנשלחו מתוך האפליקציה מאושרות מתוך האפליקציה.

## שאר האפליקציות במאגר
לכל אחת: לקרוא קודם את ה-README שלה. כללים מיוחדים שנקבעו בשיחות אחרות – לבקש מאותה שיחה להוסיף כאן.

### ביס – ניקוד אוכל (`points_tracker/`)
- תיאור: `points_tracker/README.md`. האפליקציה ב-`points_tracker/web`, השרת ב-`points_tracker/proxy`.
- עלייה: `bis-deploy.yml` – **staging** (ענף `staging` → https://staging.bis-app.pages.dev) לפני **production**
  (main → https://bis-app.pages.dev). בקשות תיקון מתוך האפליקציה: `bis-fix.yml` (ענפים `bis-fix/*`).
- סוכן המאכלים: `points-agent.yml`. הנוסחה זהה ב-`web/src/lib/points.js`, ב-`points.py` וב-`mat_kon/web/src/lib/bis.js` – לשנות בכולם.

### ביסים – הגרסה המסחרית (`bisim/`)
- תיאור: `bisim/README.md`. אפליקציה נפרדת לגמרי מ"ביס" (קוד, שרת `bisim-api`, מאגר ומכשירים משלה) → https://bisim.pages.dev.
- עלייה: `bisim.yml` אחרי מיזוג ל-main (בודק ובונה גם ב-PR). שינוי בביס לא עובר לביסים לבד, ולהפך.
- **בלי שומרי משקל:** נוסחת "ביסים" משלנו (`bisim/web/src/lib/bites.js`: אנרגיה עם הנחה על חלבון וסיבים). לא להשתמש
  בנוסחת PointsPlus, ולא בשמות, במונחים ("נקודות", Points) או בטבלאות ניקוד של שומרי משקל – לא בקוד, לא בממשק,
  לא בשיווק ולא בהנחיות לסוכן.

### mat-kon – מתכונים (`mat_kon/`)
ספר מתכונים בעברית (RTL, PWA) למשפחה. **לקרוא קודם את `mat_kon/README.md`**.
- `mat_kon/web` – האפליקציה (React + Vite + Tailwind) → https://mat-kon.pages.dev.
- `mat_kon/api` – שרת (Cloudflare Worker + Durable Objects: `RecipeBook` לכל ספר, `Accounts` אחד) → https://mat-kon-api.guygitter.workers.dev.
- עלייה: `mat-kon.yml` אחרי מיזוג ל-main (בודק ובונה גם ב-PR).

#### עבודה מול המשתמש
- **רעיונות ושדרוגים שלא בוצעו:** `mat_kon/IDEAS.md`. כל הצעה שלא מבצעים מיד – נכנסת לשם; מה שבוצע – יוצא משם.
  כשהמשתמש שואל "מה יש לנו ברעיונות" – לקרוא משם ולסכם.
- לענות **רק בעברית**, פשוט וקצר.
- "תבנה ותמזג": לבנות, לבדוק, לפתוח PR, **למזג בעצמך**, ואחר כך לבדוק שהעלייה (`mat-kon.yml` על main) הצליחה ולדווח –
  כולל "לסגור ולפתוח את האפליקציה מחדש". כשמבקשים רק דעה ("מה דעתך?") – להציע ולחכות לאישור.
- כשהמשתמש צריך לעשות משהו בעצמו (Google Cloud, סוד ב-GitHub) – לחלק לצעדים קצרים עם קישורים ישירים.

#### סודות ואבטחה
- מפתחות רק כסודות ב-GitHub, לעולם לא בקוד: `ANTHROPIC_API_KEY`, `CHEAPERSAL_API_KEY`, `GOOGLE_CLIENT_ID`, `OWNER_PASSWORD`,
  `OWNER_EMAIL`, `GOOGLE_TTS_KEY`. לא לבקש סיסמאות או מפתחות בצ'אט. לא לחבר חשבונות רשתות חברתיות של משתמשים.
- מפתח החתימה לאנדרואיד: רק ב-R2 (`mat-kon-backups/signing/upload.jks`) + סוד `ANDROID_KEYSTORE_PASSWORD`. לעולם לא במאגר, ב-Artifact או בלוג.
- הספר של הבעלים נעול (fail-closed). `OWNER_OPEN=true` רק בבדיקות (`api/fake-env.js`).
- CSP ב-`web/public/_headers`: `connect-src` הוא כתובת השרת המדויקת – שירות חיצוני חדש מהדפדפן מחייב עדכון שם.
- קישור ששותף (`?url=` או דרך ה-service worker) תמיד רק מוצע באישור – גם "שיתוף" יכול להגיע מאתר זר.

#### כללים בקוד
- הכול בעברית ומימין לשמאל, מותאם קודם לטלפון. הערות בקוד בעברית בסגנון הקיים.
- **קוד מודולרי:** פונקציות קטנות, קובץ לכל תחום, עם הערות ברורות. בשרת: `worker.js` רק מסדר את הכתובות; ההקשר ב-`context.js`,
  הכתובות ב-`api/routes/<תחום>.js` (פונקציה שמחזירה תשובה או `null`), כלים משותפים ב-`api/lib/`. כתובת חדשה – לקובץ התחום שלה, לא ל-`worker.js`.
- `useEffect` תמיד עם גוף בסוגריים מסולסלים (`window.scrollTo` שהוחזר מ-effect הפיל את האפליקציה בכרום החדש).
- נתונים ישנים חייבים להמשיך לעבוד: מתכונים עוברים `safeRecipe`, שדה חדש צריך ברירת מחדל.
- רשימות משותפות (קניות, מלאי, תכנון) מסתנכרנות בפעולות לפריט (`/<list>/ops`) – לא לשלוח רשימה שלמה.
- הוספה מקישור רצה ברקע (`/recipes?async=1` + `/jobs/:id`); שחזור/ייבוא (`/recipes/restore`) – בלי AI ובלי מכסה.
- **אותו קישור = אותו מתכון אצל כל המשתמשים**: מטמון משותף (`api/jobs.js`, מופע `recipe-cache`, 90 יום) לפי הקישור ולפי זהות המקור (`sourceIdentity`). לא לעקוף אותו.
- **הגנות עלות ואבטחה:** תקרת הוצאה יומית שעוצרת את ה-AI למשתמשים (`/spend/*` ב-Accounts, הגדרה `spendStop` בניהול, ברירת מחדל `AI_DAILY_STOP_USD`=$20; בעל האפליקציה לא נעצר).
  הרשמה בלי הזמנה – רק עם גוגל (את "המקור" של האפליקציה אפשר לזייף; `OPEN_SIGNUP_PASSWORD=true` מתיר סיסמה). מתכון שנבנה עם הערה (`hint`) לא נכנס למטמון המשותף.
- הודעות שגיאה של AI למשתמש – בעברית. המודל: `claude-opus-5-5` (beta עם fallback), עלויות נרשמות במסך "עלויות ותקלות".
- תגיות (האשטגים) **לא מוצגות** בממשק (נשמרות רק לחיפוש). קטגוריות במסך משלהן (`#/categories`); סדר ומועדפות נשמרים בשרת לכל ספר.
- סינון (כשר, פסח, צליאק, רגישויות, תזונה, ציוד): `diet.js` זהה ב-`api/` וב-`web/src/lib/` (בדיקה מוודאת) – לשנות בשניהם. ה-AI מסמן `diet` בבניית מתכון (עם טביעת אצבע של המצרכים); אחרת לפי מילים.
- ניקוד ביס בדף המתכון – רק למשתמשים שבעל האפליקציה הפעיל להם (אפליקציית הניהול ← משתמשים, `user.features.bis`), לא לכולם (שיטה של שומרי משקל). הנוסחה ב-`web/src/lib/bis.js` זהה ל-`points_tracker` (בדיקה מוודאת).
- שיחה על מתכון בקהילה (טיפים, תשובות, "הכנתי!" עם תמונה): `talk:<key>` במופע community, תמונות ב-`/img/community/<id>`; כל טקסט/תמונה עוברים `moderateTalk`, דיווח ×3 מסתיר, ניהול ב-`/admin/talk`. בלי authorId ללקוח (`publicTalk`).
- "חסר לי?" ליד כל מצרך: `POST /recipes/:id/substitute` (`suggestSubstitutes`, רק מצרך שבמתכון, לפי הסינון שבחר המשתמש), התשובה נשמרת ב-`sub:<id>:<hash>` בספר.
- ה-service worker לא שומר קובצי `.mp4` (סרטוני ההדרכה עוברים ישר לרשת).
- **מהירות:** מסכים משניים נטענים בנפרד (`SCREENS` + `lazy` ב-`App.jsx`, נטענים ברקע אחרי הפתיחה) – מסך חדש להוסיף לשם. שלד בטעינה (`components/Skeleton.jsx`),
  רשימה ארוכה מצוירת בהדרגה (`MoreOnScroll`), תמונות `loading="lazy"`, צילומים נשמרים ב-WebP (`lib/image.js`, עם נפילה ל-JPEG).
  מהירות אצל משתמשים אמיתיים: `/client-metrics` → אפליקציית הניהול ← סקירה ← "מהירות אצל משתמשים".

#### בדיקה לפני שליחה
- `cd mat_kon/api && npm test` · `cd mat_kon/web && npx vitest run src && npm run build`
- שינוי במסך: לבדוק בדפדפן עם Playwright (`/opt/node22/lib/node_modules/playwright/index.mjs`, chromium ב-`/opt/pw-browsers/chromium`)
  ושרת מדומה (`page.route('**/mat-kon-api**/**', …)`). ה-chromium כאן ישן ובלי H.264 – סרטונים לא מתנגנים בו, זה לא באג.
- לא להשתמש ב-`pkill -f` (הורג את ה-shell).
- קריסה אצל המשתמש: מסך "משהו השתבש" ומסך "עלויות ותקלות" מציגים `הודעה @ רכיב` (שם מכווץ). לבנות את אותו commit
  ולחפש `function <שם>(` ב-`dist/assets` כדי למצוא את הרכיב.

#### סרטוני הדרכה (`mat_kon/tutorials/`)
- מוקלטים אוטומטית מהאפליקציה (שרת מדומה, בלי AI): `cd mat_kon/web && npm run build`, ואז `cd ../tutorials && node videos/<שם>.mjs`.
- **לא להקליט בלי לשאול:** בכל תיקון או עדכון – לעצור ולשאול את המשתמש אם ליצור/לעדכן סרטון הדרכה (זה צורך מכסה, ולא לכל דבר צריך).
  רק אחרי אישור – להקליט. רשימת הסרטונים: `web/src/lib/tutorials.js`.
- קריינות: משפט חדש נכנס ל-`tutorials/voice/lines.json`; דחיפה לענף עבודה מפעילה את `mat-kon-voice.yml` שמחזיר את קובצי ה-MP3
  לענף – ואז `git pull` ולהקליט שוב. הקול: ElevenLabs, הקול "נועה" (`tutorials/voice/eleven.json`, סוד `ELEVENLABS_API_KEY`);
  Google TTS רק כגיבוי. **בלי ניקוד** – ניסינו, ונשמע גרוע יותר.
- מוזיקה: `tutorials/music.m4a` – "Stylish Modern" של Beat and Shine מ-ElevenLabs (רישיון מסחרי במנוי), מחוברת לעצמה ללופ.

#### אפליקציית הניהול (`mat_kon/admin`)
- → https://mat-kon-admin.pages.dev, רק לבעלים (סיסמת הבעלים), מותקנת מהדפדפן (לא דרך Google Play). עולה ב-`mat-kon.yml` (job `admin`).
- נתונים מ-`/admin/overview`, `/admin/issues`, `/admin/security`, `/admin/settings` (בדיקה בשרת: רק session של בעלים). תקלות מקובצות לפי סוג עם סטטוס (`issue:` ב-Accounts).
- התראות לטלפון (Web Push, `api/push.js`, מפתחות ב-`admin-vapid` ב-Accounts): תקלה חדשה/שחזרה, מתכון בקהילה שהוסתר או מחכה לבדיקה.
  לכל היותר התראה אחת בשעה לכל נושא. תקלות מקישורים מקובצות לפי סוג השגיאה והאתר (`errorGroup`), לא לפי הנוסח של ה-AI.
  "לא נמצא מתכון" (`NoRecipeError`) אינו תקלה: נשמר ברשימה נפרדת (`no-recipe`, לשונית "לא נמצא מתכון") בלי התראה. תקלה פתוחה שחוזרת – שולחת התראה.
  קריאת התקלות הפתוחות מכאן (בלי סיסמה בצ'אט): להפעיל את `mat-kon-issues.yml` ולקרוא את הלוג (מוסתרים אימיילים וקישורים).
  **הלוג ציבורי – למחוק אותו מיד אחרי הקריאה** (`actions_run_trigger` → `delete_workflow_run_logs`), וכך גם ב-`mat-kon-probe.yml`.
- "שלח ל-Claude לטיפול" בתקלה: `api/fixes.js` פותח issue עם התווית `matkon-fix` (בלי אימיילים, קישורים רק כשם אתר – המאגר ציבורי),
  `mat-kon-fix.yml` + `mat_kon/fixbot/` מריצים את Claude ופותחים PR מ-`matkon-fix/<n>`; "לאשר ולהעלות" ממזג. טוקן: `MATKON_GITHUB_TOKEN` או `POINTS_GITHUB_TOKEN`.
  צילומי מסך מצורפים נשמרים ב-R2 (`fix-shots/`, 30 יום), ב-issue רק מזהה; ה-fixbot מוריד אותם בכניסת בעלים (`OWNER_PASSWORD`) ל-`.fix/` (לא נכנס ל-commit).
- בדיקה: `cd mat_kon/admin && npm test && npm run build`. טלפון + מחשב + מצב לילה (`bg-card` / `bg-page`).

#### גיבוי
- גיבוי לילי ל-R2 (`api/backup.js`, דלי `mat-kon-backups`, 30 ימים); שחזור ספר: `mat-kon-restore.yml`. שינוי במבנה הנתונים של ספר –
  לוודא שהגיבוי והשחזור (`/backup/export`, `/backup/import`) עדיין מכסים אותו.

#### ייבוא
- "מתכון בהקלטה" (`#/new?voice`): זיהוי דיבור של המערכת (`web/src/lib/voice.js`: Web Speech בדפדפן, התוסף `@capacitor-community/speech-recognition`
  באנדרואיד – מתחיל מחדש אחרי שתיקה), הטקסט נשלח ל-`/recipes/text` עם `voice: true` (מקור `kind: 'voice'`). ההקלטה לא נשמרת.
- "מתכון מקובץ" (Word, PDF, טקסט, תמונות, epub...) במסך `#/import`: הקריאה בטלפון (`web/src/lib/files.js`, בלי AI), ורק הקטעים שנבחרו נשלחים
  (`/recipes/text` עם `file: true`; PDF סרוק – כמו צילום). קובץ חדש? להוסיף קורא ב-`readRecipeFile` + בדיקה ב-`files.test.js`.
- My Recipe Box / RecetteTek (`.rtk`), Paprika (`.paprikarecipes`), Recipe Keeper (ZIP עם `recipes.html`), Cookmate (`.mcb` / XML): `web/src/lib/importers.js` (`readImportFile` מזהה לפי התוכן), דרך הגדרות ← "ייבוא מאפליקציה אחרת". Google Keep (Takeout): `web/src/lib/keep.js` – פתקים נכנסים למסך ייבוא מווטסאפ (`#/import`) ונשלחים ל-AI כמו טקסט. מתכון בלי מצרכים
  אפשר "להשלים מהמקור" (נשלח לסוכן ברקע).

### מאגר AI (`ai_maagar/`)
- תיאור: `ai_maagar/README.md`. קישורים וקבצים על AI שממופים לקטגוריות לפי נושא (Claude, ברקע ב-Durable Object alarm).
- `ai_maagar/web` → https://ai-maagar-631.pages.dev · `ai_maagar/api` → Worker `ai-maagar-api`. עלייה: `ai-maagar.yml` אחרי מיזוג ל-main.
- בדיקה: `cd ai_maagar/api && npm test` · `cd ai_maagar/web && npm test && npm run build`. אותם כללים: טלפון + מחשב + מצב לילה, `useEffect` עם סוגריים.
- **תמיד למזג לבד** את ה-PR (אחרי שהבדיקות ירוקות), לבדוק שהעלייה (`ai-maagar.yml` על main) הצליחה, ולדווח. אזור "לימוד וסקילים": `api/learn.js` (`mode: 'learn'`).

### GTA 6 – סרטונים וקודים (`gta6/`)
- תיאור: `gta6/README.md`. קישורים לסרטוני GTA 6; Claude כותב לכל סרטון כותרת (מה יש בו), תקציר ורשימת קודים (`codes`), וממיין לקטגוריות. מסך "כל הקודים" (`#/codes`).
- `gta6/web` → https://gta6-videos-97q.pages.dev · `gta6/api` → Worker `gta6-videos-api` (Durable Object `Library` אחד, קריאה ברקע ב-alarm). עלייה: `gta6.yml` אחרי מיזוג ל-main.
- בדיקה: `cd gta6/api && npm test` · `cd gta6/web && npm test && npm run build`. אותם כללים: טלפון + מחשב + מצב לילה, `useEffect` עם סוגריים.
- צפייה בסרטון עצמו (תמונה + קול) עם Gemini (`api/google.js`): יוטיוב ישירות; אחר – הורדה ב-`gta6-fetch.yml` (yt-dlp, הלוג ציבורי – בלי הקישור), ואם נכשלה – העלאה מהטלפון (`/video/upload`, עד 95MB). מה שנראה ונשמע (`watched`) עובר ל-Claude. תקרת צפיות `DAILY_VIDEOS`.
- Claude **לא ממציא קודים**; קודים שנערכו ידנית (`codesEdited`) לא נדרסים. בלי סיסמה, עד 100 הוספות ביום.
- **תמיד למזג לבד** את ה-PR (אחרי שהבדיקות ירוקות), לבדוק שהעלייה (`gta6.yml` על main) הצליחה, ולדווח.

### ארץ עיר (`eretz_ir/`)
- תיאור: `eretz_ir/README.md`. משחק לכמה שחקנים בקישור, עם שם ותמונה; 9 קטגוריות (כולל מאכל); ניקוד 10 (רק אחד) / 5 (כמה), בונוס 10 למי שסיים ראשון (עם צלצול).
- `eretz_ir/web` → https://eretz-ir.pages.dev · `eretz_ir/api` → Worker `eretz-ir-api` (Durable Object `Room` לכל משחק). עלייה: `eretz-ir.yml` אחרי מיזוג ל-main.
- בדיקה: `cd eretz_ir/api && npm test` · `cd eretz_ir/web && npm test && npm run build`. אותם כללים: טלפון + מחשב + מצב לילה, `useEffect` עם סוגריים.
- בדיקת תשובות אוטומטית בסוף סיבוב (`api/spell.js`, Claude Opus ב-alarm): תיקון כתיב (באותה אות) + האם מתאים לקטגוריה; כל פסילה נבדקת שוב בבודק שני עם חיפוש ברשת, וארצות מ-`api/countries.js` תמיד נכונות (לא מתאים = 0, השחקנים יכולים לאשר ב-👍). אות אחת לבד = 0.
- קהילות חברים + התראות "בואו לשחק" (`api/club.js`, Durable Object `Club`, Web Push ב-`api/push.js`; מפתחות ב-`~vapid`).
- הקטגוריות ובדיקת האות כפולות ב-`api/game.js` וב-`web/src/lib/game.js` – לשנות בשניהם.

### מה השיר? – זיהוי שירים (`ma_hashir/`)
- תיאור: `ma_hashir/README.md`. משחק לכמה שחקנים בקישור (לבד או קבוצות), 5 שניות משיר ו-4 תשובות; הארכה ל-10 שניות (5 נק׳), 50:50 כל 30 נקודות.
- `ma_hashir/web` → https://ma-hashir.pages.dev · `ma_hashir/api` → Worker `ma-hashir-api` (Durable Object `Room` לכל משחק, `Library` אחד לקטעי השירים). עלייה: `ma-hashir.yml` אחרי מיזוג ל-main.
- בדיקה: `cd ma_hashir/api && npm test` · `cd ma_hashir/web && npm test && npm run build`. אותם כללים: טלפון + מחשב + מצב לילה, `useEffect` עם סוגריים.
- רשימת השירים: `api/songs.js`; הקטעים מ-iTunes/Deezer דרך השרת (`/audio`). ההגדרות כפולות ב-`api/game.js` וב-`web/src/lib/game.js`.

### רוק סיטי – מערכת שעות (`rock_city/`)
- תיאור: `rock_city/README.md`. מערכת שעות לבית ספר למוזיקה: שיעורים, תלמידים, מורים, חדרים, תשלומים, בקשות לשינוי והרשאות.
- `rock_city/web` → https://rock-city-school.pages.dev · `rock_city/api` → Worker `rock-city-api` (Durable Object `School` אחד). עלייה: `rock-city.yml` אחרי מיזוג ל-main.
- בדיקה: `cd rock_city/api && npm test` · `cd rock_city/web && npm test && npm run build`. אותם כללים: טלפון + מחשב + מצב לילה, `useEffect` עם סוגריים.
- הרשאות נבדקות בשרת (`api/school.js`). צבעי המותג: צהוב-זהב ושחור (`web/src/index.css`). תאריך עברי + מספר: מקף עברי (`ב־${...}`) כדי שלא יתהפך.

### הרוכשים – הטבות לקבוצת רכישה (`harochshim/`)
- תיאור: `harochshim/README.md` (אפיון: `harochshim/spec.html`). קטגוריות → ספקים → הצעות מחיר; עוזר AI לכל ספק שמעביר ליד חם לספק.
- `harochshim/web` → https://harochshim.pages.dev (`#/admin` מנהל, `#/partner/<סוד>` ספק) · `harochshim/api` → Worker `harochshim-api` (Durable Object `Club`). עלייה: `harochshim.yml` אחרי מיזוג ל-main.
- בדיקה: `cd harochshim/api && npm test` · `cd harochshim/web && npm test && npm run build`. אותם כללים: טלפון + מחשב + מצב לילה, `useEffect` עם סוגריים.
- ספק לא נמחק – רק "מורד מהרשימה" (`active: false`). ספק רואה רק את הלידים שלו (נבדק בשרת). צבעי הלוגו ב-`web/src/index.css`.

### פרומפטיקה – אפיון והצעות מחיר ללקוחות (`promptika/`)
- תיאור: `promptika/README.md`. כלי פנימי לבעלים: קליטת לקוח (המערכות שיש לו היום ומה מפריע בהן / מערכות שהיה רוצה) → Claude ממליץ אילו מערכות לבנות (החלפה של קיימת או חדשה) עם אפיון לכל אחת.
- `promptika/web` → https://promptika.pages.dev · `promptika/api` → Worker `promptika-api` (Durable Object `Studio`). עלייה: `promptika.yml` אחרי מיזוג ל-main.
- בדיקה: `cd promptika/api && npm test` · `cd promptika/web && npm test && npm run build`. טלפון + מחשב + מצב לילה, `useEffect` עם סוגריים.
- **בלי כסף במסכים** (המחיר ללקוח קבוע). הצעות מחיר – אופציה לעתיד שנשארה בקוד (`web/src/lib/pricing.js`); ה-AI מחזיר רק שעות. המאגר ציבורי – אין נתוני לקוחות בקוד, בבדיקות או בלוגים.
- צבעי המותג: כתום, כחול-לילה, טורקיז (`web/src/index.css`).

### צוות – צוות בוטים מומחים (`tsevet/`)
- תיאור: `tsevet/README.md`. בוטים עם תפקידים (🎨 קריאייטיב, 📊 קמפיינים, 🎬 עורך וידאו, 📚 ספרן, 📱 סושיאל, 🩺 הדוקטור, ⚖️ המשפטן, 👨‍💻 המתכנת, 📈 בורסאי, ✈️ טיולים, 🧭 מנהל) שמדברים ביניהם (`handoff`; המנהל מחלק משימה לשלבים עם `assign`) וחולקים זיכרון; אפליקציה משלהם, וגם Telegram.
- `tsevet/web` → https://tsevet-ai.pages.dev · `tsevet/api` → Worker `tsevet-api` (Durable Object `Team` אחד, עבודה ברקע ב-alarm; קבצים ב-R2 `tsevet-files`). עלייה: `tsevet.yml` אחרי מיזוג ל-main.
- בדיקה: `cd tsevet/api && npm test` · `cd tsevet/web && npm test && npm run build`. מסכים: `node api/dev.mjs` (שרת מקומי בזיכרון). טלפון + מחשב + מצב לילה, `useEffect` עם סוגריים.
- בוט חדש = מפתח ב-`AGENTS` (`api/agents.js`, עם `tier`); ל-Telegram גם סוד `TG_<KEY>_TOKEN` ב-workflow (`appOnly: true` = רק באפליקציה).
- מחובר ל"מאגר AI" (service binding `MAAGAR`, `api/maagar.js`): כל הבוטים מחפשים וקוראים שם; הספרן שומר "סקילים של הצוות" (ידע, לא כלים) שהבוטים טוענים עם `use_skill`; בוטים אחרים שומרים רק לעצמם. כל סקיל חדש (גם מ-GitHub, `api/github.js`, רק מאגרים אמינים) מחכה לאישור הבעלים, והבוט לא מתחיל לעבוד עד האישור – לא לעקוף. סקיל מאושר תמיד פעיל (הטקסט המלא בהנחיות), ולפני משימה חדשה הבוט בודק אם יש סקיל טוב יותר. שינוי במבנה פריט ב-`ai_maagar` – לבדוק גם כאן.
- יצירת סרטון חדש (`api/gen.js`, מחולל הווידאו של Google כמו ב-`nadlan_video`, סוד `GEMINI_API_KEY`): הבוט רק מציע (`make_video`), והסרטון נוצר **רק אחרי אישור בכפתור**; תקרה `DAILY_CLIPS`. לא לעקוף את האישור.
- 📱 סושיאל (לשעבר אינסטגרם) מחובר לעמוד הפייסבוק ולאינסטגרם העסקי של הבעלים (`api/meta.js`, חיבור בהגדרות, טוקנים רק בשרת): `propose_post` – פוסט / ריל, מיד או מתוזמן, **רק אחרי "לאשר" בכרטיס**. לא לעקוף; ממומן עוד לא.
- 🚪 **הדלת** (`api/door.js`, `/door/upload` + `/door/post`, הכלי `tsevet/tools/post.py`): Claude (המשימה היומית) שולח סרטון + כיתוב ככרטיס לשיחה "📱 העלאות" בלי AI. "מפתח הדלת" נוצר בהגדרות ← פייסבוק ואינסטגרם ונשמר כ-network secret; הוא **רק יוצר כרטיס** (`proposed`) – לא נכנס ל-`/app`, לא מאשר. תקרה `DAILY_DOOR`.
  גרסה חדשה עם אותו `--item` **דורסת** את הכרטיס שעוד מחכה לאישור (אותו מזהה, בלי לצבור גרסאות); אחרי "לאשר" – כרטיס חדש.
  📊 כרטיס עם `--item` (מזהה בספריית התוכן) – יום ושבוע אחרי הפרסום צוות שולח לספרייה צפיות / לייקים / תגובות / שיתופים של אינסטגרם ופייסבוק (`api/stats.js` → `/team/stats` בספרייה, `x-team-link` נגזר מ-`ANTHROPIC_API_KEY` גם ב-`sifriyat-tochen.yml`). צריך `read_insights` + `instagram_manage_insights`.
- בוט הסושיאל משתמש בסקילי `.claude/skills/ig-*` ובקבצים שב-`.claude/instagram/` (נבנים ל-`api/igskills.js` בכל עלייה) – שינוי שם משפיע גם עליו.
- עריכה חכמה (`smart_edit`): Claude Code עם ghost-editor / Claude Shorts / ffmpeg-skill ב-`tsevet-smartedit.yml` – **רק אחרי אישור בכפתור**, תקרה `DAILY_SMART` ו-12$ לעריכה. לא לעקוף. עריכה חכמה והמתכנת רצים על **מנוי Claude של הבעלים** כשיש סוד `CLAUDE_CODE_OAUTH_TOKEN` (אחרת מפתח ה-API); השיחות עם הבוטים – תמיד מפתח API (תנאי Anthropic).
- עריכת וידאו רצה ב-GitHub Actions (`tsevet-render.yml` + `tsevet/render/run.py`, כלים מ-`.claude/skills`). **המאגר ציבורי – לא להדפיס שם תוכן של המשתמש.**
- המשתמש ביקש: **תמיד למזג לבד** את ה-PR (אחרי שהבדיקות ירוקות), לבדוק שהעלייה (`tsevet.yml` על main) הצליחה, ולדווח.
- 👨‍💻 המתכנת (`api/dev.js`): קורא את הקוד של כל האפליקציות (רשימה מכותרות `### שם (`תיקייה/`)` ב-CLAUDE.md – אפליקציה חדשה צריכה כותרת כזאת). שינוי רק אחרי אישור בכפתור → `tsevet-dev.yml` (Claude Code, רק בתיקיית האפליקציה, בדיקות, PR) → מיזוג רק בכפתור ורק כשהבדיקות עברו. לא לעקוף את שני האישורים.
- קבצים ותמונות (`api/create.js`, רק קריאייטיב והמתכנת): `make_file` (דף נחיתה / SVG / מסמך / טבלה) נשמר מיד כקובץ בשיחה ומוגש ב-sandbox; `make_image` (Google) **רק באישור בכפתור**, תקרה `DAILY_IMAGES`. לא לעקוף את האישור.
- קישורים מגוגל (`api/links.js`, `import_link`, כל הבוטים): Drive / Docs / Sheets / Slides או קישור ישיר -> קובץ בשיחה (סרטון עד 3GB, נשמר ב-R2 בזרימה). רק קבצים משותפים "לכל מי שיש לו את הקישור".
- קריינות / מוזיקה / אפקטים מ-ElevenLabs (`api/audio.js`, `make_audio`, קריאייטיב + עורך וידאו + סושיאל): **רק אחרי "ליצור" בכרטיס** (קרדיטים במנוי), תקרה `DAILY_AUDIO`. לא לעקוף.
- פרסום אתר (`api/sites.js`, `publish_page`, קריאייטיב + המתכנת): דף מ-`make_file` עולה לאתר משלו `https://<שם>.pages.dev` (`tsevet-site.yml`) – **רק אחרי "לפרסם" בכרטיס**. לעולם לא דורס פרויקט Pages קיים שהצוות לא יצר (אפליקציות אחרות). לא לעקוף.
- **"הסוכנות"** (`api/agency.js`, Agency Agents, MIT, גרסה קבועה `AGENCY_SHA`): 283 מומחים שכל בוט טוען (`experts_search` / `expert_load`); מילת הקוד **"סוכנות"**. הכללים של הבוט תמיד גוברים על המומחה.
  המתכנת מקבל מפת קוד (codebase-memory-mcp, MIT, גרסה + SHA-256 קבועים ב-`tsevet-dev.yml`); עורך הווידאו – OpenMontage (AGPLv3, `tool: 'montage'` בעריכה חכמה, רק מסלולים חינמיים, באישור בכפתור כמו כל עריכה חכמה), ו-rea-video (Apache-2.0, `tool: 'rea'`: פירוק סרטון לדוח HTML, לא עריכה; גם באישור בכפתור).
- **"תנועה"** (מילת קוד, `api/motion.js`): אנימציית HTML חופשית שהקריאייטיב / העורך בונים עם `make_file` והעורך מרנדר ל-MP4 (op `animation` ב-`api/render.js`, `.claude/skills/motion-graphics/animate.py`).
- ארגז כלי העיצוב של הקריאייטיב (`api/designpack.js`: taste-skill, web-design-guidelines, awesome-design, image-to-code; MIT) – מילת הקוד **"סטודיו"** בוחרת מהם.
- מסמכים (PDF / Word / Excel / PowerPoint / CSV): PDF עולה כמו שהוא, השאר הופך לטקסט בטלפון (`web/src/lib/docs.js`); הבוטים קוראים אותם (`docBlock` + `read_file` ב-`api/team.js`).
- חדרים: שיחה עם 2-6 בוטים נבחרים (`members`, `teamOf` ב-`api/team.js`) – רק הם עונים ומקבלים משימות בחדר.
- משימות קבועות (`api/schedule.js`, שעון ישראל, alarm) עם תקרת הוצאה לכל הפעלה (`job.budget`), והתראות לטלפון (`api/notify.js`).
- הדוקטור: מידע רפואי כללי בלבד – לא אבחנה, לא שינוי תרופות/מינון, חירום → מד"א 101 קודם. לא להחליש את הכללים האלה.
- ⚖️ המשפטן: מידע משפטי כללי ותיק מסודר לפגישה עם עורך דין (קובץ md) – לא ייעוץ משפטי, מועדים קודם, בלי שמירת פרטים בזיכרון בלי בקשה. לא להחליש.
- 📈 בורסאי מחובר ל-`bursa/` (`api/bursa.js`, binding `BURSA`; בצד הבורסאי רק `TEAM_ROUTES`): פעולות רק לפי בקשה, בלי מסחר אמיתי, "לא ייעוץ השקעות". שינוי בכתובות של `bursa/api` – לבדוק גם כאן.
- הבוטים לא מוציאים כסף בלי אישור מפורש של הבעלים (בכפתור).
- כל בוט (ברירת מחדל Sonnet) מקבל את Opus 5.6 כיועץ (`ADVISOR_TOOL` ב-`api/agents.js`, עד 2 פניות בתור, העלות נרשמת). לא לכפות את הקריאה ליועץ ולא לשנות אותו באמצע תור. רק הבעלים מדבר איתם (באפליקציה: סיסמה שנקבעת בכניסה הראשונה).

### Isport – חנות חולצות כדורגל (`isport/`)
- תיאור: `isport/README.md`. קטלוג חולצות בלי סליקה/עגלה: התאמה אישית -> הערה למוכר (מועתקת) -> קישור FlyLinking.
- `isport/web` → https://isport-shop.pages.dev (`#/admin` ניהול) · `isport/api` → Worker `isport-api` (Durable Object `Shop`, תמונות ב-R2 `isport-images`). עלייה: `isport.yml` אחרי מיזוג ל-main.
- בדיקה: `cd isport/api && npm test` · `cd isport/web && npm test && npm run build`. אותם כללים: טלפון + מחשב + מצב לילה, `useEffect` עם סוגריים.
- קוד המוצר, הפאצ'ים והקטגוריות (סוגים: football / basketball / plain) כפולים ב-`api/model.js` וב-`web/src/lib/shirt.js` – לשנות בשניהם.
- סיסמאות: `ISPORT_ADMIN_PASSWORD` = המשתמש (מי שבנה); לבעל החנות סיסמה נפרדת שנקבעת בהגדרות. גיבוי לילי ל-R2 (30 יום) ושחזור בהגדרות. מפתח Claude נפרד: `ISPORT_ANTHROPIC_API_KEY`.
- סרטוני הדרכה ב-`isport/tutorials` (אותו נוהל כמו mat-kon: נועה + מוזיקה, `isport-voice.yml`). **לא להקליט מחדש בלי לשאול**: אחרי שינוי במסך – לשאול את המשתמש אם לעדכן את הסרטונים.

### קורס ערוץ מוזיקה מסונו (`suno_course/`)
- תיאור: `suno_course/README.md`. תוכן אחד ב-`src/` ושתי גרסאות: Artifact ב-claude.ai (`build.sh`, לפרסם מחדש לאותה כתובת) ואפליקציה
  `web` → https://suno-course.pages.dev + `api` → Worker `suno-course-api` (AI עם סיסמה). עלייה: `suno-course.yml` אחרי מיזוג ל-main.
- בדיקה: `cd suno_course/api && npm test` · `cd suno_course/web && npm test`. אותם כללים: טלפון + מחשב + מצב לילה.
- כל נתון "קשה" (מחיר, סף, מכסה) עם מקור ותאריך; איורי מסכים מסומנים כאיור ולא כצילום.

### מורה לנגינה – סימולטור (`music_teacher/`)
- תיאור: `music_teacher/README.md`; תוכנית ועלויות: `music_teacher/IDEAS.md`. אפליקציה מסחרית ללימוד גיטרה לבד (קלאסית / חשמלית), מורה וידיים בתלת־ממד (Three.js).
- `music_teacher/web` → Pages `music-teacher` (בלי שרת). עלייה: `music-teacher.yml` אחרי מיזוג ל-main. הסקיצה הישנה: `sketch/lesson1.html` (Artifact).
- בדיקה: `cd music_teacher/web && npm test && npm run build`. אותם כללים: טלפון + מחשב + מצב לילה, `useEffect` עם סוגריים.
- **תמיד למזג לבד** את ה-PR (אחרי שהבדיקות ירוקות) ולעקוב שהעלייה (`music-teacher.yml` על main) הצליחה – ולדווח עם הקישור.
- המורה מודול נפרד (`src/three/teacher.js`) כדי שאפשר יהיה להחליף בדמות קנויה. זיהוי צליל בטיונר: `src/lib/pitch.js` (פונקציה טהורה + בדיקות).

### מתופף – מערכת תופים בטלפון (`drums/`)
- תיאור: `drums/README.md`. מערכת תופים על המסך: סטים בהשראת מתופפים מפורסמים (`web/src/data/kits.js`), בניית סט משלך (נשמר ב-localStorage, `safeKit`), ונגינה יחד עם שיר מיוטיוב (IFrame API).
- הצלילים: דגימות אמיתיות (CC0, Virtuosity Drums) ב-`web/public/samples/`, מנוגנות ב-`web/src/lib/sounds.js` (מיפוי ב-`samples.js`); הסינתזה (`synth.js`) רק גיבוי. לכל סט `voice` משלו (כוונון, קיצור, עמעום). ה-CSP של יוטיוב ב-`web/public/_headers` – שירות חיצוני נוסף מחייב עדכון שם.
- שירים לכל סט מפורסם (5 לכל סט): `web/src/data/songs.js`. מזהי יוטיוב רק אחרי בדיקה ב-oEmbed (חייבים להיות ניתנים להטמעה, ערוץ רשמי) – לעולם לא להמציא מזהה. סט חדש – להוסיף לו 5 שירים (בדיקה מוודאת).
- `drums/web` → https://matofef.pages.dev (בלי שרת). עלייה: `matofef.yml` אחרי מיזוג ל-main.
- בדיקה: `cd drums/web && npm test && npm run build`. אותם כללים: טלפון + מחשב + מצב לילה, `useEffect` עם סוגריים.
- מצב לימוד: ביטים מפושטים לכל שיר ב-`web/src/data/grooves.js` (שיר חדש צריך groove – בדיקה מוודאת), מנוע ב-`lib/lesson.js`; הסנכרון עם יוטיוב לפי הקשה של המשתמש (offset לכל שיר).
- **תמיד למזג לבד** את ה-PR (אחרי שהבדיקות ירוקות), לבדוק שהעלייה (`matofef.yml` על main) הצליחה, ולדווח עם הקישור.
- **מראה:** במה תלת־ממדית ב-`web/src/three/` (Three.js, נטענת בנפרד; סידור הסט ב-`lib/layout3d.js` + בדיקות; בלי WebGL – הבמה השטוחה `KitStage2D`), עטיפות הסטים ב-`lib/finish.js`. ממשק "מאחורי הקלעים" (ארגזים, טייפ, מיקסר) ב-`web/src/index.css`; תוכנית העיצוב ב-`drums/DESIGN.md`.
- **מכה, טכניקה והתקדמות:** אזורי הקשה לפי מקום המגע (`lib/zones.js`; בתלת־ממד `pick` מחזיר `{ id, r }`), עוצמה מלחץ / גודל מגע (`lib/velocity.js`), רטט (`lib/haptics.js`) – `playPiece(id, voice, strength, when, { vel, zone })`, ניפוי עם `?debug`; תרגילי רודימנטס ב-`web/src/data/rudiments.js` (R/L/r/l/x, בדיקה מוודאת סטיקינג) ומסך "אימון" (`screens/TrainScreen.jsx`, מסלול נוטות `components/Highway.jsx`); התקדמות (כוכבים, רצף, דקות) ב-`lib/progress.js` עם `safeProgress` (`mf_progress`); דוח פערים מול אפליקציות אחרות: `drums/GAP-REPORT.md`. אין לשנות קובצי דגימות.
- סקיל `reverse-engineer-anything-self-learning-loop` (MIT) הותקן לשיטת "רשימת פערים": רק מידע ציבורי על אפליקציות אחרות, בלי פירוק קבצים ובלי העתקת קוד/צלילים/עיצוב.

### Sunstomp – יוצרים טראנס (`trance/`)
- תיאור: `trance/README.md`; עיצוב: `trance/DESIGN.md`; רעיונות: `trance/IDEAS.md`. שמש עם 16 קרניים (= הצעדים) ו-10 דמויות (= הכלים). **הממשק באנגלית** (המשתמש ביקש), ההערות בעברית.
- `trance/web` → https://sunstomp.pages.dev (בלי שרת, PWA; קישור התקנה `/?install`). עלייה: `sunstomp.yml` אחרי מיזוג ל-main.
- בדיקה: `cd trance/web && npm test && npm run build`; צליל: `test/audio-check.mjs`, מסכים: `test/e2e.mjs`. טלפון + מחשב + מצב לילה, `useEffect` עם סוגריים.
- **קישורים שנשלחו חייבים להמשיך לעבוד:** בכלים / צלילים / מצבי רוח רק מוסיפים בסוף הרשימה (`lib/song.js`). בהשראת אפליקציה קיימת – לא להעתיק ממנה מראה, שמות או קוד.

### Play Money Palace – קזינו בכסף וירטואלי (`casino/`)
- תיאור: `casino/README.md`; עיצוב: `casino/DESIGN.md`. **הממשק באנגלית** (המשתמש ביקש), ההערות בקוד בעברית. לובי, ארנק משותף, ומכונת המזל "Nefer's Gold" (מקורית; לא להעתיק מכונות קיימות).
- `casino/web` → https://keilu-casino.pages.dev (בלי שרת). עלייה: `casino.yml` אחרי מיזוג ל-main.
- בדיקה: `cd casino/web && npm test && npm run build`. טלפון + מחשב (המראה כהה תמיד), `useEffect` עם סוגריים.
- **רמת קזינו אמיתי, לא איור** (המשתמש ביקש): צילומים אמיתיים בלבד (CC0, המטרופוליטן) וקולות מוקלטים (CC0) – נאפים ב-`casino/tools/`. חומר חדש – רק אחרי בדיקת רישיון, ולרשום מקור.
- **כסף וירטואלי בלבד** – בלי קנייה, המרה או משיכה. משחק חדש: `src/games.js` + `SCREENS` ב-`App.jsx` + ברירת מחדל ב-`safeState`. התוצאה נשמרת לפני האנימציה.

### חנוכה לילדים (`hanukkah/`)
- תיאור: `hanukkah/README.md`. אפליקציה בעברית לילדים בני 9-11: סיפור החג, מנהגים, חידון, 5 משחקים ותוספות. בלי שרת, ההתקדמות ב-localStorage.
- `hanukkah/web` → https://chanuka-yeladim.pages.dev. עלייה: `hanukkah.yml` אחרי מיזוג ל-main (בודק ובונה גם ב-PR).
- בדיקה: `cd hanukkah/web && npm test && npm run build`. אותם כללים: טלפון + מחשב + מצב לילה (`bg-card` / `bg-page`), `useEffect` עם סוגריים.
- התוכן ב-`web/src/data/`; שירים: רק טקסטים מסורתיים או בנחלת הכלל (בלי מילים של שירים מודרניים). תאריכי החג ב-`web/src/lib/dates.js` – להוסיף שנים.

### מכונית קטנה – משחק נסיעה (`tiny_cars/`)
- תיאור: `tiny_cars/README.md`; עיצוב: `tiny_cars/DESIGN.md`. מכונית צעצוע על מסלול עץ, 10 עולמות לבחירה × 5 שלבים (Three.js, גרפיקה פוטוריאליסטית), גז / בלם / הגה, הפתעות ומתנות על המסלול (`web/src/lib/items.js`), מרוצים לעד 4 יחד ואליפות. ההתקדמות ב-localStorage (`safeProgress`).
- `tiny_cars/web` → https://mechonit-ktana.pages.dev · `tiny_cars/api` → Worker `tiny-cars-api` (Durable Object `Room` לכל מרוץ, WebSocket). עלייה: `tiny-cars.yml` אחרי מיזוג ל-main.
- בדיקה: `cd tiny_cars/api && npm test` · `cd tiny_cars/web && npm test && npm run build` (נהג אוטומטי מוודא שכל שלב ניתן לסיום). אותם כללים: טלפון + מחשב + מצב לילה, `useEffect` עם סוגריים.
- בהשראת משחק קיים – סגנון בלבד: לא להעתיק שם, מכונית או מסכים שלו. תמונות חדשות עולות קרדיטים – רק באישור המשתמש.
- **למזג לבד** אחרי שהבדיקות ירוקות ולבדוק שהעלייה הצליחה.
- שינוי במסלולים / בפיזיקה → להעלות `VERSION` ב-`api/model.js`. עומס בטלפון: `web/src/lib/quality.js` (כבר תקע פעם טלפון שלם) – לא להוסיף ציור כבד בלי למדוד.

### הסימולטור הגדול – לשעבר "מעל הארץ" (`flight_sim/`)
- תיאור: `flight_sim/README.md`; עיצוב: `flight_sim/DESIGN.md`; רעיונות שלא בוצעו: `flight_sim/IDEAS.md`. סימולטור טיסה מעל ערי ישראל (Three.js), 7 מטוסים ו-2 מסוקים (`lib/heli.js`), מבחוץ ומתא הטייס, ו-6 אפקטים שנדלקים ונכבים ("לפני ואחרי").
- `flight_sim/web` → https://meal-haaretz.pages.dev (בלי שרת). עלייה: `flight-sim.yml` אחרי מיזוג ל-main.
- בדיקה: `cd flight_sim/web && npm test && npm run build`. אותם כללים: טלפון + מחשב + מצב לילה, `useEffect` עם סוגריים.
- הרחובות מחושבים גם ב-`lib/city.js` וגם ב-`three/glsl.js` – לשנות בשניהם. עומס: `lib/quality.js` – לא להוסיף ציור כבד בלי למדוד משולשים. שמות וצביעה של מטוסים – שלנו, לא של יצרן.
- **משימות** (`lib/missions.js`, `lib/combat.js`): קרב, טיסות לאירופה עם סערה, הטלת ציוד, ריסוס, כיבוי אש, ציד טנקים, ספינות ונחיתה על נושאת מסוקים. אויב בדוי ומטרות צבאיות בדויות בלבד, רחוק מהערים שברשימת המקומות (בדיקה מוודאת). משימה חדשה – ב-`MISSIONS`, עם טייס אוטומטי ב-`missions.test.js`.
- **קולות:** הקלטות אמיתיות ברישיון CC0 בלבד (`tools/bake_sounds.py` עם מספרי ההקלטות, `lib/sampler.js`). קול חדש – לבדוק רישיון ומקור (לא מה שנחתך מסרטון).
- **בחירת סימולטור** (`screens/Sims.jsx`, `lib/sims.js`): מסך הפתיחה. סימולטור חדש = שורה ב-`SIMS` + `PARENT`, תמונה ב-`public/img`, ומסך ב-`App.jsx`.
- **רכבת** (`web/src/rail/`, מודול נפרד): 3 קווים, 9 משימות (`missions.js`, נהג אוטומטי בבדיקות). אנשים וחיות – רק דגמים מציאותיים (`public/folk/`, MIT, להשאיר את `LICENSE.txt`); בלי לוגו או צביעה של חברת רכבות אמיתית, ובלי להראות פגיעה.
- **יאכטה** (`web/src/sea/`, מודול נפרד): נפתחת ממסך הבחירה, וגם מהמפרשית הקטנה שבחלון תא הטייס. נמל חדש ב-`ports.js` עם נתיב (בדיקה מוודאת).

### מילים באנגלית (`english_words/`)
- תיאור: `english_words/README.md`. בפתיחה בוחרים מבחן (2.11 / 26.12, נפרדים לגמרי; מבחן 26.12 ב-`web/public/jet2.js`, סוגי התרגול שלו מתחילים ב-`j2-`). מבחן 2.11: תרגול 35 מילים לילדים: קוראים בקול (מיקרופון) ובוחרים תרגום מ-4; 80% כדי לעבור לשלב משפטים; כל 7 סעיפי המבחן + מבחן לדוגמה (`web/public/exam.js`). סוג תרגול חדש – להוסיף גם ל-`MODES` ב-`api/stats.js` ול-`TESTS` ב-`admin/public/view.js` (בדיקה מוודאת).
- **משחק העיר** (`web/public/game/`, Three.js): נהיגה בעיר תלת־ממדית אל התשובה הנכונה, סוג תרגול `j2-game`. עיר מקורית ובלי אלימות – לא להעתיק שמות / מפות / לוגואים ממשחקים קיימים, ולהשאיר את הקרדיט של דגם המכונית (CC BY).
- `english_words/web/public` (HTML+JS בלי בנייה) → https://milim-beanglit.pages.dev · ניהול להורים `admin/public` → Pages `milim-admin`
  · שרת `api` → Worker `milim-api` (תוצאות סיבובים, סיסמת ניהול שנקבעת בכניסה הראשונה). עלייה: `english-words.yml` אחרי מיזוג ל-main.
- בדיקה: `cd english_words/api && npm test` · `cd english_words/web && npm test` · `cd english_words/admin && npm test`. טלפון + מחשב + מצב לילה.

### חשבון לכיתה ד' (`math_test/`)
- תיאור: `math_test/README.md`. תרגול למבחן בחשבון לפי 18 נושאי המורה (+ נושא 19, `teacher_sheet`, עם שאלות הדף שהמורה שלחה; המבחן המסכם בנוי לפי הדף, 34 שאלות בסדר קבוע – `gen/sheet.js`) (סדרות עד שברים, גיאומטריה ודיאגרמות): סיבוב של 10 שאלות, 80% לעבור, הסבר אחרי טעות, פתיחה הדרגתית בכל פרק ומבחן מסכם של 20 שאלות.
- `math_test/web/public` (HTML+JS בלי בנייה) → https://cheshbon-dalet.pages.dev · ניהול להורים `admin/public` → Pages `cheshbon-admin` · שרת `api` → Worker `cheshbon-api`. עלייה: `cheshbon.yml` אחרי מיזוג ל-main.
- בדיקה: `cd math_test/api && npm test` · `cd math_test/web && npm test` · `cd math_test/admin && npm test`. אותם כללים: טלפון + מחשב + מצב לילה, `useEffect` עם סוגריים.
- השאלות במחוללים טהורים ב-`web/public/gen/` (קובץ לכל פרק) עם ציורי SVG ב-`svg.js`; הרשימה ב-`web/public/topics.js`. סוג תרגול חדש – להוסיף גם ל-`MODES` בשרת (`api/stats.js`) ול-`STAGES` בניהול (`admin/public/view.js`).
- מקדימים בכל מחולל: התשובה ממוחשבת ולא מוקלדת, מסיחים שונים זה מזה, חילוק ב-0 לעולם לא תשובה. מספרים בעברית משמאל לימין (`rich.js`).

### בורסאי – השקעות במניות (`bursa/`)
- **מושבתת לבקשת המשתמש** (`DISABLED` בשרת, דף "הושבתה" באתר) – להחזרה ראו `bursa/README.md`. גם הבוט 📈 בורסאי בצוות מקבל "הושבתה".
- תיאור: `bursa/README.md`. נתוני שוק חיים (Yahoo Finance), ניתוח + תחזית + בדיקה לאחור, תיק אמיתי ותיק דמה, התראות לטלפון, צ'אט AI, מילון ומדריך.
- `bursa/web` → https://bursa-app.pages.dev · `bursa/api` → Worker `bursa-api` (Durable Object `Market` אחד; alarm סורק ושולח התראות). עלייה: `bursa.yml` אחרי מיזוג ל-main.
- בדיקה: `cd bursa/api && npm test` · `cd bursa/web && npm test && npm run build`. אותם כללים: טלפון + מחשב + מצב לילה, `useEffect` עם סוגריים.
- הניתוח (`api/analysis.js`) פונקציות טהורות עם בדיקות. לא להבטיח תשואות: תחזית = טווח הסתברותי, ותמיד ההבהרה "לא ייעוץ השקעות".
- מסחר יומי (בהשראת `.claude/skills/trader-*`): מתכנן עסקה + מכונת הזמן בדף המניה (`web/src/lib/trade.js`, `timemachine.js` – רצות בדפדפן, לא בשרת), פריצות בוקר בבית (`api/orb.js`, ב-alarm, רק ארה"ב),
  דוחות רבעוניים מ-SEC (`api/earnings.js`, User-Agent של האפליקציה בלי מייל, רק `companyconcept` – לא companyfacts), עסקאות חברי קונגרס (`api/congress.js`).
  הקונגרס נאסף ב-`bursa-congress.yml` (`bursa/congress/sync.py` + `trader-pelosi/ptr.py`, pdftotext) ונשלח ל-`/congress/ingest` עם `x-ingest-key` (HMAC מ-`ANTHROPIC_API_KEY`). **היומן ציבורי – רק ספירות.**

### תקציב הבית (`budget/`)
- תיאור: `budget/README.md`. הוצאות והכנסות לפי חודשים (קבועות, תשלומים, חד־פעמיות), סכום שונה לחודש אחד, שנה קדימה ויתרה צפויה.
- `budget/web` → https://bayit-budget.pages.dev · `budget/api` → Worker `bayit-budget-api` (Durable Object `Budget` אחד, סנכרון לפי `rev`). עלייה: `bayit-budget.yml` אחרי מיזוג ל-main.
- בדיקה: `cd budget/api && npm test` · `cd budget/web && npm test && npm run build`. אותם כללים: טלפון + מחשב + מצב לילה, `useEffect` עם סוגריים.
- החישובים ב-`web/src/lib/budget.js` (פונקציות טהורות + בדיקות). שדה חדש ברשומה – ברירת מחדל ב-`safeItem`.
- דוח חודשי כמו האקסל, גרפים, תובנות AI (`/ai`, עד 40 ביום), ייבוא מהאקסל של המשתמש (`lib/excelImport.js`), איפוס (`/reset`).
  **הקובץ האמיתי של המשתמש (נתונים כספיים) לא נכנס למאגר** – בבדיקות רק `fixtures/sample.xlsx` המומצא.
- ייבוא תנועות מהבנק/אשראי (מרכנתיל, מקס, כאל): `lib/transactions.js` + `lib/tables.js`, זיהוי עמודות לפי שמות, בלי כפילויות.
- מסך "סקירה" (`DashboardView`, `lib/insights.js`) + חשבוניות מ-Gmail (`api/mail/`: IMAP + סיסמת אפליקציה מוצפנת ב-`MAIL_KEY`, Claude Sonnet קורא
  חשבוניות; `lib/invoices.js`). **אסור להדפיס תוכן מיילים/חשבוניות ללוג או למאגר**; לא לבקש סיסמאות בצ'אט – רק בטופס באפליקציה.
- בקשות שינוי מתוך האפליקציה: `api/fixes.js` + `budget-fix.yml` + `budget/fixbot/` (כמו ביס; ענפים `budget-fix/*`, מאשרים מהאפליקציה).
- המשתמש ביקש: **למזג לבד** אחרי שהבדיקות ירוקות, ולבדוק שהעלייה הצליחה. לכתוב לו **רק בעברית**.

### יומן סוכר – ארוחות ואינסולין (`sugar/`)
- תיאור: `sugar/README.md`. יומן משותף לכמה אנשים, **בלי סיסמה** (המשתמשת ביקשה): ארוחות (מנות, סוכר לפני, אינסולין, מדידות אחרי), תפריט קבוע, מעקב ודפוסים, שיחת AI משותפת.
- `sugar/web` → https://yoman-sukar.pages.dev · `sugar/api` → Worker `yoman-sukar-api` (Durable Object `Diary` אחד, סנכרון לפי `rev`; alarm לתזכורת השבועית ב-Web Push). עלייה: `yoman-sukar.yml` אחרי מיזוג ל-main.
- בדיקה: `cd sugar/api && npm test` · `cd sugar/web && npm test && npm run build`. אותם כללים: טלפון + מחשב + מצב לילה, `useEffect` עם סוגריים.
- החישובים ב-`web/src/lib/diary.js` (פונקציות טהורות + בדיקות). שדה חדש – ברירת מחדל ב-`safeMeal` / `safeTemplate` / `safeSettings`.
- **רעיונות שלא בוצעו:** `sugar/IDEAS.md` (נכנס כשלא מבצעים, יוצא כשבוצע).
- **תוכנית מסחרית – תמיד כמצגת מעוצבת** (Artifact מסוג Slides, "Claude Design"), בעברית מימין לשמאל, ולא רק כמסמך. המצגת: https://claude.ai/artifact/Kyd1YLYtVLkCGBL2mQPnvt – עדכון = לעדכן אותה.
- המשתמשת ביקשה: **תמיד למזג לבד** את ה-PR (אחרי שהבדיקות ירוקות), לבדוק שהעלייה (`yoman-sukar.yml` על main) הצליחה, ולדווח.
- **בטיחות:** האפליקציה וה-AI לא נותנים מינון כהוראה – רק מה שהנתונים מראים, חישוב לפי הגדרות הצוות מסומן "חישוב בלבד", ותמיד "לבדוק עם הצוות".

### גלריה מסודרת – ניקוי הגלריה באנדרואיד (`galeria/`)
- תיאור ואפיון: `galeria/README.md`; רעיונות שלא בוצעו: `galeria/IDEAS.md`. מיון לנושאים, כפולות/דומות, מטושטשות, צילומי מסך ישנים, ומחיקה לפח.
- `galeria/web` (React) + `galeria/mobile` (Capacitor, `GalleryPlugin.java` – רשימה, ניתוח, תמונות מוקטנות, `createTrashRequest`).
  עלייה: `galeria.yml` אחרי מיזוג ל-main → https://galeria-app.pages.dev (גלריה לדוגמה) + `galeria.apk` להורדה.
- **הכול בתוך הטלפון** (ML Kit בלי אינטרנט) – תמונות לא נשלחות לשרת. שום דבר לא נמחק בלי סימון + אישור של אנדרואיד; מועדפות לא מוצעות.
- בדיקה: `cd galeria/web && npm test && npm run build`; קוד האנדרואיד נבדק רק בבנייה ב-Actions. טלפון + מחשב + מצב לילה, `useEffect` עם סוגריים.
- **למזג לבד** אחרי שהבנייה ב-`galeria.yml` ירוקה, ולבדוק שהעלייה הצליחה. אחרי עלייה – להוריד ולהתקין מחדש את `galeria.apk` מהאתר.
- כפתור "אחורה" של אנדרואיד: `web/src/lib/back.js` (חלון פתוח נרשם ב-`onBack`). מרווח לשורת המצב: `--safe-top` / `--safe-bottom` ב-`index.css`.

### מעצב הבית – הדמיית קיר / חדר אחרי שינוי (`home_design/`)
- תיאור: `home_design/README.md`. מצלמים קיר, כותבים שינוי או מבקשים רעיונות מהמעצב (Claude), ומחולל התמונות של Google מחזיר את אותו חדר אחרי השינוי; השוואת לפני / אחרי.
- `home_design/web` → https://meatzev-habayit.pages.dev · `home_design/api` → Worker `meatzev-habayit-api` (בלי שמירה; התמונות רק במכשיר, IndexedDB). עלייה: `home-design.yml` אחרי מיזוג ל-main.
- בדיקה: `cd home_design/api && npm test` · `cd home_design/web && npm test && npm run build`. אותם כללים: טלפון + מחשב + מצב לילה, `useEffect` עם סוגריים.
- **בלי סיסמה ובלי תקרת הוצאה** (המשתמש ביקש, אפליקציה אישית). סודות: `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`. שם מודל התמונות: `IMAGE_MODEL` ב-`api/wrangler.toml`.

### סרטון נדל"ן – סרטון תדמית מצילום או משרטוט (`nadlan_video/`)
- תיאור: `nadlan_video/README.md`. מעלים עד 20 תמונות (צילומים ו/או שרטוטים: חזית, תוכנית דירה); Claude מתכנן 4 עד 8 שוטים (שוט לכל תמונה, ולכל שוט הוא בוחר באיזו תמונה להשתמש), Google מצייר לכל שוט פריים פוטוריאליסטי, ומחולל הווידאו של Google (Gemini Omni) הופך אותו לסרטון של 8 שניות; הסרט המלא (כותרות + מעברים) מוקלט בדפדפן.
- `nadlan_video/web` → https://nadlan-video.pages.dev · `nadlan_video/api` → Worker `nadlan-video-api` (Durable Object `Studio`: סיסמה + תקרה יומית ב-`main`, ועבודת רקע לכל סרטון ב-`job:<מזהה>`; התמונות והסרטונים נשמרים רק במכשיר). עלייה: `nadlan-video.yml` אחרי מיזוג ל-main.
- בדיקה: `cd nadlan_video/api && npm test` · `cd nadlan_video/web && npm test && npm run build`. אותם כללים: טלפון + מחשב + מצב לילה, `useEffect` עם סוגריים.
- **נאמנות לבניין:** לא מנפישים שרטוט ולא ממציאים אדריכלות – תמיד מקור ← פריים ← אישור ← תנועת מצלמה אחת. ההנחיות ב-`api/director.js`, `still.js`, `video.js`; הסקיל `/nadlan-video` (`.claude/skills/nadlan-video/`) נשען עליהן.
- סרטון עולה כסף: **עם סיסמה** (נקבעת בכניסה הראשונה) ותקרה יומית ב-`api/wrangler.toml`. `nadlan-video-probe.yml` יוצר סרטון אמיתי (פחות מדולר) – רץ רק כשמשנים את הקוד שפונה ל-Google.
- התמונות ברשימה `project.images` (`{ key, kind }`), ושוט מצביע עליהן ב-`sources`; פרויקט / שוט ישן (`has`, `source`) נקרא דרך `projectImages` / `shotSources` ב-`web/src/lib/store.js`. כל שוט עולה כסף – לא להגדיל את `MAX_SHOTS` בלי לשאול.
- סגנון הסרטון (רחפן / סיור / דינמי / מיום ללילה / קלאסי): `STYLES` ב-`api/brief.js` – סגנון חדש מוסיפים שם (arc, camera, pace, calm) ובתוויות שבאפליקציה.
- המזהים של הבריף כפולים ב-`api/brief.js` וב-`web/src/lib/brief.js` – לשנות בשניהם (בדיקה מוודאת). שדה חדש – ברירת מחדל ב-`safeProject` / `safeShot`.
- המשתמש ביקש: **תמיד למזג לבד** את ה-PR (אחרי שהבדיקות ירוקות, כולל ה-probe כשהוא רץ), לבדוק שהעלייה (`nadlan-video.yml` על main) הצליחה, ולדווח.
- הבמאי (Claude): בלי `tool_choice` כפוי – `claude-opus-5-5` דוחה אותו (400). שינוי בקריאה ל-Claude או ל-Google נבדק ב-probe לפני מיזוג.

### ספר אישי – ספר דיגיטלי במתנה (`sefer/`)
- תיאור: `sefer/README.md`. שאלון על מישהו אהוב → Claude כותב ספר שלם (מתווה שמאשרים, ואז פרק אחרי פרק), Google מאייר כריכה ופרקים; קריאה על המסך ושיתוף בקישור. בלי הדפסה.
- `sefer/web` → https://sefer-ishi.pages.dev · `sefer/api` → Worker `sefer-ishi-api` (Durable Object `Shelf`: ספרים ששותפו + תקרה יומית). עלייה: `sefer-ishi.yml` אחרי מיזוג ל-main. (לא להתבלבל עם `seder/`.)
- בדיקה: `cd sefer/api && npm test` · `cd sefer/web && npm test && npm run build`. אותם כללים: טלפון + מחשב + מצב לילה, `useEffect` עם סוגריים.
- הספרים נשמרים במכשיר (IndexedDB); לשרת עולה רק ספר ששותף, ובלי מה שנכתב בשאלון (`toShared`). שדה חדש בספר – ברירת מחדל ב-`safeBook`.
- מזהי האירוע / טון / סגנון / אורך כפולים ב-`api/brief.js` וב-`web/src/lib/brief.js` – לשנות בשניהם (בדיקה מוודאת).
- בלי סיסמה; תקרה יומית ב-`api/wrangler.toml` (`DAILY_TEXT`, `DAILY_IMAGES`, `DAILY_SHARES`). הסופר לא ממציא עובדות על האדם.
- המשתמש ביקש: **תמיד למזג לבד** את ה-PR (אחרי שהבדיקות ירוקות), לבדוק שהעלייה (`sefer-ishi.yml` על main) הצליחה, ולדווח.
- **רומן למבוגרים** (`romance`): רומנטי-חושני ו**מרומז בלבד** – בלי תיאור מפורש בטקסט ובלי עירום באיורים (כללי השימוש של Claude ו-Google; לא להפוך למפורש).
  רק דמויות בדויות ובגירות, בלי תמונות של אנשים (השרת לא שולח תמונה למאייר), אישור גיל 18 בשאלון (נבדק בשרת) ובפתיחת קישור.

### הסדרה – 2K אבא נגד הבן (`sidra_2k/`)
- תיאור: `sidra_2k/README.md`. סדרות הטוב מ-7 בסגנון גרפיקת שידור (כל סדרה: שתי קבוצות + תקופה); לוחצים מי ניצח בכל משחק, כפתור שיתוף,
  "סדרה חדשה" וטבלת אלופים (היסטוריה בשרת). קבוצה חדשה – `TEAM` ב-`web/src/lib/series.js` + `TEAM_CODES` ב-`api/series.js` (בדיקה מוודאת) + צבעים ב-`index.css`.
- **רק המאסטר (המשתמש) משנה תוצאות** – סיסמה שנקבעת בכניסה הראשונה, נבדקת בשרת (`api/series.js`); כל השאר רק צופים. לא לעקוף.
- `sidra_2k/web` → https://sidra-2k.pages.dev · `sidra_2k/api` → Worker `sidra-2k-api` (Durable Object `Series` אחד). עלייה: `sidra-2k.yml` אחרי מיזוג ל-main.
- בדיקה: `cd sidra_2k/api && npm test` · `cd sidra_2k/web && npm test && npm run build`. אותם כללים: טלפון + מחשב + מצב לילה, `useEffect` עם סוגריים.
- לוגואים אמיתיים מ-`cdn.nba.com` (ב-CSP של `_headers`), עם נפילה לציור משלנו. **למזג לבד** אחרי שהבדיקות ירוקות ולבדוק שהעלייה הצליחה.

### שעון נוכחות (`shaon/`)
- תיאור: `shaon/README.md`. רישום שעות העבודה של העובדים (עבודה / חופש / מחלה, הערה ליום), סיכום חודשי, שכר משוער ושליחת סיכום לעובד (העתקה, וואטסאפ, מייל, CSV ל-Excel).
- `shaon/web` → https://shaon-nochechut-177.pages.dev · `shaon/api` → Worker `shaon-api` (Durable Object `Clock` אחד; הימים נשמרים לפי חודש, `m:YYYY-MM`). עלייה: `shaon.yml` אחרי מיזוג ל-main.
- בדיקה: `cd shaon/api && npm test` · `cd shaon/web && npm test && npm run build`. אותם כללים: טלפון + מחשב + מצב לילה, `useEffect` עם סוגריים. החישובים ב-`web/src/lib/clock.js` (פונקציות טהורות + בדיקות); שדה חדש ביום / בעובד – ברירת מחדל ב-`safeDay` / `safeEmployee`.
- **בלי סיסמה** (המשתמש ביקש, רק הוא משתמש); הגנה רק לפי כתובת האתר (`ALLOWED_ORIGINS`). עיצוב: `shaon/DESIGN.md` (אדום / שחור / אפור בהיר, Rubik + Heebo מקומיים). המאגר ציבורי: אין שמות / טלפונים של עובדים בקוד, בבדיקות או בלוגים.
- **תמיד למזג לבד** את ה-PR (אחרי שהבדיקות ירוקות), לבדוק שהעלייה (`shaon.yml` על main) הצליחה, ולדווח.

### זימון חלומות (`dreams/`)
- תיאור: `dreams/README.md`; עיצוב: `dreams/DESIGN.md`; רעיונות שלא בוצעו: `dreams/IDEAS.md`. כוונה ללילה, טקס שינה (לפי Barrett 1993), תנומת אדיסון (מחזיקים ירח; שחרור = צלצול), רישום בבוקר, יומן, תובנות, "ללמוד" עם מקורות.
- `dreams/web` → https://zimun-chalomot.pages.dev (בלי שרת). עלייה: `dreams.yml` אחרי מיזוג ל-main.
- בדיקה: `cd dreams/web && npm test && npm run build`. טלפון + מחשב + מצב לילה (ברירת המחדל כאן לילה), `useEffect` עם סוגריים.
- **החלומות רק במכשיר** (`zc_data`, גיבוי/שחזור בהגדרות) – לא לשלוח אותם לשום שרת בלי שהמשתמש ביקש. שדה חדש – ברירת מחדל ב-`safeEntry` / `safeIntention` / `safeSettings`. "לילה" = מ-15:00 עד 15:00 (`lib/night.js`).
- כל נתון מחקרי במסך "ללמוד" – עם מקור. לא להבטיח תוצאה, ולא ייעוץ רפואי.
- עדשות לפירוש (`web/src/lib/lenses.js`: Human Design, יונג, מסורת ישראל, גשטלט/אולמן/היל): שאלות הרהור מקומיות בלי AI ובלי רשת, תשובות ב-`entry.lensNotes`. מוצגות כמסורות לא כעובדות; Human Design מסומן כאזוטרי בלי ראיות. ציטוט או מקור חדש – רק אחרי אימות.

### על הגל – הפצת שירים לרדיו (`al_hagal/`)
- תיאור: `al_hagal/README.md`; פערים מול שירות דומה: `al_hagal/GAP-REPORT.md`; רעיונות שלא בוצעו: `al_hagal/IDEAS.md`. אמן מעלה שיר → אישור בעלים → מייל שבועי אחד לאנשי הרדיו → "חדר" אישי (`#/m/<סוד>`): האזנה, הורדה, תגובה → נתונים לאמן.
- `al_hagal/web` → https://al-hagal.pages.dev · `al_hagal/api` → Worker `al-hagal-api` (Durable Object `Hub` אחד, קבצים ב-R2 `al-hagal-files`). עלייה: `al-hagal.yml` אחרי מיזוג ל-main.
- בדיקה: `cd al_hagal/api && npm test` · `cd al_hagal/web && npm test && npm run build`. אותם כללים: טלפון + מחשב + מצב לילה, `useEffect` עם סוגריים.
- **אנשי מדיה רק בהסכמה:** נרשמו בעצמם, או כתובת שהתחנה מפרסמת בעצמה עם קישור למקור (נבדק בשרת). לא להעתיק רשימות של שירותים אחרים ולא לאסוף מיילים אישיים. **אין כתובות מייל במאגר** (ציבורי). "להפסיק לקבל" נאכף בשרת (`unsub:`).
- שליחה ידנית (mailto) עד שיהיה דומיין; אז Cloudflare Email Service (`MAIL_FROM` + `send_email` ב-`wrangler.toml`). בינתיים רק בארץ; טלוויזיה (`medium: 'tv'`) – המבנה מוכן, המסכים בהמשך.
- הקבועים ו-`earliestRelease` כפולים ב-`api/model.js` וב-`web/src/lib/model.js` – לשנות בשניהם (בדיקה מוודאת). שדה חדש – ברירת מחדל ב-`safeRelease` / `safeContact`.

### לידים וטפסים – בונה טפסים + CRM (`leads/`)
- תיאור: `leads/README.md`; עיצוב: `leads/DESIGN.md` (תמונת משרדים ברקע, כרטיס "הבא בתור" כחול, משטחים עגולים; **שינוי מראה – קודם להראות תמונה ולחכות לאישור**); רעיונות שלא בוצעו: `leads/IDEAS.md`. טופס בקישור → כל פנייה מקבלת מספר ונכנסת לתור → שלבים, תזכורות, צוות, Excel.
- `leads/web` → https://hashairu-pratim.pages.dev · `leads/api` → Worker `leads-crm-api` (Durable Object `Desk` אחד). עלייה: `leads-crm.yml` אחרי מיזוג ל-main.
- בדיקה: `cd leads/api && npm test` · `cd leads/web && npm test && npm run build`. מסכים: `node leads/api/dev.mjs --demo`. מערכת לדוגמה (`/demo`, הכול בדפדפן, תוכן מומצא ב-`api/seed.js`): שינוי במבנה הנתונים – להעלות `VERSION` ב-`web/src/demo/server.js`. טלפון + מחשב + מצב לילה, `useEffect` עם סוגריים.
- **פרטים של אנשים אמיתיים:** כניסה עם סיסמה, הרשאות נבדקות בשרת, ובלי שמות / טלפונים / תשובות בקוד, בבדיקות או בלוגים. `model.js` כפול (בדיקה מוודאת); שדה חדש – ברירת מחדל ב-`safeForm` / `safeLead`.
- **תמיד למזג לבד** את ה-PR (אחרי שהבדיקות ירוקות), לבדוק שהעלייה (`leads-crm.yml` על main) הצליחה, ולדווח.

### מלתחה – הארון שלי (`meltacha/`)
- תיאור: `meltacha/README.md`; עיצוב: `meltacha/DESIGN.md` (מבנה של חנות אופנה בשחור-לבן עם נגיעות זהב קטנות – לא כמו מודעה; Karantina + Heebo, זהב למחמאות).
- מעלים צילום מראה → עריכה קצרה (סיבוב / היפוך, Google מוריד את הטלפון מהיד: ידיים בכיסים / לצידי הגוף, `api/render.js`) → פרטים, הערות ומחמאות →
  Claude מזהה את הבגדים ומתאים לפריטים שכבר בארון (`api/ai.js`) → קטלוג כמו בחנות. סטייליסט מרכיב סטים **רק ממזהים שבארון** (השרת מסנן).
- `meltacha/web` → https://meltacha.pages.dev · `meltacha/api` → Worker `meltacha-api` (Durable Object `Closet` אחד: נתונים + תמונות, אותו ארון בטלפון ובמחשב). עלייה: `meltacha.yml` אחרי מיזוג ל-main.
- בדיקה: `cd meltacha/api && npm test` · `cd meltacha/web && npm test && npm run build`. מסכים: `node api/dev.mjs` (AI מדומה). טלפון + מחשב + מצב לילה, `useEffect` עם סוגריים.
- **בלי סיסמה** (המשתמש ביקש; הגנה רק לפי כתובת האתר). תקרה יומית `DAILY_FIX` / `DAILY_AI`. המבנה כפול ב-`api/model.js` וב-`web/src/lib/model.js` (זהים, בדיקה מוודאת); שדה חדש – ברירת מחדל ב-`safeItem` / `safeOutfit`.
- **המאגר ציבורי – אין תמונות אמיתיות של המשתמש בקוד, בבדיקות או בלוגים** (ה-probe מצייר דמות בדויה).
- בקשות שינוי מתוך האפליקציה (`#/requests`): `api/requests.js` + `meltacha-fix.yml` + `meltacha/fixbot/` (כמו ביס; ענפים `meltacha-fix/*`, מאשרים מהאפליקציה). בלי סיסמה (המשתמש בחר), עד 5 ביום.

### Roni’s Wishlist – אתר דילים וקופונים (`deals/`)
- תיאור: `deals/README.md`; עיצוב: `deals/DESIGN.md` (בוטיק: לבן ואדום-יין, קולב, Bodoni + כתב יד – לפי הלוגו של המשתמש); רעיונות שלא בוצעו: `deals/IDEAS.md`; התאמה מול אתר קיים: `deals/GAP-REPORT.md`.
- דילים וקופונים (בעיקר AliExpress) שמוסיפים ביד בניהול (`#/admin`), Claude כותב כותרת ותיאור בעברית (`api/ai.js`, תקרה `DAILY_AI`, לא ממציא מחירים). לא חנות – "לקנייה" עובר דרך `/go/<id>` (ספירה + הפניה רק לקישור השמור).
- `deals/web` → https://ronis-wishlist.pages.dev · `deals/api` → Worker `ronis-wishlist-api` (Durable Object `Site` אחד, גם התמונות). עלייה: `ronis-wishlist.yml` אחרי מיזוג ל-main.
- בדיקה: `cd deals/api && npm test` · `cd deals/web && npm test && npm run build`. מסכים: `node api/dev.mjs` (דילים לדוגמה רק שם). טלפון + מחשב + מצב לילה, `useEffect` עם סוגריים.
- **ניהול בסיסמה** שנקבעת בכניסה הראשונה, נבדקת בשרת (נעילה אחרי 6 טעויות). המבנה כפול ב-`api/model.js` וב-`web/src/lib/model.js` (זהים, בדיקה מוודאת); שדה חדש – ברירת מחדל ב-`safeDeal` / `safeCoupon`.
- **רק מה שגלוי** באתרים אחרים – בלי להעתיק קוד, טקסטים, עיצוב, שם או לוגו. בלי דילים / מחירים מומצאים באתר האמיתי. קישור שותפים – של המשתמש בלבד (שדה `affiliate`).

### מגדל פיקוח – פאנל לכל השיחות (`migdal_pikuach/`)
- תיאור: `migdal_pikuach/README.md`. Mod ל-Claude Code (לא אתר, בלי עלייה לאוויר): פאנל עם כל השיחות, מי מחכה, ועלות. מותקן דרך שמירה לחשבון (`SavePlugin`); אחרי שינוי – לשמור שוב.
- בדיקה: `claude plugin validate migdal_pikuach` · `claude plugin test migdal_pikuach`. לא להציג נתון מומצא: לא ידוע = "—". לא לעקוף את הסימון "הודעה משיחה אחרת".

### טוטו (`toto_predictor/`)
- תיאור: `toto_predictor/README.md`. רץ בהפעלה ידנית (`toto-weekly.yml`), האתר ב-GitHub Pages (`pages-deploy.yml`).

### חשבוניות סקאלה (`scala_invoices/`)
- תיאור: `scala_invoices/README.md`. רץ פעם בחודש (`scala-invoices.yml`).

### סקילים לאינסטגרם (`.claude/skills/ig-*`)
- 13 סקילים מהחבילה `Jakeschincariol/instagram-agent-skill` (רישיון MIT, `.claude/skills/LICENSE-instagram-agent-skill`). מפעילים בצ'אט: `/ig-reel`, `/ig-caption` וכו'.
- תוכן שיווקי על mat-kon: המסר והייחודיות ב-`.claude/instagram/mat-kon.md` – לעדכן אותו כשנוסף פיצ'ר בולט או משתנה המסר.
- קובץ "הקול האישי" וקובצי העבודה שלהם: `.claude/instagram/` (במאגר, כדי שיישמרו בין שיחות). המאגר ציבורי – לא לשים שם מידע פרטי.
- הסקילים לא מפרסמים כלום ולא נכנסים לאינסטגרם: רק כותבים טקסט. לכתוב למשתמש בעברית גם כשהסקיל באנגלית.
- **לפני כל הוראה ליצירת סרטון (Flow):** קודם להציג למשתמש את הטקסט המלא של הסרטון (דיבור + טקסט על המסך) ולחכות לאישור. תסריטים: `.claude/instagram/reels-*.md`.

### מסחר יומי – 11 סקילים (`.claude/skills/trader-*`)
- מהחבילה `Jakeschincariol/day-trader-skill` (MIT, `.claude/skills/LICENSE-day-trader-skill`, commit `3d0f4ef`): סורק גרפים, חדשות, תזמון כניסה/יציאה, "מכונת הזמן" (10,000 הדמיות), תקציב, סיכון, פקודות, התראות, דוחות רבעוניים, עסקאות חברי קונגרס.
  מפעילים בצ'אט: `/trader-scanner`, `/trader-timemachine` וכו'. Python רגיל בלי התקנות; נתונים חינמיים (Yahoo, Nasdaq Trader, SEC, House Clerk) – צריך שהכתובות יהיו מותרות ברשת של הסביבה.
- הנתונים נכתבים לתיקייה `trader/` – **לא נכנסת למאגר** (ב-`.gitignore`, המאגר ציבורי). כתובת מייל ל-SEC (`sec_user_agent`) – רק אחרי שהמשתמש אישר, ולא בקובץ שנכנס ל-commit.
- **בלי מסחר אמיתי:** `trader-broker` לא מחובר לשום ברוקר (אין Alpaca ואין מפתחות); מציג רק כרטיס פקודה. תמיד "לא ייעוץ השקעות". לכתוב למשתמש בעברית.

### Opus 5.6 כיועץ – בכל מקום (`.claude/skills/fable-advisor`)
- המבצע עושה את העבודה (Sonnet 5.5), Opus 5.6 מייעץ ברגעים החשובים. בשיחות כאן: `.claude/settings.json`. בבוטים שמתקנים אפליקציות
  (`bis-fix`, `budget-fix`, `mat-kon-fix`, `tsevet-dev`, `tsevet-smartedit`, `seder-requests`, `meltacha-fix`): `--model` Sonnet + `--advisor claude-opus-5-6`;
  לשינוי בלי קוד – משתני GitHub `<APP>_MODEL` / `<APP>_ADVISOR` (`off` לכיבוי). בוט או workflow חדש עם Claude – באותה שיטה.

### שיווק וקריאייטיב לעסק (`.claude/skills/marketing-*` ועוד)
- 16 סקילים מ-`coreyhaines31/marketingskills` (MIT, `.claude/skills/LICENSE-marketingskills`, commit `7f27586`): `marketing-ideas`, `marketing-plan`, `marketing-council`,
  `product-marketing`, `content-strategy`, `social`, `ad-creative`, `copywriting`, `copy-editing`, `offers`, `launch`, `events`, `marketing-psychology`, `customer-research`, `ads`, `emails`. רק טקסט (בלי `evals/`).
- `marketing-gantt` (שלנו): גנט שיווק חודשי בעברית – Artifact פרטי ו/או Excel. מתחילים ברעיונות/תוכנית ואז גנט.
- **המאגר ציבורי:** פרטי עסק של המשתמש (כולל `.agents/product-marketing.md`) – רק ב-scratchpad, לא ב-commit. לכתוב למשתמש בעברית גם כשהסקיל באנגלית.

### הסוכנות – 283 מומחים (`.claude/skills/agency`)
- Agency Agents (MIT, `.claude/skills/LICENSE-agency-agents`), אותה גרסה כמו בבוטים של צוות (`AGENCY_SHA`). מפעילים בצ'אט: `/agency` או "סוכנות".
- סקיל אחד שטוען מומחה אחד לפי צורך (חיפוש ב-`INDEX.md`) – לא כ-subagents, כדי לא לטעון 283 תיאורים לכל שיחה.
- עדכון גרסה: `AGENCY_SHA` ב-`tsevet/api` **וגם** להעתיק מחדש את `experts/`. הכללים במאגר תמיד גוברים על המומחה.

### ECC – תוכנית לפני שבונים (`.claude/skills/ecc`)
- רק שני חלקים מ-ECC (MIT, `.claude/skills/LICENSE-ecc`, גרסה קבועה `ECC_SHA` ב-`SKILL.md`): `/ecc plan` (תוכנית + אישור לפני קוד) ו-`/ecc build-fix`.
- **לא להתקין את ההרחבה המלאה** (`claude plugin install ecc@ecc`): כ-30 אלף מילים בכל שיחה, ו-28 hooks שחוסמים עריכות ועלולים לתקוע את בוטי התיקון. הוחלט בשיחה עם המשתמש.

### סקילים לעיצוב (`.claude/skills/frontend-design`, `.claude/skills/impeccable`)
- `frontend-design` (Anthropic) ו-`impeccable` (pbakaus, Apache-2.0) – לעיצוב מחדש ולעיצוב מסכים חדשים, כדי שהאפליקציות לא ייראו אותו דבר (בלי הכתום הקבוע). לכל אפליקציה זהות משלה, ותוכנית העיצוב ב-`<app>/DESIGN.md`.
- מ-impeccable הותקנו רק ההנחיות (`SKILL.md`, `reference/`); כלי ה-`scripts/` לא הותקן (מוריד ומריץ קובץ חיצוני) – במקומו בודקים בצילומי מסך עם Playwright.
- לתלת־ממד (Three.js): `threejs-aaa-graphics-builder`, `threejs-procedural-materials`, `threejs-bloom`, `threejs-camera-direction`, `threejs-game-ui-designer` – רק ההנחיות (בלי scripts ובלי הורדות); בודקים בצילומי מסך עם Playwright.

### כלי עריכת וידאו (`.claude/skills/` – `color-grade`, `beats-and-cuts`, `before-and-after`, `hand-drawn`, `motion-graphics`, `video-effects`)
- מצרפים סרטון בצ'אט וכותבים `/color-grade` וכו'. הסבר בעברית: `.claude/skills/video-tools/README.md`; קוד משותף: `video-tools/lib.py` (ffmpeg + Pillow).
- **אפקטים לסרטון "מדבר למצלמה"** (`/video-effects`, `video-effects/effects.py`): 10 אפקטים, הדמות נגזרת בכל פריים (מודל selfie של MediaPipe דרך `ai-edge-litert`, בלי libEGL) והאפקט מאחוריה. פריים לדוגמה (`--preview`) ואישור לפני רינדור. בהשראת hodaya-ai.com – בלי להעתיק לשם את הפרומפטים / תמונות הרפרנס שלהם (המאגר ציבורי).
- **תמלול עברית / כתוביות:** `video-tools/transcribe_he.py` – המודל של ivrit.ai (מדויק בעברית, תזמון לכל מילה), יורד מ-Hugging Face פעם בשיחה (1.6GB, ~דקה).
- טקסט בעברית: רק דרך `text_png` / `pill_png` (Pillow עם raqm) או Chromium – `drawtext` של ffmpeg הופך עברית. הגופן: `video-tools/fonts/Rubik.ttf` (OFL).

### "טלפורט" – החלפת רקע ובגדים בסרטון אמיתי (`.claude/skills/teleport-video`)
- **מילת הקוד "טלפורט"** (או `/teleport-video`): סרטון של המשתמש מדבר למצלמה → אותן פנים, תנועות וקול, במקום אחר ובבגדים אחרים. הפרומפטים ב-`prompts.md`.
- תמונה לכל סצנה → **אישור** → מחיר בקרדיטים → **אישור** → וידאו (Higgsfield Genjutsu Lite אם מחובר, אחרת Creative Claw) → הקול תמיד מהצילום המקורי.
- רק המשתמש עצמו או מבוגר שהסכים; לסמן AI בפרסום; הסרטונים והתמונות לא נכנסים למאגר.

### סטודיו וידאו – סגנונות, פרומפטים ותנועות (`.claude/skills/video-studio`)
- **לפני כל סרטון חדש** שאין לו סקיל משלו: `/video-studio` – בחירת כלי לפי מטרה, 70 סגנונות ואיך בונים אותם (`styles.md`), תבניות פרומפטים (`prompts.md`),
  6 תנועות מוכנות לרינדור (`moves.html`), כלים ומחירים (`tools.md`), ובדיקה לפני שליחה. הכללים הקבועים כאן גוברים עליו.
- נלמד מ-rt-ai.co.il/video-studio (מוגן בזכויות יוצרים): הכול בניסוח שלנו עם קישור למקור – לא להעתיק משם טקסטים, פרומפטים ארוכים או סרטונים למאגר.

### קריינות בעברית לסרטונים – תמיד Google (המשתמש ביקש, 23.12.2026)
- ב-Creative Claw: `speech/gemini-3.8-flash-tts`, קול ישראלי (ברירת מחדל "איתן הקריין", `voice_hkpuo7p70xmj`; קליל: "יוני המגיש", `voice_a4ljjuermoys`), עם ניקוד מלא וטון ב-`extras.style`. לא ElevenLabs.
- לפני הקלטה – לתת למשתמש את המלל המלא לאישור / ניקוד. (לא נוגע ל"נועה" בסרטוני ההדרכה.)

### סרטוני הסבר מונפשים (`.claude/skills/anything2explainer`)
- Anything2Explainer של Vincent Wei (commit `0c118b3`): נושא → סרטון הסבר מונפש (Remotion, רקע כהה, קריינות, כתוביות, פס פרקים). מפעילים: `/anything2explainer`.
- **רישיון PolyForm Noncommercial** (`.claude/skills/LICENSE-anything2explainer`) – לשימוש אישי בלבד; שימוש מסחרי (לקוחות, עסק) דורש אישור מהמחבר. שונה משאר הסקילים כאן. לסרטוני משחקים (גם מסחרי) – `match-video` שלנו.
- עברית נוספה אצלנו: `HEBREW.md` (Rubik, מימין לשמאל, `bidi()` למספרים, קריינות מוכנה + `scripts/byo_timeline.py`). דוגמה: `examples/mufc_he/` (מנצ'סטר יונייטד).
- לבנות בתיקייה זמנית (scratchpad), לא בתוך תיקיית הסקיל. הסרטון עצמו לא נכנס למאגר – נשלח ב-`SendUserFile`. קריינות (Creative Claw) עולה קרדיטים.

### סרטון ניתוח משחק – עברית + אנגלית (`.claude/skills/match-video`)
- **הסקיל שלנו** (נכתב מאפס, בלי קוד מ-anything2explainer – לא להעתיק משם): `match.json` אחד למשחק → `match_he.mp4` + `match_en.mp4`, וגרסה קצרה לאורך לטיק-טוק / רילס (`short.scenes`, `render.sh en --vertical` → `match_en_v.mp4`). מפעילים: `/match-video`.
- תהליך: מחקר מכמה מקורות (`research.md` עם קישורים) → `match.json` → `images.py` (רשימת תמונות לבקש מהמשתמש; **לחכות לו**) → תמונות AI רק לאווירה (בלי סמלים/פנים) → קריינות Creative Claw (קרדיטים) → `render.sh he|en`.
- הכול ב-scratchpad; תמונות המשתמש והסרטונים לא נכנסים למאגר. Remotion: חינם ליחידים ולחברות עד 3 עובדים.
- סצנה חדשה: רכיב ב-`template/src/scenes/` + `SCENES` ב-`Film.tsx` + `types.ts` + טבלה ב-`SKILL.md`.
- כל סרטון מוכן (גם לא של משחק) נשמר ב**ספריית תוכן** (`content_library/`, שלב 7 ב-`SKILL.md`). ללמוד משם איזה תוכן עובד.

### הוקים לסרטונים קצרים (`.claude/skills/video-hooks`)
- **הסקיל שלנו** (עקרונות מעובדים מ-`viral-hooks` של Vyral, MIT, `.claude/skills/LICENSE-vyral-content-skills`; בלי הקטע הפרסומי שלהם). מפעילים: `/video-hooks`.
- לפני כל תסריט קצר: 6–10 הוקים מ-3 סוגים, ציון ב-`ig-reel/hookscore.py`, 3 הטובים למשתמש לבחירה. בגרסה לאורך של `match-video` / `story-video` הסצנה הראשונה היא `hook` – מלאה כבר בפריים 0, והחתימה רק אחרי 2 שניות.

### סרטון סיפור תיעודי – יוטיוב ארוך + קצר לאורך (`.claude/skills/story-video`)
- **הסקיל שלנו** (בסיס טכני מ-`match-video`): `story.json` אחד → סרטון של 5–8 דק׳ ליוטיוב (`story_en.mp4`) + 45–75 שנ׳ לאורך (`story_en_v.mp4`) + 3 תמונות שער לבחירה (`scripts/thumb.py`). מפעילים: `/story-video`.
- השיטה: מחקר (כל עובדה משני מקורות) → תסריט עם הוק ב-10 השניות הראשונות ולולאה פתוחה כל דקה → **אישור המשתמש על התסריט והקרדיטים** → איורי AI (בלי לוגואים / פנים אמיתיות) מונפשים בקוד → קריינות (fenrir) + מוזיקה קבועה (נערבבת ב-`build.py`).
- אסון / מוות: טון מכבד, בלי תיאורים ותמונות קשים. הכול ב-scratchpad; הסרטונים נכנסים לספריית התוכן (`topic`: "סיפור").

### ספריית תוכן – הסרטונים של עמוד התוכן (`content_library/`)
- תיאור: `content_library/README.md`. כל סרטון ש-Claude מכין נכנס לכאן לפי נושא: הסרטונים, הטקסטים לפוסט, סימון AI; המשתמש רושם מתי עלה וצפיות / לייקים / תגובות / שיתופים בכל רשת, ו"מה עובד" מראה ממוצע לנושא.
- `content_library/web` → https://sifriyat-tochen.pages.dev · `content_library/api` → Worker `sifriyat-tochen-api` (Durable Object `Library` + R2 `sifriyat-tochen-files`). עלייה: `sifriyat-tochen.yml` אחרי מיזוג ל-main.
- בדיקה: `cd content_library/api && npm test` · `cd content_library/web && npm test && npm run build`. טלפון + מחשב + מצב לילה, `useEffect` עם סוגריים. המבנה כפול ב-`api/model.js` וב-`web/src/lib/model.js` (זהים, בדיקה מוודאת).
- נעול בסיסמה (נקבעת בכניסה הראשונה). Claude נכנס עם "המפתח ל-Claude" שנשמר כ-network secret בסביבה (`request_credential`) – לא בצ'אט ולא במאגר; בלי הרשאת מחיקה.
  הכלי: `content_library/tools/library.py add|get|check`.
- מספרים מיוטיוב אוטומטית (`api/youtube.js`, alarm כל 3 שעות): מפתח גוגל בהגדרות (רק הבעלים, לא חוזר לדפדפן, נשלח בכותרת `x-goog-api-key`) + ערוץ לכל עמוד (`yt:channels`): סרטון חדש מתחבר לבד לפי הכותרת ליוטיוב בטקסטים של הפריט – **הכותרת ליוטיוב בטקסט עם תווית "יוטיוב"** (בסדרה: `Part N` + `Title:`), או קישור בשדה `link`. "אחרי יום" רק בגיל 24–48 שעות; שיתופים לא נרשמים. טיק-טוק אוטומטית (`api/tiktok.js`): Client secret בהגדרות (רק בשרת) + "לחבר טיק-טוק" לכל עמוד (OAuth, Sandbox), זיהוי לפי הכיתוב בטקסט עם תווית טיקטוק / כיתוב / רילס. טיוטה לטיק-טוק (`/tiktok-draft`, `library.py draft <id>`): הסרטון נכנס לתיבה של החשבון ומפרסמים משם ידנית – לשלוח רק כשהמשתמש ביקש. לפני רעיון לסרטון חדש – `get`, ולראות איזה נושא הביא יותר צפיות.
- המאגר ציבורי: אין סרטונים, תמונות או טקסטים של המשתמש בקוד, בבדיקות או בלוגים. **למזג לבד** אחרי שהבדיקות ירוקות ולבדוק שהעלייה הצליחה.
- **מינוח לעמוד מכבי חיפה (המשתמש ביקש):** מכבי חיפה – מכבי תל אביב = **"הקלאסיקו" / "הסופר קלאסיקו הישראלי"**, לא דרבי. "דרבי" = רק מול הפועל חיפה.
  תמיד **"מכבי תל אביב"** במלואו – לעולם לא "מכבי" לבד (בקריינות, בכתוביות, בטקסטים ובנושאים בספרייה).
- **מסך "היום" (הבית של הספרייה) הוא המקום היחיד שהמשתמש פותח** (ביקש, 22.12.2026: "איבדתי את זה"): מה להעלות, לאן ומתי, הורדה והעתקה. לכן כל סרטון מוכן חייב להיכנס ללוח (`plan`) עם שעה,
  ובטקסטים תוויות ברורות: "טיקטוק / אינסטגרם", "יוטיוב" (`כותרת:` / `Title:` ואז `תיאור:` / `Description:`), "תגובה ראשונה"; בסדרה `Part N` לפני כל חלק. בלי הוראות פנימיות בתוך הטקסט להעתקה.
- **בלי נקודה בסוף משפט (המשתמש ביקש, 24.12.2026)** – בשני העמודים, בכל מה שכתוב: כתוביות, טקסט על המסך, כיתובים לפוסט, כותרת ותיאור ליוטיוב ותגובה ראשונה. פשוט יורדים שורה. סימן שאלה וסימן קריאה נשארים. במלל שנשלח לקריינות (`spoken`) הנקודות נשארות – הן קובעות את ההפסקות.
- **כל סרטון נותן ערך** (המשתמש ביקש, 22.12.2026): תובנה שאוהד לא ידע – ניתוח, דפוס בנתונים, השוואה, "למה זה קרה" – ולא לספר מחדש תוצאה או סיפור ידוע. המבחן לפני תסריט: "מה הצופה יודע עכשיו שלא ידע?" במשפט אחד; אין תשובה – נושא אחר.
  **המספר הוא רק הפתיחה, הערך הוא ההסבר** (המשתמש ביקש שוב, 23.12.2026: "לא לזרוק סתם נתונים או לספר סיפורים"). כל סרטון, בשני העמודים, עונה לפי הסדר על שלוש שאלות:
  (1) **מה קורה?** נתון אחד מרכזי, לא חמישה. (2) **למה זה קורה?** הסבר שאוהד יכול לחזור עליו לחבר, מבוסס על מקורות (פרשנות – לסמן כפרשנות, לא להמציא). (3) **על מה להסתכל במשחק הבא?** דבר אחד מוחשי. חסרה תשובה לאחת – לשנות את התסריט או את הנושא.
- **אורך הסרטונים (המשתמש ביקש, 23.12.2026: "לגוון עם קצת יותר ארוכים"). גובר על האורך ומספר הסצנות שבטקסט המשימה:** בימים **ראשון, שלישי וחמישי** – סרטון של **70–90 שניות** (לא פחות מ-65), לאורך, 7–9 סצנות; בשאר הימים – קצר כרגיל.
  - הזמן הנוסף הולך ל"למה זה קורה" ולדוגמה מוחשית, לא לעוד מספרים. הוק מהפריים הראשון, לולאה פתוחה אחרי ההוק ועוד הפתעה בערך באמצע, שינוי על המסך כל 2–4 שניות. אין מספיק תוכן ל-70 שניות – לעשות קצר, לא למרוח.
  - קרדיטים: עדיין עד 30 לסרטון. מוזיקה בארוך – קודם רצועה קיימת מהחשבון (`search_assets`, בלי עלות) בלופ (`-stream_loop`; ב-story-video זה קורה לבד); חדשה רק אם הסכום נשאר עד 30. לבדוק מחיר לפני (`estimate_generation`).
  - ב-`kind` בספרייה: "ארוך לאורך (70–90 שנ׳)", וב-`summary` לציין את האורך. **אחרי 6.1.2027** – להשוות צפיות אחרי יום בין ארוכים לקצרים, לכל עמוד ורשת בנפרד, ולהמליץ למשתמש אם להמשיך.
- **תנועות בסרטונים (המשתמש ביקש, 26.12.2026):** בכל סרטון, בשני העמודים, 2–4 אפקטים משדה `fx` (מילה שנוחתת, עיגול / חץ שמציירים את עצמם, X אדום, קלטת אחורה) – הטבלה ב-`SKILL.md` של `match-video` / `story-video`.
  רק כשהם מסבירים את ה"למה", ובדיקת פריים שהם לא מכסים פנים, כתובית או קרדיט. כלל התמונות האמיתיות לא משתנה.
- **סגנון מראה לכל סרטון (המשתמש ביקש, 26.12.2026: "לנסות ולשנות דברים, לראות מה יותר תופס"):** 70 סגנונות מוכנים בשתי התבניות, שדה `style` אחד. לפני כל סרטון יומי: `python3 .claude/skills/video-studio/skins/pick.py united|haifa` –
  מציע את הסגנון הבא לפי מה שכבר נוסה וכמה צפיות הביא (כל סרטון רביעי "רגיל", להשוואה). **חובה** לרשום ב-`summary` בספרייה `סגנון: <id>` (או `סגנון: רגיל`). אפשר לבחור אחר אם הנושא דורש. אסון / מוות – תמיד רגיל. פרטים: `.claude/skills/video-studio/skins/README.md`.
- **יום סאטירה (המשתמש אישר, 27.12.2026): פעם בשבוע בכל עמוד, במקום הסרטון הרגיל** – מכבי חיפה ביום **רביעי**, מנצ'סטר יונייטד ביום **שישי**. באותו יום יש משחק, או שמחכה ניתוח של משחק מאתמול – הסאטירה זזה ליום הבא.
  - למה: הראשונה (25.12) הגיעה ל-14 אלף צפיות ביוטיוב, פי 10 מכל סרטון אחר (בטיק-טוק רק 381). אחרי 3 סאטירות בכל עמוד – להשוות ולהמליץ אם להמשיך.
  - איך: 45–65 שניות, אנימציה מצוירת שלנו (בלי צילומים, בלי תמונות AI, בלי לוגואים). רעיון אבסורדי אחד שנולד מאירוע אמיתי ועדכני, קריינות **שמחה ומשועשעת** ומוזיקה קופצנית וקלילה (המשתמש ביקש, 30.12.2026: הרציני "מאוד מלו"; הקולות: עברית "יוני המגיש", אנגלית `Puck`, ולכתוב ב-`extras.style` cheerful / playful), שלוש הסלמות, סוף מפתיע ושאלה. לא לחזור על בדיחה או סוף שכבר היו.
    לסאטירה לא חלים "שלוש השאלות", סגנון המראה וימי האורך. ב-`topic`: "סאטירה", ובטקסטים #סאטירה.
  - צוחקים על קבוצות ועל מצבים, לא על אדם: בלי ציטוטים מומצאים בשם אדם אמיתי, בלי פציעות, אסונות, משפחה, דת או מוצא. **את המלל שולחים למשתמש לאישור לפני הקריינות** (מכינים יום קודם); אין תשובה – סרטון רגיל באותו יום.
- **מה עובד (נבדק 26.12.2026, לקרוא לפני בחירת נושא):** בטיק-טוק של מכבי חיפה – יריבות וזיכרון (5,344 ו-4,050 צפיות) וסרטון לפני הבעיטה ביום משחק (1,399 ביום הראשון); ניתוח נתונים יבש ירד עד 41.
  לכן הפתיחה בחיפה היא רגש, יריבות או שאלה שמתווכחים עליה, והנתון וההסבר באים אחריה. ביום משחק – תמיד סרטון שעולה לפני הבעיטה. לא להתחיל סדרות היסטוריה בהמשכים.
- **לפני בחירת נושא (המשתמש ביקש, 28.12.2026): `python3 .claude/skills/trend-scout/scout.py united|haifa`** – מה עקף עכשיו את החציון אצל חשבונות דומים ואצלנו, ומה הנצפה ביוטיוב החודש. לוקחים נושא וזווית, לא טקסט / צילומים / עובדות. ב-`summary` לרשום `טרנד: <מה ראינו>` (או `טרנד: אין`).
  - **נבדק 28.12.2026 (מדגם קטן, כיוון ולא הוכחה).** יונייטד: אצל עמוד האוהדים הגדול שאלות בחירה על חלון ינואר ("מי החלוץ החדש?") הביאו עד פי 2.3 מהחציון ויותר תגובות מכל סוג אחר; "מה אם יונייטד באמת תרד?" הגיע ל-2.2 מיליון ביוטיוב בערוץ שאינו של המועדון. ניתוח טקטי אצלנו נשאר סביב החציון.
    חיפה: שלושת הסרטונים החזקים שלנו הם מול מכבי תל אביב (פי 4.4, 3.2, 2), וההפסד להם הביא הכי הרבה תגובות (12 ל-1000). בעמודים הישראליים תופסים רגע מצחיק / מוזר וציטוט חד אחרי משחק.
  - לכן לפחות פעמיים בשבוע בכל עמוד: שאלה שמכריחה לבחור צד בין אפשרויות עם שמות (שחקן א' או ב'), עם נתון אחד לכל אפשרות.
- **בדיקת סרטון לפני שליחה: `/watch`** (`.claude/skills/watch/`, מקומי, בלי מפתח) – כולל מבט צפוף על 4 השניות הראשונות; **אף תמונה לא נשארת יותר מ-5 שניות** (נמדד 28.12: אצלנו היו קטעים של 9–11 שניות על אותה תמונה): סצנה ארוכה = שתי תמונות (`photos: [א, ב]`) או סצנה נוספת, ובין לבין `fx`. כתובית שמתחלפת לא נחשבת שינוי. גם לפירוק סרטון שהמשתמש מעלה. **טקסט באנגלית (יונייטד): `/humanizer`** לפני הקריינות.
- **שניות 4–12 (נמדד 30.12.2026 בגרפי הצפייה של שני סרטוני חיפה ביוטיוב; כיוון, לא הוכחה):** "למה לחצה ולא הבקיעה" (412 צפיות) החזיק 100% עד שנייה 4 ונפל ל-39% בשנייה 12, בדיוק כשההוק התחלף לציטוט על רקע כהה ואחריו רשימת טקסט. הסאטירה (18 אלף) נשארה באותו זמן על כ-82%, ו-62% הגיעו כמעט לסוף.
  לכן הסצנה השנייה והשלישית: פנים או פעולה בתמונה בהירה, והתשובה להוק מתחילה עד שנייה 6. בלי ציטוט, רשימה או רקע כהה לפני שנייה 15. בסאטירה הבדיחה מתחילה עד שנייה 6. ביוטיוב 97% מצפיות הסאטירה הגיעו מפיד השורטס.
- **כותרת ליוטיוב: `/yt-package`** – כותבים 5, מריצים `title.py` עם ההוק כ-`--thumb`, ובוחרים: העניין ב-40 התווים הראשונים, והכותרת לא חוזרת על ההוק. **גרף צפייה (CSV או צילום מסך) שהמשתמש שולח: `/yt-retention`** – באיזו שנייה עוזבים ומה נאמר שם; דבר אחד לתקן בסרטון הבא.
  משאר החבילה (9 סקילים `yt-*`) לא הותקן: כפול למה שיש (`trend-scout`, `video-hooks`, `ig-reply`, `ig-plan`, `story-video`).
- **תמונה חייבת להיות קשורה ישירות למה שנאמר (המשתמש, 29.12.2026: "סרטון גרוע, תמונות לא קשורות")** – גובר על "לא לחזור על תמונות". חסרה תמונה מתאימה – לבקש, לא למלא בישנה או בשחקן אחר.
- **Claude הוא מנהל הסושיאל (המשתמש ביקש, 30.12.2026: "תחשוב לבד, אל תחכה לי"):** לקרוא את `content_library/STRATEGY.md` לפני כל סרטון; ההחלטות שם גוברות על כללים ישנים כאן (יונייטד בטיק-טוק בעברית, סיכום באותו ערב אחרי משחק, סאטירה ליוטיוב).
- **רעיונות עם תאריך:** `content_library/IDEAS.md` – לקרוא לפני בחירת נושא. רעיון שמתאים לעמוד ולתאריך של היום קודם לכל נושא אחר, אלא אם שיחקו אתמול או שהעובדות לא מתאמתות.
- **הודעת הסיום של הסרטון היומי – קצרה ותמיד באותו מבנה** (עד 6 שורות): שם העמוד · הסרטון (או "אין סרטון חדש" ולמה) · מתי עולה ולאן · מה חסר ממך (או "כלום") · קישור למסך "היום". תקלות וצפיות חריגות – רק שורה אחת, אם יש.
  כל משימה מטפלת רק בעמוד שלה.
- **הסרטון היומי (המשימות הקבועות של מנצ'סטר יונייטד ושל מכבי חיפה) – אוטומטי מקצה לקצה (המשתמש ביקש, 21.12.2026). גובר על "לעצור ולחכות לאישור" שבטקסט המשימה:**
  - לא לשאול ולא לחכות: לבחור לבד נושא, לכתוב 6–10 הוקים, **לבחור בעצמך** את הטוב (ציון + צ'קליסט), לכתוב תסריט, להקליט קריינות ומוזיקה ב-Creative Claw (כ-30 קרדיטים לסרטון – מאושר מראש), לרנדר, לבדוק פריימים, לשמור בספרייה, לשלוח כרטיס ל"צוות", לשים בלוח. מועדים – לבד, לפי הכללים במשימה. **בלי טיוטות לטיק-טוק** (המשתמש, 31.12.2026: "אני מעלה ידנית"): לא להריץ `library.py draft`, גם אם משימה קבועה כותבת כך; הוא מוריד ומעלה מהמסך "היום".
  - **תמונות – רק אמיתיות, בלי AI** (המשתמש: "זה לא נראה טוב"). **קודם לקחת מ"בנק התמונות"** (`library.py photos <page>` / `photo <שם> <תיקייה>`), ולבקש מהמשתמש רק מה שחסר (בדרך כלל רגעים מהמשחק האחרון). זו העצירה היחידה: מכינים הכול מראש (מחקר, הוק, תסריט, קריינות, מוזיקה, `--silent` לבדיקה), ושולחים הודעה אחת עם הנושא, ההוק שנבחר, התסריט ורשימה ממוספרת של התמונות (ההוק ראשון – פנים / רגע). ברגע שהתמונות מגיעות – לרנדר ולסיים הכול בלי לשאול שוב. תמונה שלא הגיעה – סצנה בלי תמונה (רקע המגרש), לא AI.
  - **לא לחזור על תמונות (המשתמש ביקש, 28.12.2026: "אתה משתמש באותן תמונות"):** תמונת ההוק (= התמונה בפרופיל) לא מופיעה בשום מקום ב-14 הימים האחרונים של העמוד, ולא אותו אדם בשני הוקים ברצף. שאר התמונות – לא מ-7 הימים האחרונים, ולא פעמיים באותו סרטון.
    `library.py photos <page>` מציג `used` (מתי הופיעה לאחרונה), הפנויות קודם. אחרי `add` – **חובה** `library.py photo-used <id הסרטון> <ids>`. לפני רינדור להסתכל על תמונות השער של הסרטונים האחרונים (`thumb`) ולוודא ששלנו נראית אחרת.
    אין מספיק פנויות – לחפש חדשות ברישיון פתוח (ויקימדיה) ולהוסיף לבנק (`photo-add`), או לבקש מהמשתמש; לא לחזור על ישנה בשתיקה. ההוק בהיר (`dim` עד 0.2) והטקסט מתחת לפנים.
  - **קרדיט לתמונות מהבנק:** שם תמונה עם `| צילום: <שם>, <רישיון>` = תמונה מוויקימדיה. בכל שימוש: שורה קטנה על המסך בסצנה, ושורה בכל טקסט לפוסט (`צילום: <שם>, <רישיון>, Wikimedia Commons`; גם ל-CC0).
    השנה בשם היא שנת הצילום: תמונה ישנה או במדי קבוצה / נבחרת אחרת – לא להציג כאילו היא מהעונה. תמונות חדשות מהרשת – רק עם רישיון שנבדק בדף הקובץ (CC0 / CC BY / CC BY-SA); לא מאתרי חדשות, לא מגוגל, גם לא עם קרדיט.
  - בסוף – **הודעה שנייה** (PushNotification + SendUserFile): הסרטון, מתי כל רשת מתוכננת, ומה נשאר למשתמש: להעלות ליוטיוב (כותרת ותיאור בבלוקים נפרדים להעתקה, **בלי המילה "Title:" בכותרת**, ולסמן "לא נוצר במיוחד לילדים"), להעלות לטיק-טוק, ללחוץ "לאשר" בכרטיס ב"צוות" (אישור הבעלים בצוות הוא כלל קבוע – לא לעקוף).
  - בלי שינוי: כל עובדה משני מקורות, בדיקת מספרים (פחות מ-20 צפיות אחרי יום – לדווח), לא לחזור על נושא מהשבוע האחרון, שום דבר מהסרטון לא נכנס למאגר.

### סרטון ביקורת – לקוח סמוי (`.claude/skills/mystery-video`)
- `/mystery-video` + קישור דרייב + דוח ביקורת → סרטון 7–8 דק׳: כניסה ויציאה, רגעים לפי הדוח, מעברי דעיכה, כתוביות לבנות **רק לנציג/ה**,
  שתי קבוצות של 3–4 כרטיסי שימור/שיפור קטנים (לפני הישיבה בעמדה ולקראת סופה), שקופית פתיחה (סאני + ZoomAct, המלל בדיוק כמו בשקופית) וסיכום.
- הכול חינמי וכאן (Whisper של OpenAI, ffmpeg, Pillow). פלט yuv420p (אחרת לא מתנגן בטלפון).
- **הסרטונים והדוחות לא נכנסים למאגר** (ציבורי, פנים ושמות של עובדים) – רק ב-scratchpad ונשלחים ב-`SendUserFile`.
