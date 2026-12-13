#!/usr/bin/env python3
"""קריינות מוכנה (BYO) → ציר זמן. לעברית ולכל שפה ש-tts_build.py לא מכיר.

הקלט:
  script/narration.txt   – כמו ב-tts_build.py: `# CHAPTER n שם`, שורה ריקה = סוף פסקה (= שוט), `|` חותך כתובית.
                           כאן כל פסקה היא "משפט" אחד (S01, S02…) – שוט אחד.
  audio/paras/p1.wav …    – קובץ קריינות לכל פסקה, לפי הסדר (נוצר בכל מנוע TTS, למשל ElevenLabs / Gemini).
  audio/paras/spoken.txt  – (רשות) שורה לכל פסקה עם הטקסט כפי שהוקרא, באותם חיתוכי `|` – כש-"1967" הוקרא
                           "אלף תשע מאות שישים ושבע", המשקל של הכתובית נמדד לפי מה שנאמר ולא לפי מה שמוצג.
הפלט: public/assets/<slug>/audio.wav, src/common/timeline.ts, src/common/subs.ts, script/timeline.md.
תזמון הכתוביות בתוך פסקה: לפי אורך הטקסט, "מוצמד" לשקט הקרוב בקריינות (ffmpeg silencedetect).
"""
import json, os, re, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FPS, SR = 30, 48000
LEAD = int(os.environ.get('LEAD', 40)); CHAPTER_GAP = int(os.environ.get('CHAPTER_GAP', 45))
PARA_GAP = int(os.environ.get('PARA_GAP', 30)); TAIL = int(os.environ.get('TAIL', 90))
SLUG = re.search(r"slug:\s*'([^']+)'", open(f'{ROOT}/src/config.ts', encoding='utf-8').read()).group(1)


def parse():
    paras, chapters, cur, chap = [], [], [], 0
    for line in open(f'{ROOT}/script/narration.txt', encoding='utf-8'):
        line = line.strip()
        m = re.match(r'#\s*CHAPTER\s+(\d+)\s+(.*)', line)
        if m:
            if cur: paras.append({'chapter': chap, 'lines': cur}); cur = []
            chap = int(m.group(1)); chapters.append({'n': chap, 'title': m.group(2).strip()}); continue
        if line.startswith('#'): continue
        if not line:
            if cur: paras.append({'chapter': chap, 'lines': cur}); cur = []
            continue
        cur.append(line)
    if cur: paras.append({'chapter': chap, 'lines': cur})
    for p in paras:
        p['chunks'] = [c.strip() for l in p['lines'] for c in l.split('|') if c.strip()]
    return paras, chapters


def duration(path):
    return float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path]))


def silences(path):
    err = subprocess.run(['ffmpeg', '-hide_banner', '-i', path, '-af', 'silencedetect=n=-35dB:d=0.12', '-f', 'null', '-'],
                         capture_output=True, text=True).stderr
    st = [float(x) for x in re.findall(r'silence_start: ([\d.]+)', err)]
    en = [float(x) for x in re.findall(r'silence_end: ([\d.]+)', err)]
    return [(a + b) / 2 for a, b in zip(st, en)]


def chunk_times(chunks, dur, sil, spoken=None):
    """גבולות בין כתוביות: הערכה לפי מספר התווים, ואז השקט הקרוב שעוד לא נלקח."""
    w = [max(1, len(c)) for c in (spoken if spoken and len(spoken) == len(chunks) else chunks)]; tot = sum(w); acc = 0; cuts = []
    pool = [s for s in sil if 0.2 < s < dur - 0.2]
    for k in w[:-1]:
        acc += k; est = dur * acc / tot
        cand = [s for s in pool if (not cuts or s > cuts[-1] + 0.3)]
        best = min(cand, key=lambda s: abs(s - est)) if cand else est
        if abs(best - est) > 1.2: best = est
        if cuts: best = max(best, cuts[-1] + 0.3)   # תמיד בסדר עולה
        cuts.append(best)
    return [0.0] + cuts + [dur]


