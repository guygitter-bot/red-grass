# עברית בסקיל anything2explainer

נוסף אצלנו (לא במקור). הסקיל המקורי תומך רק בסינית ובאנגלית.

## מה שונה בתבנית
- `src/config.ts`: `lang: 'he'`. בעברית: גופן Rubik (`public/fonts/Rubik.ttf`, OFL), כיוון מימין לשמאל, בלי כיווץ אותיות.
- `bidi()` ב-`src/common/lib.tsx`: מספרים כמו `1992–93`, `2–1`, `90+3` לא מתהפכים בתוך שורה בעברית
  (כתוביות, `CText`, `Pill`, פס ההתקדמות, משפט הפתיחה).
- רוחב אותיות עבריות בהערכת אורך הטקסט (`textfit.ts` ו-`tts_build.py`).

## קריינות
- edge-tts חסום ברשת כאן, ו-kokoro לא מדבר עברית. לכן קריינות מוכנה ("BYO"):
  קובץ wav לכל פסקה ב-`audio/paras/p1.wav…`, ואז `python3 scripts/byo_timeline.py`
  (במקום `tts_build.py`) – בונה `audio.wav`, `timeline.ts`, `subs.ts`.
- `audio/paras/spoken.txt` (רשות): הטקסט כפי שהוקרא (מספרים במילים), באותם חיתוכי `|` – לתזמון מדויק יותר של הכתוביות.
- בדוגמה: Creative Claw, `speech/gemini-3.8-flash-tts`, הקול "Eitan the Narrator" (`voice_hkpuo7p70xmj`), ~17 קרדיטים לדקה וחצי.

## רינדור כאן
- `export REMOTION_BROWSER_EXECUTABLE=/opt/pw-browsers/chromium-1243/chrome-linux64/chrome`
- `npx remotion render … --pixel-format=yuv420p` (אחרת לא מתנגן בטלפון).
- לבנות פרויקט מחוץ למאגר (scratchpad) – `new_project.sh` עושה `npm install`.

## דוגמה
`examples/mufc_he/` – "מנצ'סטר יונייטד 1992–2026" (דקה וארבעים, 9 שוטים בקבוצה אחת):
טקסט הקריינות, הטקסט שהוקרא, `config.ts` ו-`shots.tsx`. צבע ההדגשה הוחלף לאדום (החלפת ערכי הסגול ב-`src/`).
גרסה מקוצרת של התהליך: בלי סוכני משנה ובלי סבבי QC – הכול בשיחה אחת.
