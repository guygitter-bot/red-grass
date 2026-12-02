# תמלול עברית מדויק עם המודל של ivrit.ai (אותו מודל כמו בסטודיו של אסף עקיבא), עם תזמון לכל מילה – לכתוביות.
# התקנה (פעם בשיחה): pip install -q faster-whisper huggingface_hub
# המודל (1.6GB) יורד מ-Hugging Face בפעם הראשונה בשיחה (~דקה) ונשמר ב-$HF_MODELS_DIR (ברירת מחדל: /tmp/hf-models).
# שימוש:
#   python3 transcribe_he.py VIDEO_OR_AUDIO OUT.json [--prompt "מילים שכדאי להכיר: ..."]
# הפלט: {"segments":[{start,end,text,words:[{word,start,end}]}]} + OUT.json.txt לקריאה
import argparse, json, os, subprocess, time
import numpy as np

# הורדה ב-HTTP רגיל (פרוטוקול xet דורש עוד כתובות שחסומות כאן)
os.environ.setdefault("HF_HUB_DISABLE_XET", "1")
from faster_whisper import WhisperModel
from huggingface_hub import snapshot_download

MODEL = "ivrit-ai/whisper-large-v3-turbo-ct2"

ap = argparse.ArgumentParser()
ap.add_argument("src"); ap.add_argument("out")
ap.add_argument("--prompt", default=None)
a = ap.parse_args()
t0 = time.time()

# האודיו דרך ffmpeg (ה-av שמותקן כאן לא מסתדר עם faster-whisper)
raw = subprocess.run(["ffmpeg", "-v", "error", "-i", a.src, "-vn", "-ac", "1", "-ar", "16000", "-f", "s16le", "-"],
                     capture_output=True, check=True).stdout
audio = np.frombuffer(raw, np.int16).astype(np.float32) / 32768

path = snapshot_download(MODEL, local_dir=os.path.join(os.environ.get("HF_MODELS_DIR", "/tmp/hf-models"), MODEL.split("/")[1]))
m = WhisperModel(path, device="cpu", compute_type="int8", cpu_threads=os.cpu_count() or 4)
parts, _ = m.transcribe(audio, language="he", word_timestamps=True, vad_filter=True,
                        condition_on_previous_text=False, initial_prompt=a.prompt)
segs = [{"start": s.start, "end": s.end, "text": s.text.strip(),
         "words": [{"word": w.word.strip(), "start": w.start, "end": w.end} for w in (s.words or [])]}
        for s in parts]

json.dump({"segments": segs}, open(a.out, "w"), ensure_ascii=False, indent=1)
with open(a.out + ".txt", "w") as f:
    for s in segs:
        f.write(f"{s['start']:.1f}-{s['end']:.1f} ({int(s['start']//60)}:{s['start']%60:04.1f}) {s['text']}\n")
print(f"OUTPUT: {a.out}  ({len(segs)} segments, {time.time() - t0:.0f}s)")
