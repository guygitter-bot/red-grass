"""אופה את הקולות של המכונה מהקלטות אמיתיות.
המקור: FSD50K (הקלטות מ-Freesound), רק קבצים ברישיון CC0. נבדק ב-metadata/*_clips_info_FSD50K.json.
https://huggingface.co/datasets/Fhrozen/FSD50k  ->  clips/dev/<מספר>.wav או clips/eval/<מספר>.wav

python3 casino/tools/bake_sounds.py <תיקיית ההקלטות> casino/web/public/snd      (צריך ffmpeg)
"""
import subprocess
import sys
from pathlib import Path

# שם: (הקלטה, מ-, עד, עוצמת שיא ב-dB)
CLIPS = {
    'pull': (94131, 0.0, 0.42, -4),       # ידית מכנית עם קפיץ
    'reel': (156996, 1.0, 6.0, -9),       # נקישות של גלגל מסתובב (בלופ)
    'stop': (171072, 0.07, 0.215, -2),    # נקישה אלקטרו־מכנית, מכונת ESCO Morocco, ‏1948
    'ding': (171072, 0.205, 1.6, -4),     # הפעמון של אותה מכונה
    'bell': (171067, 0.12, 3.8, -4),      # פעמון ארוך, מכונת Gottlieb, ‏1950
    'score': (72571, 0.1, 1.95, -3),      # פעמוני ניקוד וגלגלים, Williams Aztec, ‏1976
    'bonus': (72571, 0.1, 5.2, -3),       # אותה הקלטה, במלואה
    'coin': (369702, 0.0, 0.8, -5),       # מטבע נופל לכלי מתכת
    'coins': (363089, 1.5, 5.7, -3),      # הרבה מטבעות נשפכים מצנצנת
    'cash': (209578, 0.1, 2.4, -4),       # קופה רושמת
    'fanfare': (397353, 0.0, 1.69, -5),   # כלי נשיפה
    'chimes': (375626, 0.2, 6.0, -5),     # פעמוני רוח (VSCO 2)
    'chime': (373364, 0.0, 2.2, -4),      # פעמונית (גלוקנשפיל, VSCO 2), ‏1053.6 הרץ – הרצף והספירה מנוגנים ממנה
    'payout': (367462, 0.0, 6.0, -3),     # מכונה שמשלמת: צלצול ומטבעות נופלים
    'roll': (375548, 0.0, 6.0, -5),       # גונג מתגלגל, למתח לפני הבונוס
    'click': (94133, 0.18, 0.27, -8),     # נקישה מכנית קצרה
}
src, out = Path(sys.argv[1]), Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)
for name, (clip, a, b, peak) in CLIPS.items():
    cut = f'atrim={a}:{b},asetpts=PTS-STARTPTS,aformat=channel_layouts=mono:sample_rates=44100,afade=t=in:d=0.004,afade=t=out:st={b - a - min(.12, (b - a) / 3)}:d={min(.12, (b - a) / 3)}'
    log = subprocess.run(['ffmpeg', '-hide_banner', '-i', src / f'{clip}.wav', '-af', cut + ',volumedetect', '-f', 'null', '-'], capture_output=True, text=True).stderr
    top = float(log.split('max_volume:')[1].split('dB')[0])
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', src / f'{clip}.wav', '-af', f'{cut},volume={peak - top}dB', '-b:a', '96k', out / f'{name}.mp3'], check=True)
    print(name, round(b - a, 2), 's', 'gain', round(peak - top, 1))
