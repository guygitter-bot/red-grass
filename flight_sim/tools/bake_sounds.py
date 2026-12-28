"""אופה את הקולות של הסימולטורים (ים, מטוסים, מסוקים, קרב) מהקלטות אמיתיות.
המקור: FSD50K (הקלטות מ-Freesound), רק קבצים ברישיון CC0 (נחלת הכלל).
https://huggingface.co/datasets/Fhrozen/FSD50k  ->  clips/dev/<מספר>.wav או clips/eval/<מספר>.wav

python3 flight_sim/tools/bake_sounds.py <תיקיית ההקלטות> flight_sim/web/public/snd   (צריך numpy ו-ffmpeg)
"""
import subprocess
import sys
from pathlib import Path

import numpy as np

SR = 32000
PAD = 0.2  # ל-mp3 נוסף שקט בהתחלה; הלופ מתנגן מ-PAD עד PAD + האורך (LOOPS ב-sea/samples.js וב-lib/airsamples.js)

# שם: (הקלטה, מ-, עד, סינון, עוצמה ממוצעת ב-dB, חיבור הסוף להתחלה)
LOOPS = {
    'sea': (372020, 1.6, 26.0, 'highpass=f=70', -23, 2.5),        # גלים, חוף פטאייה
    'surf': (392647, 7.5, 27.8, 'highpass=f=45', -21, 2.5),       # גלים נשברים וניתזים
    'wash': (164911, 2.3, 9.6, 'highpass=f=250', -23, 1.0),       # מים שזורמים לאורך הגוף
    'dock': (55041, 0.2, 19.7, 'highpass=f=130', -25, 1.5),       # סירות על מים שקטים, נמל גנואה
    'rig': (179906, 0.1, 9.7, 'highpass=f=420,afftdn=nr=10', -29, 0.8),  # חבלים מכים בתרנים, מעגן באנגליה
    'wind': (392663, 0.5, 19.0, 'highpass=f=60', -23, 2.0),       # רוח חזקה בלילה
    'howl': (45642, 0.3, 11.0, 'highpass=f=120', -23, 1.5),       # רוח ששורקת
    'flap': (371717, 1.0, 12.8, 'highpass=f=180', -21, 0.8),      # בד ברוח
    'rain': (244028, 0.5, 15.0, 'highpass=f=150', -24, 1.5),      # גשם
    'engine': (55055, 0.1, 3.5, 'highpass=f=30', -18, 0.5),       # מנוע של יאכטה, נמל גנואה
    # תיקיית air: הטיסה
    'air/jet': (420560, 14.5, 29.4, 'highpass=f=55', -19, 2.0),        # זוג מטוסי קרב, קמבריה
    'air/burner': (276291, 6.6, 12.0, 'highpass=f=45', -17, 1.0),      # F-16 ממריא, בסיס בהולנד
    'air/cabin': (418385, 0.3, 12.5, 'highpass=f=50', -21, 1.5),       # בתוך מטוס נוסעים
    'air/piston': (325845, 0.3, 20.3, 'highpass=f=60,equalizer=f=1200:t=o:w=3:g=16,volume=8dB,asoftclip=type=tanh:oversample=4', -17, 1.0),  # מנועי בוכנה, ססנה 414 בטיסה
    'air/turboprop': (330816, 6.6, 12.4, 'highpass=f=50', -19, 1.4),   # הרקולס C-130
    'air/rotor': (181071, 0.8, 20.5, 'highpass=f=45', -19, 1.5),       # מסוק משטרה מרחף מלמעלה, בריטניה
    'air/blades': (172667, 0, 9, 'highpass=f=45', -19, 0),             # להבים של מסוק צבאי, מוקלט כלופ
}
SHOTS = {
    'gull1': (166703, 1.15, 6.9, 'highpass=f=500'),
    'gull2': (331685, 4.85, 10.3, 'highpass=f=500'),
    'gull3': (174902, 3.05, 4.1, 'highpass=f=600,highpass=f=600,afftdn=nr=14'),
    'gull4': (174895, 6.15, 7.3, 'highpass=f=600,highpass=f=600,afftdn=nr=14'),
    'gull5': (174899, 4.2, 6.75, 'highpass=f=600,highpass=f=600,afftdn=nr=14'),
    'gull6': (174905, 2.05, 7.3, 'highpass=f=600,highpass=f=600,afftdn=nr=12'),
    'thunder1': (424136, 0.0, 9.5, 'highpass=f=25'),
    'thunder2': (194849, 2.1, 14.5, 'highpass=f=25'),
    'horn': (420716, 0.1, 5.9, 'highpass=f=60'),
    'splash': (212143, 0.0, 2.0, 'highpass=f=60'),
    'air/gun': (67585, 0.0, 0.36, 'highpass=f=70'),             # מקלע, חומר של צבא ארה"ב בנחלת הכלל
    'air/launch': (33943, 2.95, 6.9, 'highpass=f=60'),          # להבה שניצתת בבת אחת
    'air/flare': (348767, 0.0, 2.2, 'highpass=f=400'),          # אבוקה ניצתת
    'air/boom1': (14742, 4.85, 6.55, 'highpass=f=35'),          # פגזי זיקוקים גדולים מקרוב
    'air/boom2': (14742, 6.6, 8.85, 'highpass=f=35'),
    'air/boom3': (14742, 9.25, 10.6, 'highpass=f=35'),
    'air/far': (383220, 4.15, 6.7, 'highpass=f=30'),            # פיצוץ רחוק
    'air/debris': (367622, 0.0, 5.1, 'highpass=f=40'),          # פיצוץ ושברים
    'air/tires': (104026, 0.05, 1.5, 'highpass=f=150'),         # צמיגים חורקים
}


