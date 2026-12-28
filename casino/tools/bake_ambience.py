"""אופה את הרקע: רעש של אולם קזינו (floor), והמוזיקה (music). שניהם נתפרים כך שהלופ לא נשמע.

python3 casino/tools/bake_ambience.py <תיקיית ההקלטות> casino/web/public/snd [קובץ מוזיקה]      (צריך ffmpeg, numpy, scipy)

floor – הקלטות CC0 מ-FSD50K (כמו ב-bake_sounds.py): אלף איש מדברים באולם, ומכונות רחוקות שמשלמות.
music – קטע מקורי שהופק עבורנו (Lyria 4 דרך Creative Claw, באישור המשתמש): עוד, ניי ודרבוקה, רה חיג'אז, 90 BPM.
"""
import subprocess
import sys
from pathlib import Path

import numpy as np
from scipy.signal import butter, correlate, fftconvolve, sosfilt

SR = 44100
PAD = SR // 2  # חצי שנייה חוזרת בכל צד, כדי שהריווח ש-MP3 מוסיף לא יישמע בתפר
src, out = Path(sys.argv[1]), Path(sys.argv[2])


def read(path, channels=1):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', str(channels), '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, 'f4').reshape(-1, channels).astype(float)


def low(x, hz):
    return sosfilt(butter(2, hz, 'low', fs=SR, output='sos'), x, axis=0)


def save(name, loop, lufs, rate):
    """שומר את הלופ עם חצי שנייה מהסוף לפניו וחצי שנייה מההתחלה אחריו"""
    x = np.concatenate([loop[-PAD:], loop, loop[:PAD]])
    log = subprocess.run(['ffmpeg', '-hide_banner', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-af', 'ebur128', '-f', 'null', '-'], input=x.astype('f4').tobytes(), capture_output=True).stderr.decode()
    now = float(log.split('I:')[-1].split('LUFS')[0])
    x = x * 10 ** ((lufs - now) / 20)
    x = np.tanh(x) if abs(x).max() > .95 else x
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-b:a', rate, out / f'{name}.mp3'], input=x.astype('f4').tobytes(), check=True)
    print(name, 'loop', round(len(loop) / SR, 3), 's, was', now, 'LUFS')


def floor():
    rng = np.random.default_rng(7)
    size = 26 * SR
    mix = np.zeros((size, 2))

    def put(x, at, gain, pan):
        """מניח צליל, ומה שגולש מעבר לסוף חוזר להתחלה"""
        where = (int(at * SR) + np.arange(len(x))) % size
        for side, g in enumerate((np.cos(pan * np.pi / 2), np.sin(pan * np.pi / 2))):
            np.add.at(mix[:, side], where, x * gain * g)

    crowd = low(read(src / '360702.wav')[:, 0], 2600)
    crowd /= np.sqrt(np.mean(crowd ** 2))
    fade = SR
    crowd[:fade] *= np.sin(np.linspace(0, np.pi / 2, fade))
    crowd[-fade:] *= np.cos(np.linspace(0, np.pi / 2, fade))
    step = len(crowd) / SR - 1
    copies = round(26 / step)
    for i in range(copies):
        put(crowd, i * 26 / copies, .028, .3)
        put(crowd, i * 26 / copies + 5, .028, .7)

    # מכונות רחוקות: אשכולות פעמונים באותו סולם של המוזיקה, פעמון ומטבעות
    note = read(src / '373364.wav')[:int(1.6 * SR), 0]
    note /= abs(note).max()
    tones = [0, 5, 7, 12, 17]
    dry = np.zeros((size, 2))
    for k, start in enumerate([.8, 4.1, 6.9, 10.4, 13.2, 17.5, 20.3, 23.6]):
        order = tones if k % 2 else [tones[j] for j in rng.permutation(5)]
        pan = rng.uniform(.05, .95)
        for j in range(int(rng.integers(5, 12))):
            rate = (1174.66 / 1053.6) * 2 ** ((order[j % 5] - 12 * (k % 3 == 0)) / 12)
            x = np.interp(np.arange(0, len(note) - 1, rate), np.arange(len(note)), note)
            put(x, start + j * (.11 + .02 * (k % 3)), .035, pan)
    for clip, a, b, at, gain, pan in [(367462, 0, 6, 1.5, .11, .9), (363089, 1.5, 5.5, 9, .1, .1), (72571, .1, 5, 15, .1, .75), (171067, .1, 3.6, 21.5, .06, .2)]:
        x = read(src / f'{clip}.wav')[int(a * SR):int(b * SR), 0].copy()
        x /= abs(x).max()
        n = SR // 5
        x[:n] *= np.linspace(0, 1, n)
        x[-n:] *= np.linspace(1, 0, n)
        put(x, at, gain, pan)
    # הד של אולם גדול, מעגלי
    t = np.arange(int(1.4 * SR)) / SR
    wet = np.zeros_like(mix)
    for side in (0, 1):
        ir = rng.normal(size=len(t)) * np.exp(-t * 4.2)
        ir = low(ir, 3500) / np.sqrt(np.sum(ir ** 2))
        y = fftconvolve(mix[:, side], ir)
        wet[:, side] = y[:size]
        wet[:len(y) - size, side] += y[size:]
    three = np.tile(mix * .5 + wet * .6, (3, 1))
    save('floor', low(three, 4200)[size:2 * size], -24, '80k')


def music(path):
    """מוצא שני מקומות שנשמעים אותו דבר, במרחק של תיבות שלמות, ותופר ביניהם"""
    x = read(path, 2)
    mono = low(x.mean(1), 4000)
    hop = 441
    env = np.abs(np.diff(np.log(np.convolve(mono ** 2, np.ones(1024) / 1024, 'same')[::hop] + 1e-6)))
    spec = np.abs(np.lib.stride_tricks.sliding_window_view(mono, 4096)[::hop] @ np.exp(-2j * np.pi * np.outer(np.arange(4096), 440 * 2 ** (np.arange(-24, 24) / 12)) / SR))
    feat = np.log(spec + 1e-3)
    feat = (feat - feat.mean(0)) / feat.std(0)
    feat = np.hstack([feat, 4 * ((env - env.mean()) / env.std())[:len(feat), None]])
    span = 400  # ארבע שניות להשוואה
    best = None
    for a in range(200, 2400, 5):
        A = feat[a:a + span]
        lo = a + 6000
        for b in range(lo, len(feat) - span - 300, 5):
            score = (A[::8] * feat[b:b + span][::8]).mean()
            if best is None or score > best[0]:
                best = (score, a, b)
    score, a, b = best
    # דיוק לפי הגל עצמו
    A = mono[a * hop:a * hop + 2 * SR]
    B = mono[b * hop - 2000:b * hop + 2 * SR + 2000]
    b = b * hop - 2000 + int(np.argmax(correlate(B, A, 'valid')))
    a *= hop
    print('music', len(x) / SR, 's; loop', a / SR, '->', b / SR, 'score', round(score, 3))
    n = int(.35 * SR)
    loop = x[a:b].copy()
    f = np.linspace(0, np.pi / 2, n)[:, None]
    loop[:n] = loop[:n] * np.sin(f) + x[b:b + n] * np.cos(f)
    save('music', loop, -20, '112k')


floor()
if len(sys.argv) > 3:
    music(Path(sys.argv[3]))
