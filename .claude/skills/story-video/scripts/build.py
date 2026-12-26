#!/usr/bin/env python3
"""בונה את src/data/video.json לשפה אחת מתוך story.json + קובצי הקריינות (+ מוזיקה).

שימוש:
  python3 build.py story.json --lang en [--project DIR] [--silent] [--vertical]

- קריינות: DIR/audio/<lang>/01.wav, 02.wav ... (קובץ לכל סצנה, לפי הסדר). סצנה בלי `say` – בלי קובץ.
- --silent: בלי קריינות; משך כל סצנה מוערך לפי אורך הטקסט (לבדיקה בחינם).
- מוזיקה: DIR/audio/music.mp3 (או .wav) אם קיים – מתחת לקריינות לאורך כל הסרטון, בעוצמה קבועה.
  אם המוזיקה קצרה מהסרטון – נמתחת (atempo, עד 0.85) ואז חוזרת בלופ.
- תמונות: "img:<שם>" בנתונים → DIR/public/img/<שם>.jpg|png|webp אם קיים, אחרת null (הסצנה מסתדרת בלעדיה).
"""
import argparse
import json
import os
import re
import subprocess
import sys

FPS = 30
W, H = 1920, 1080
VW, VH = 1080, 1920  # --vertical: סרטון קצר לאורך (טיק-טוק / רילס)
LEAD = 0.45  # שקט בתחילת כל סצנה לפני הקריינות (שניות)
TAIL = 0.55  # שקט בסוף כל סצנה
END_HOLD = 1.6  # תוספת בסוף הסרטון
CHARS_PER_SEC = {'he': 13.0, 'en': 15.0}
IMG_EXT = ('.jpg', '.jpeg', '.png', '.webp')


def pick(v, lang):
    """מחזיר את הגרסה בשפה המבוקשת מכל מבנה: {"he":..,"en":..} → מחרוזת."""
    if isinstance(v, dict):
        if v and set(v.keys()) <= {'he', 'en'}:
            return v.get(lang) if v.get(lang) is not None else next(iter(v.values()))
        return {k: pick(x, lang) for k, x in v.items()}
    if isinstance(v, list):
        return [pick(x, lang) for x in v]
    return v


def image(v, project):
    """"img:name" → "img/name.ext" אם הקובץ קיים, אחרת None."""
    if not (isinstance(v, str) and v.startswith('img:')):
        return v
    name = v[4:]
    for ext in IMG_EXT:
        if os.path.exists(os.path.join(project, 'public', 'img', name + ext)):
            return f'img/{name}{ext}'
    return None


def images_deep(v, project):
    if isinstance(v, dict):
        return {k: images_deep(x, project) for k, x in v.items()}
    if isinstance(v, list):
        return [images_deep(x, project) for x in v]
    return image(v, project)


def duration(path):
    out = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path], capture_output=True, text=True)
    return float(out.stdout.strip())


def silences(path):
    """אמצעי השתיקות בקובץ (שניות) – כדי לחתוך כתוביות בהפסקות אמיתיות."""
    out = subprocess.run(['ffmpeg', '-hide_banner', '-i', path, '-af', 'silencedetect=noise=-32dB:d=0.12', '-f', 'null', '-'], capture_output=True, text=True).stderr
    starts = [float(x) for x in re.findall(r'silence_start: ([\d.]+)', out)]
    ends = [float(x) for x in re.findall(r'silence_end: ([\d.]+)', out)]
    return [(a + b) / 2 for a, b in zip(starts, ends)]


def split_chunks(text):
    # בכתוביות אין נקודה בסוף משפט (המשתמש ביקש, 24.12.2026); סימן שאלה, קריאה ושלוש נקודות נשארים
    return [re.sub(r'(?<!\.)\.$', '', c.strip()) for c in text.split('|') if c.strip()]


