#!/usr/bin/env bash
# יוצר פרויקט חדש לסיפור מהתבנית.  שימוש: new_story.sh <תיקייה>
# לבנות ב-scratchpad, לא בתוך המאגר. NODE_MODULES=<נתיב> – משתמש ב-node_modules קיים במקום התקנה.
set -euo pipefail
here="$(cd "$(dirname "$0")/.." && pwd)"
dest="${1:?usage: new_story.sh <dir>}"
mkdir -p "$dest"
cp -r "$here/template/." "$dest/"
# סגנונות המראה והגופנים שלהם – מקור אחד לשתי התבניות
mkdir -p "$dest/src/skins" "$dest/public/fonts/skins"
cp "$here"/../video-studio/skins/*.ts* "$dest/src/skins/"
cp "$here"/../video-studio/skins/fonts/* "$dest/public/fonts/skins/"
mkdir -p "$dest/public/img" "$dest/audio/en" "$dest/audio/en_v" "$dest/audio/he" "$dest/out" "$dest/thumbs"
[ -f "$dest/story.json" ] || cp "$here/examples/sample_story.json" "$dest/story.json"
cd "$dest"
if [ -n "${NODE_MODULES:-}" ] && [ -d "$NODE_MODULES" ]; then
  ln -sfn "$NODE_MODULES" node_modules
else
  npm install --no-audit --no-fund --loglevel=error
fi
python3 "$here/scripts/build.py" story.json --lang en --silent --project .
echo "מוכן: $dest  (לערוך story.json, ואז scripts/render.sh en)"