def read(src, n, a, b, flt):
    r = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(src / f'{n}.wav'), '-af', flt, '-f', 'f32le', '-ac', '1', '-ar', str(SR), '-'], capture_output=True, check=True).stdout
    x = np.frombuffer(r, np.float32).astype(np.float64)
    assert len(x) > SR * 0.3, n
    return x[int(a * SR):int(b * SR)].copy()


def limit(x, top=0.89):
    """מנמיך קפיצות חדות בלי לעוות את השאר"""
    a = np.abs(x)
    over = a > top * 0.7
    x[over] = np.sign(x[over]) * (top * 0.7 + top * 0.3 * np.tanh((a[over] - top * 0.7) / (top * 0.3)))
    return x


def write(x, path, rate):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ac', '1', '-ar', str(SR), '-i', '-', '-map_metadata', '-1', '-c:a', 'libmp3lame', '-b:a', rate, str(path)], input=x.astype(np.float32).tobytes(), check=True)


def main(src, out):
    out.mkdir(parents=True, exist_ok=True)
    (out / 'air').mkdir(exist_ok=True)
    for name, (n, a, b, flt, db, fade) in LOOPS.items():
        x = read(src, n, a, b, flt)
        k = int(fade * SR)
        t = np.linspace(0, np.pi / 2, k)
        # הזנב מתערבב לתוך ההתחלה, כך שהסוף ממשיך ישר אליה
        if k:
            head = x[:k] * np.sin(t) + x[-k:] * np.cos(t)
            x = np.concatenate([head, x[k:-k]])
        x = limit(x * 10 ** (db / 20) / np.sqrt((x ** 2).mean()))
        p = int(PAD * SR)
        write(np.concatenate([x[-p:], x, np.resize(x, p * 2)]), out / f'{name}.mp3', '64k')
        print(f"  {name}: {len(x) / SR:.6f},")
    for name, (n, a, b, flt) in SHOTS.items():
        x = read(src, n, a, b, flt)
        i = int(0.012 * SR)
        o = int(min(0.4, len(x) / SR * 0.25) * SR)
        x[:i] *= np.linspace(0, 1, i)
        x[-o:] *= np.linspace(1, 0, o) ** 2
        write(x * 0.85 / np.abs(x).max(), out / f'{name}.mp3', '64k')


main(Path(sys.argv[1]), Path(sys.argv[2]))
