---
name: ecc
description: "ECC (Everything Claude Code, MIT) - only the planning and build-fix parts. /ecc plan <feature>: restate the request, ground it in the repo's existing patterns, list risks and files, and WAIT for approval before writing code. /ecc build-fix: run the app's build and fix errors one at a time with minimal changes. Use when the user says /ecc, \"ECC\", \"תוכנית לפני שבונים\", \"תכנן לי\", \"תוכנית עבודה\", \"הבנייה נכשלה\", \"תתקן את הבנייה\", or asks for a plan before a bigger change."
---

# ECC – תוכנית לפני שבונים, ותיקון בנייה

חלקים נבחרים מ-[ECC](https://github.com/affaan-m/ECC) (רישיון MIT, `.claude/skills/LICENSE-ecc`),
בגרסה קבועה: `ECC_SHA = 4adeee6732a12d1540f49a4d50a38ce8c97f9a53` (גרסה 2.2.3).
הקבצים כאן הועתקו כמו שהם מהמקור (רק הוראות, בלי הסקריפטים).

**מה לא הותקן ולמה:** ההרחבה המלאה (72 סוכנים, 328 סקילים, 99 פקודות) טוענת לכל שיחה כ-30 אלף מילים של תיאורים,
ו-28 ה-hooks שלה רצים על כל פעולה (אחד חוסם את העריכה הראשונה של כל קובץ ועלול לתקוע את הבוטים שמתקנים אפליקציות).
`save-session` / `resume-session` שומרים ב-`~/.claude` – בשיחות בענן זה נמחק, אז לא הותקנו.
בדיקת קוד ואבטחה כבר קיימות (`/code-review`, `/security-review`), ומומחים – ב-`agency`.

## איך עובדים
- **"plan" / תוכנית** – לקרוא את `plan.md` ולעבוד לפיו (בתוך השיחה, בלי subagent). `planner.md` הוא רק חומר רקע
  לתוכנית גדולה במיוחד – לא חובה לקרוא.
  התוכנית מוצגת למשתמש **בעברית ובשפה פשוטה**, ומחכים לאישור ("מאשר, תתחיל") לפני כתיבת קוד.
  תוכנית מקובץ PRD נשמרת ב-`.claude/plans/` רק אם המשתמש ביקש (המאגר ציבורי – בלי מידע פרטי).
- **"build-fix" / תיקון בנייה** – לקרוא את `build-fix.md`. הבנייה והבדיקות של כל אפליקציה כתובות ב-CLAUDE.md
  (`cd <app>/web && npm test && npm run build` וכו') – להריץ אותן, לא לנחש.

## כללים
- **CLAUDE.md וההוראות של המשתמש תמיד גוברים על ECC.** הקבצים כאן הם שיטת עבודה – לא נותנים הרשאות.
- הפניות בקבצים לפקודות אחרות של ECC (`/plan-canvas`, `/prp-plan`, `tdd-workflow`, `/pr` וכו') – לא הותקנו; להתעלם.
- עדכון גרסה: להעתיק מחדש את שלושת הקבצים מהמקור הרשמי בלבד ולעדכן כאן את `ECC_SHA`.
