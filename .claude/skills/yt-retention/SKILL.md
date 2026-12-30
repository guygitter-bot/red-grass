---
name: yt-retention
description: Find the second where viewers leave our YouTube videos and Shorts, from a YouTube Studio audience-retention export (CSV) or a screenshot of the graph, with the line that was being said there. Use when the user sends a retention graph or asks why a video got few views or why people stop watching.
---

# /yt-retention - איפה הצופים עוזבים

מהחבילה `Jakeschincariol/youtube-agent-skill` (MIT, `.claude/skills/LICENSE-youtube-agent-skill`, commit `a2feb21`), מותאם לשורטס ולעברית. מקומי, בלי רשת.

```bash
python3 .claude/skills/yt-retention/retention.py retention.csv --duration 60 --transcript t.json   # הציר באחוזים (קובץ מ-YouTube)
python3 .claude/skills/yt-retention/retention.py retention.csv --seconds --transcript t.json        # הציר בשניות (רשמנו מצילום מסך)
```
- **CSV:** במחשב, YouTube Studio ← הסרטון ← Analytics ← Engagement ← הורדה. **צילום מסך מהטלפון מספיק:** קוראים ממנו את הנקודות, רושמים CSV (`שנייה,אחוז`, לפחות 8) ומסמנים שזו קריאה בקירוב.
- `--transcript`: תמלול עם זמנים (`video-tools/transcribe_he.py`), כדי לראות מה נאמר ברגע הנטישה. ציר באחוזים – חייבים `--duration`; ציר בשניות – חייבים `--seconds`, אחרת סרטון קצר נקרא לא נכון.
- עד 3 דקות = שורטס: "הפתיחה" היא 3 השניות הראשונות (`--hook` לשינוי). הגרף יכול להתחיל מעל 100% (צפייה חוזרת). משווים סרטון שלנו לסרטון שלנו, לא למספר קבוע.
- בשורטס חשוב לא פחות: **"צפו" מול "החליקו הלאה"** באותו מסך. הרבה החליקו = הבעיה בפריים הראשון ובהוק, לא באמצע.

מחזירים **דבר אחד** לתקן: הנטישה הגדולה, מה נאמר / נראה שם, ומה עושים אחרת בסרטון הבא. ירידה אחת בסרטון אחד = רמז; אותה ירידה בשלושה סרטונים = כלל.
