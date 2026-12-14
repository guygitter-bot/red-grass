#!/usr/bin/env bash
# בונה ומרנדר סרטון לשפה אחת.  שימוש (מתוך תיקיית הפרויקט):
#   render.sh he            → out/match_he.mp4
#   render.sh en --silent   → בלי קריינות (בדיקה)
#   render.sh en --vertical → out/match_en_v.mp4 (קצר, לאורך, מ-short.scenes)
#   STILL=450 render.sh he  → רק פריים 450 ל-out/still_he.png (בדיקה מהירה)
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
lang="${1:?usage: render.sh he|en [--silent]}"; shift || true
sfx=""; for x in "$@"; do [ "$x" = "--vertical" ] && sfx="_v"; done  # --vertical → match_<lang>_v.mp4
python3 "$here/build.py" match.json --lang "$lang" --project . "$@"
browser="${REMOTION_BROWSER_EXECUTABLE:-}"
if [ -z "$browser" ]; then
  browser="$(ls -d /opt/pw-browsers/chromium-*/chrome-linux64/chrome 2>/dev/null | head -1 || true)"
fi
flags=()
[ -n "$browser" ] && flags+=(--browser-executable="$browser")
mkdir -p out
if [ -n "${STILL:-}" ]; then
  npx remotion still src/index.ts Match "out/still_${lang}${sfx}.png" --frame="$STILL" --log=error "${flags[@]}"
  exit 0
fi
npx remotion render src/index.ts Match "out/raw_${lang}${sfx}.mp4" --codec=h264 --crf=18 --concurrency="${CONCURRENCY:-4}" --log=error "${flags[@]}"
# yuv420p בטווח רגיל – אחרת לא מתנגן בחלק מהטלפונים
ffmpeg -y -loglevel error -i "out/raw_${lang}${sfx}.mp4" -vf "scale=in_range=full:out_range=tv,format=yuv420p" \
  -c:v libx264 -crf 18 -preset medium -c:a aac -b:a 192k -movflags +faststart "out/match_${lang}${sfx}.mp4"
rm -f "out/raw_${lang}${sfx}.mp4"
echo "out/match_${lang}${sfx}.mp4"
