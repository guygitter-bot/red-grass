---
name: fable-advisor
description: The "executor + advisor" method. Sonnet 5.5 (or the session's model) does the actual work; Opus 5.6 (since 1.1.2027, before that Fable 5.2) is consulted as an advisor at the decisive moments (before committing to an approach, when stuck, before declaring done). Use when setting up any Claude-powered bot, workflow or session in this repo, when the user says /fable-advisor, "יועץ", "advisor", "פייבל", "Fable", "שהמודלים ידברו ביניהם", "לחסוך בטוקנים", or when choosing which model runs a task.
---

# יועץ למודל המבצע – שיטת העבודה שלנו

**מ-1.1.2027 היועץ הוא Opus 5.6** (במקום Fable 5.2, המשתמש אישר): חצי מהמחיר ($4 / $20 למיליון טוקנים). שם הסקיל נשאר `fable-advisor` כדי לא לשבור הפניות.

המקור: סרטון הדרכה (Automator-il) על פקודת `/advisor` של Claude Code. הרעיון:
מודל חזק עולה יותר (Opus 5.6 פי 2 מ-Sonnet 5.5, Fable 5.2 פי 4).
להריץ איתו כל משימה זה "כמו לקנות פרארי ולנסוע איתה למכולת". במקום זה:

- **Sonnet 5.5 הוא המבצע** (executor) – קורא קבצים, כותב, מריץ בדיקות, עונה. רוב הטוקנים עוברים דרכו.
- **Opus 5.6 הוא היועץ** (advisor) – רואה את כל השיחה, ונותן תוכנית / תיקון כיוון ברגעים החשובים בלבד.

## מתי המבצע פונה ליועץ (הכלל לכל בוט ולכל שיחה)
1. **לפני עבודה של ממש** – אחרי התמצאות (לקרוא קבצים, להבין מה יש), ולפני שכותבים / משנים / מתחייבים לפרשנות.
2. **כשנתקעים** – שגיאה שחוזרת, גישה שלא מתכנסת, תוצאה שלא מסתדרת.
3. **לפני שמשנים כיוון**.
4. **לפני שמכריזים "סיימתי"** – קודם לשמור את התוצאה (קובץ, שמירה), ואז לבקש ביקורת.
- במשימה קצרה ופשוטה (תשובה, שינוי טקסט) – לא צריך יועץ. הערך העיקרי הוא בפנייה הראשונה, לפני שהגישה מתקבעת.
- ליחס לעצה משקל רציני. אם יש ראיה ישירה שסותרת (הקובץ אומר X) – לא להחליף כיוון בשקט, אלא לשאול את היועץ שוב:
  "מצאתי X, הצעת Y – מה מכריע?".

## איך זה מחובר אצלנו

### 1. שיחות Claude Code (כאן, בצ'אט)
- `.claude/settings.json`: `"advisorModel": "claude-opus-5-6"` – בכל שיחה במאגר Opus 5.6 הוא היועץ.
- המודל הראשי: מומלץ **Sonnet** (`/model sonnet`); לשינוי היועץ / כיבוי: `/advisor`.
- עבודה שמועברת ל-subagent – לפי "חיסכון במכסה" ב-CLAUDE.md (Haiku לשינוי קטן, Sonnet לבינוני).

### 2. בוטים שמריצים Claude Code ב-GitHub Actions
(`bis-fix`, `budget-fix`, `mat-kon-fix`, `tsevet-dev`, `tsevet-smartedit`, `seder-requests`)
- מבצע: `--model claude-sonnet-5-5`, יועץ: `--advisor claude-opus-5-6`.
- אפשר לשנות בלי קוד, במשתני GitHub (`vars`): `<APP>_MODEL` למבצע ו-`<APP>_ADVISOR` ליועץ
  (`off` = בלי יועץ; נשלח כ-`--settings {"advisorModel":""}` כי אחרת ההגדרה של המאגר מחזירה אותו).
- `seder-requests` (claude-code-action): היועץ מגיע מ-`.claude/settings.json`; `SEDER_MODEL` / `SEDER_ADVISOR=off` כמו בשאר.

### 3. בוטים שקוראים ל-API ישירות ("צוות" – `tsevet/api/agents.js`)
כלי בצד השרת של Anthropic (beta):
```js
await client.beta.messages.create({
  model: 'claude-sonnet-5-5',                       // המבצע
  betas: ['advisor-tool-2026-03-01', /* ... */],
  tools: [{ type: 'advisor_20260301', name: 'advisor', model: 'claude-opus-5-6', max_uses: 2,
            caching: { type: 'ephemeral', ttl: '5m' } }, /* ... */],
  ...
});
```
חשוב:
- **התאמת זוגות:** היועץ חייב להיות חזק לפחות כמו המבצע. Opus 5.6 מתאים למבצעים Haiku 5.5, Sonnet 5.5 / 5.6, Opus 5.5 / 5.6.
  מבצע Fable 5.2 מקבל רק יועץ Fable 5.2 / Mythos 5.2 – אז אין טעם ביועץ.
- **אי אפשר לכפות** את הקריאה ליועץ (`tool_choice` כפוי מחזיר 400) – מכוונים מהנחיות המערכת (הכלל למעלה).
- **העצה מוצפנת** (`advisor_redacted_result`) – לא קוראים אותה, רק מחזירים את `response.content` כמו שהוא בתור הבא.
- לא לשנות / להסיר את כלי היועץ באמצע שיחה (זה שובר את ה-thinking השמור → 400). רק בשיחה חדשה.
- **עלות:** הטוקנים של היועץ מגיעים ב-`usage.iterations` (סוג `advisor_message`, עם `model`) – לתמחר לפי המחיר של היועץ.
- **עלות אמיתית:** היועץ חוסך רק לעומת עבודה עם המודל החזק כמודל הראשי. להוסיף יועץ לבוט שרץ על Sonnet – מוסיף עלות,
  ולכן אצלנו המבצע עבר ל-Sonnet, והיועץ מונחה לפנות רק במשימה של כמה צעדים.
- אם החשבון לא מאפשר את היועץ (שגיאה 400) – הבוט ממשיך בלי יועץ (`advisorOff` ב-`agents.js`).
- `max_uses` מגביל כמה פעמים בתור אחד (אצלנו 2). שגיאה (`max_uses_exceeded`, `overloaded`) לא מפילה את התור – המבצע ממשיך לבד.

### 4. Managed Agents (אם נשתמש)
יועץ מוגדר בסוכן עצמו: `multiagent.advisor = { type: 'enabled', model: 'claude-opus-5-6' }`.

## כשמוסיפים בוט / workflow / אפליקציה חדשה עם Claude
- בוט שעובד בכמה צעדים (כלים, קוד, תוכניות) – מבצע Sonnet 5.5 + יועץ Opus 5.6, עם הכלל "מתי פונים ליועץ".
- קריאה בודדת פשוטה (סיווג, תרגום, תיקון כתיב) – בלי יועץ, המודל הזול שמספיק.
- לרשום את העלות של היועץ במסך העלויות של האפליקציה.
