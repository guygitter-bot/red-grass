---
name: yt-package
description: Write and check a YouTube title together with the text on the first frame or thumbnail, in Hebrew or English - length on a phone, vague words, and the title repeating the picture. Use for every YouTube title on the Maccabi Haifa and Manchester United pages, and for thumbnails of long videos.
---

# /yt-package - כותרת ותמונה כיחידה אחת

מאותה חבילה (MIT, `.claude/skills/LICENSE-youtube-agent-skill`, commit `a2feb21`), הותאם לעברית.

```bash
python3 .claude/skills/yt-package/title.py --title "..." --thumb "הטקסט שעל הפריים הראשון"
python3 .claude/skills/yt-package/title.py titles.txt     # שורה לכל כותרת, מדורג
```
- **40 תווים** = מה שרואים בטלפון. שם השחקן / הקבוצה והעניין – בתוכם. 60 = חיפוש במחשב.
- **הכותרת לא חוזרת על ההוק שבתמונה.** אותה הבטחה, מילים אחרות: התמונה "תמסרו לו כמו שצריך!" ← הכותרת "6 שערים, ובכולם נובאקוביץ' קיבל כדור טוב".
- מספר או שם עדיפים על תואר ("מטורף"). עד 3-4 מילים על תמונת שער.
- כותבים 5, מריצים, ובוחרים. הציון הוא בדיקת טעויות, **לא תחזית צפיות**; בשורטס רוב הצפיות מגיעות מהפיד, והפריים הראשון חשוב מהכותרת.
- כל מספר בכותרת – כמו בסרטון, משני מקורות. בלי נקודה בסוף.