def main():
    paras, chapters = parse()
    files = [f'{ROOT}/audio/paras/p{i + 1}.wav' for i in range(len(paras))]
    missing = [f for f in files if not os.path.exists(f)]
    if missing: sys.exit(f'חסרים קובצי קריינות: {missing}')
    sp_path = f'{ROOT}/audio/paras/spoken.txt'
    spoken = [[c.strip() for c in l.split('|')] for l in open(sp_path, encoding='utf-8').read().splitlines() if l.strip()] if os.path.exists(sp_path) else []
    t = LEAD; sents, subs, inputs, delays = [], [], [], []
    ch_from = {}
    for i, (p, f) in enumerate(zip(paras, files)):
        if p['chapter'] not in ch_from:
            t += CHAPTER_GAP; ch_from[p['chapter']] = t + 1
        elif i: t += PARA_GAP
        d = duration(f); b = chunk_times(p['chunks'], d, silences(f), spoken[i] if i < len(spoken) else None)
        start = t; delays.append(start / FPS)
        for k, c in enumerate(p['chunks']):
            subs.append({'from': start + round(b[k] * FPS) + 1, 'to': start + round(b[k + 1] * FPS), 'text': c})
        end = start + round(d * FPS)
        sents.append({'id': f'S{i + 1:02d}', 'chapter': p['chapter'], 'from': start + 1, 'to': end, 'text': ''.join(p['chunks'])})
        t = end
    total = t + TAIL
    # מיקס: כל פסקה במקומה (adelay), 48k סטריאו
    os.makedirs(f'{ROOT}/public/assets/{SLUG}', exist_ok=True)
    args = ['ffmpeg', '-y', '-v', 'error']
    for f in files: args += ['-i', f]
    fl = ';'.join(f'[{i}:a]aresample={SR},aformat=channel_layouts=stereo,adelay={int(d * 1000)}|{int(d * 1000)}[a{i}]' for i, d in enumerate(delays))
    fl += ';' + ''.join(f'[a{i}]' for i in range(len(files))) + f'amix=inputs={len(files)}:normalize=0,apad=whole_dur={total / FPS}[out]'
    args += ['-filter_complex', fl, '-map', '[out]', '-ar', str(SR), '-ac', '2', '-c:a', 'pcm_s16le', f'{ROOT}/public/assets/{SLUG}/audio.wav']
    subprocess.run(args, check=True)
    lit = lambda s: json.dumps(s, ensure_ascii=False)
    with open(f'{ROOT}/src/common/subs.ts', 'w') as o:
        o.write('// נוצר ב-scripts/byo_timeline.py\nexport type SubEntry = {from: number; to: number; text: string};\nexport const SUBS: SubEntry[] = [\n')
        for s in subs: o.write(f"  {{from: {s['from']}, to: {s['to']}, text: {lit(s['text'])}}},\n")
        o.write('];\n')
    with open(f'{ROOT}/src/common/timeline.ts', 'w') as o:
        o.write(f'// נוצר ב-scripts/byo_timeline.py\nexport const TOTAL_FRAMES = {total};\n')
        o.write('export const CHAPTER_STARTS: Array<{n: number; title: string; from: number}> = [\n')
        for c in chapters: o.write(f"  {{n: {c['n']}, title: {lit(c['title'])}, from: {ch_from.get(c['n'], 1)}}},\n")
        o.write('];\nexport type Sentence = {id: string; chapter: number; from: number; to: number; text: string};\nexport const SENTENCES: Sentence[] = [\n')
        for s in sents: o.write(f"  {{id: {lit(s['id'])}, chapter: {s['chapter']}, from: {s['from']}, to: {s['to']}, text: {lit(s['text'])}}},\n")
        o.write('];\n')
    with open(f'{ROOT}/script/timeline.md', 'w') as o:
        o.write(f'# ציר זמן – {total} פריימים ({total / FPS:.1f}s)\n\n')
        for s in sents:
            o.write(f"## {s['id']} f{s['from']}–{s['to']}\n")
            for x in subs:
                if s['from'] <= x['from'] <= s['to']: o.write(f"- f{x['from']}–{x['to']}: {x['text']}\n")
    print(f'total_frames={total} ({total / FPS:.1f}s), {len(sents)} שוטים, {len(subs)} כתוביות')


if __name__ == '__main__':
    main()