def cut_times(chunks, weights_src, length, quiet):
    """נקודות חיתוך בין כתוביות: לפי משקל הטקסט, ואז הצמדה לשתיקה קרובה."""
    w = [max(1, len(c)) for c in weights_src]
    tot = sum(w)
    cuts, acc = [], 0
    for x in w[:-1]:
        acc += x
        t = length * acc / tot
        near = [q for q in quiet if abs(q - t) <= 0.45]
        if near:
            t = min(near, key=lambda q: abs(q - t))
        prev = cuts[-1] if cuts else 0.0
        t = max(t, prev + 0.5)
        cuts.append(min(t, length - 0.3))
    return cuts


FX_KINDS = ('slam', 'circle', 'cross', 'arrow', 'rewind')


def style_id(m, project):
    """סגנון מראה: `style` (או short.style לגרסה לאורך). בודק שהוא קיים ב-src/skins/skins.ts."""
    sid = m.get('style')
    if not sid:
        return None
    ids = re.findall(r'^  (\w+): S\(', open(os.path.join(project, 'src', 'skins', 'skins.ts'), encoding='utf-8').read(), re.M)
    if sid not in ids:
        sys.exit(f'סגנון לא מוכר: {sid}. יש: {", ".join(ids)}')
    return sid


def fx_times(fx, starts, dur, where):
    """`at` / `until` (מספר הכתובית בסצנה, מ-1) → פריימים בתוך הסצנה. בלי `at` – מתחילת הסצנה."""
    out = []
    for x in fx:
        x = dict(x)
        at, until = x.pop('at', None), x.pop('until', None)
        if x.get('kind') not in FX_KINDS:
            sys.exit(f'{where}: אפקט לא מוכר: {x.get("kind")} (יש: {", ".join(FX_KINDS)})')
        if x['kind'] == 'slam' and not x.get('text'):
            sys.exit(f'{where}: ל-slam חסר text')
        for n in (at, until):
            if n is not None and not (isinstance(n, int) and 1 <= n <= len(starts)):
                sys.exit(f'{where}: at / until = {n}, אבל בסצנה יש {len(starts)} כתוביות')
        if until is not None and until <= (at or 1):
            sys.exit(f'{where}: until חייב להיות אחרי at')
        x['start'] = starts[at - 1] if at else 0
        x['end'] = starts[until - 1] if until else dur
        out.append(x)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('story')
    ap.add_argument('--lang', choices=['he', 'en'], required=True)
    ap.add_argument('--project', default='.')
    ap.add_argument('--silent', action='store_true')
    ap.add_argument('--vertical', action='store_true', help='גרסה קצרה לאורך: הסצנות מ-short.scenes, קריינות מ-audio/<lang>_v')
    a = ap.parse_args()
    lang, project = a.lang, os.path.abspath(a.project)
    m = json.load(open(a.story, encoding='utf-8'))
    if a.vertical:
        if not (m.get('short') or {}).get('scenes'):
            sys.exit('אין short.scenes ב-story.json (התסריט הקצר לגרסה לאורך)')
        m['scenes'] = m['short']['scenes']
        m['style'] = m['short'].get('style', m.get('style'))
    sfx = '_v' if a.vertical else ''
    width, height = (VW, VH) if a.vertical else (W, H)

    scenes, subs, clips, chapters = [], [], [], []
    t = 0  # בפריימים
    chapter = ''
    n_say = 0
    for i, raw in enumerate(m['scenes']):
        s = images_deep(pick(raw, lang), project)
        say = s.pop('say', None)
        spoken = s.pop('spoken', None)
        chapter = s.get('chapter') or chapter
        s['chapter'] = chapter
        s.setdefault('bg', None)
        if s.get('type') == 'shot' and 'photos' not in s:
            s['photos'] = [s.pop('photo', None)]  # תמונה אחת → רשימה
        hold = float(s.pop('hold', 0) or 0)
        starts = []  # תחילת כל כתובית, בפריימים מתחילת הסצנה (לאפקטים)
        if say:
            n_say += 1
            chunks = split_chunks(say)
            wav = os.path.join(project, 'audio', lang + sfx, f'{n_say:02d}.wav')
            if not a.silent and os.path.exists(wav):
                length, quiet = duration(wav), silences(wav)
                clips.append((wav, (t / FPS) + LEAD))
            else:
                if not a.silent:
                    sys.exit(f'חסרה קריינות: {wav} (או להריץ עם --silent)')
                length, quiet = len(spoken or say) / CHARS_PER_SEC[lang], []
            src = split_chunks(spoken) if spoken and len(split_chunks(spoken)) == len(chunks) else chunks
            cuts = [0.0] + cut_times(chunks, src, length, quiet) + [length]
            for j, c in enumerate(chunks):
                a_, b_ = cuts[j], cuts[j + 1]
                starts.append(round((LEAD + a_) * FPS))
                subs.append({'from': t + round((LEAD + a_) * FPS), 'to': t + round((LEAD + b_) * FPS), 'text': c})
                if len(c) > 70:
                    print(f'  ! כתובית ארוכה ({len(c)} תווים) בסצנה {i + 1}: {c[:40]}…')
            secs = max(LEAD + length + TAIL, hold)
        else:
            secs = hold or 4.0
        if i == len(m['scenes']) - 1:
            secs += END_HOLD
        dur = round(secs * FPS)
        s['from'], s['dur'] = t, dur
        if s.get('fx'):
            s['fx'] = fx_times(s['fx'], starts, dur, f'סצנה {i + 1}')
        scenes.append(s)
        if chapters and chapters[-1]['label'] == chapter:
            chapters[-1]['to'] = t + dur
        else:
            chapters.append({'label': chapter, 'from': t, 'to': t + dur})
        t += dur

    # מיקס הקריינות (+ מוזיקה) לקובץ אחד
    audio = None
    music = next((os.path.join(project, 'audio', n) for n in ('music.mp3', 'music.wav', 'music.m4a') if os.path.exists(os.path.join(project, 'audio', n))), None)
    if clips or (music and not a.silent):
        total = t / FPS
        audio = f'audio_{lang}{sfx}.wav'
        out = os.path.join(project, 'public', audio)
        cmd = ['ffmpeg', '-y', '-loglevel', 'error']
        for wav, _ in clips:
            cmd += ['-i', wav]
        parts = [f'[{k}:a]aresample=48000,aformat=channel_layouts=stereo,adelay={int(st * 1000)}|{int(st * 1000)}[a{k}]' for k, (_, st) in enumerate(clips)]
        labels = [f'[a{k}]' for k in range(len(clips))]
        if music and not a.silent:
            mlen = duration(music)
            tempo = max(0.85, min(1.0, mlen / total)) if mlen < total else 1.0
            cmd += ['-stream_loop', '-1', '-i', music]
            # עוצמה קבועה מתחילה ועד סוף, מתחת לקריין (בלי ducking – הוא העלים את המוזיקה)
            parts.append(f'[{len(clips)}:a]aresample=48000,aformat=channel_layouts=stereo,atempo={tempo:.3f},dynaudnorm=f=400:g=15:p=0.9,'
                         f'loudnorm=I=-20:TP=-3,volume=-8dB,atrim=0:{total:.3f},afade=t=in:d=0.2,afade=t=out:st={max(0, total - 1.5):.3f}:d=1.5[mu]')
            labels.append('[mu]')
        mix = ''.join(labels)
        parts.append(f'{mix}amix=inputs={len(labels)}:normalize=0:duration=longest,alimiter=limit=0.95,apad=whole_dur={total:.3f}[out]')
        cmd += ['-filter_complex', ';'.join(parts), '-map', '[out]', '-t', f'{total:.3f}', out]
        subprocess.run(cmd, check=True)

    data = {
        'style': style_id(m, project),
        'lang': lang, 'fps': FPS, 'width': width, 'height': height, 'total': t, 'audio': audio,
        'accent': m.get('accent', '#DA291C'), 'brand': pick(m.get('brand', ''), lang), 'part': m.get('part'),
        'scenes': scenes, 'subs': subs, 'chapters': chapters,
    }
    dest = os.path.join(project, 'src', 'data', 'video.json')
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    json.dump(data, open(dest, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print(f'{lang}: {len(scenes)} סצנות, {len(subs)} כתוביות, {t / FPS:.1f} שניות → {dest}')


if __name__ == '__main__':
    main()
