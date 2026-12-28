"""אופה את קולות הים של היאכטה מהקלטות אמיתיות.
המקור: FSD50K (הקלטות מ-Freesound), רק קבצים ברישיון CC0 (נחלת הכלל).
https://huggingface.co/datasets/Fhrozen/FSD50k  ->  clips/dev/<מספר>.wav

python3 flight_sim/tools/bake_sounds.py <תיקיית ההקלטות> flight_sim/web/public/snd   (צריך numpy ו-ffmpeg)
"""
import subprocess
import sys
from pathlib import Path

import numpy as np

SR = 32000
PAD = 0.2  # ל-mp3 נוסף שקט בהתחלה; הלופ מתנגן מ-PAD עד PAD + האורך (LOOPS ב-sea/samples.js)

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
}


def read(src, n, a, b, flt):
    r = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(src / f'{n}.wav'), '-af', flt, '-f', 'f32le', '-ac', '1', '-ar', str(SR), '-'], capture_output=True, check=True).stdout
    x = np.frombuffer(r, np.float32).astype(np.float64)
    assert len(x) > SR * 0.5, n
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
    for name, (n, a, b, flt, db, fade) in LOOPS.items():
        x = read(src, n, a, b, flt)
        k = int(fade * SR)
        t = np.linspace(0, np.pi / 2, k)
        # הזנב מתערבב לתוך ההתחלה, כך שהסוף ממשיך ישר אליה
        head = x[:k] * np.sin(t) + x[-k:] * np.cos(t)
        x = np.concatenate([head, x[k:-k]])
        x = limit(x * 10 ** (db / 20) / np.sqrt((x ** 2).mean()))
        p = int(PAD * SR)
        write(np.concatenate([x[-p:], x, x[:p * 2]]), out / f'{name}.mp3', '64k')
        print(f"  {name}: {len(x) / SR:.4f},")
    for name, (n, a, b, flt) in SHOTS.items():
        x = read(src, n, a, b, flt)
        i = int(0.012 * SR)
        o = int(min(0.4, len(x) / SR * 0.25) * SR)
        x[:i] *= np.linspace(0, 1, i)
        x[-o:] *= np.linspace(1, 0, o) ** 2
        write(x * 0.85 / np.abs(x).max(), out / f'{name}.mp3', '64k')


main(Path(sys.argv[1]), Path(sys.argv[2]))
