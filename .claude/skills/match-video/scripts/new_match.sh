#!/usr/bin/env bash
# יוצר פרויקט חדש למשחק מהתבנית.  שימוש: new_match.sh <תיקייה>
# לבנות ב-scratchpad, לא בתוך המאגר. NODE_MODULES=<נתיב> – משתמש ב-node_modules קיים במקום התקנה.
set -euo pipefail
here="$(cd "$(dirname "$0")/.." && pwd)"
dest="${1:?usage: new_match.sh <dir>}"
mkdir -p "$dest"
cp -r "$here/template/." "$dest/"
# סגנונות המראה והגופנים שלהם – מקור אחד לשתי התבניות
mkdir -p "$dest/src/skins" "$dest/public/fonts/skins"
cp "$here"/../video-studio/skins/*.ts* "$dest/src/skins/"
cp "$here"/../video-studio/skins/fonts/* "$dest/public/fonts/skins/"
mkdir -p "$dest/public/img" "$dest/audio/he" "$dest/audio/en" "$dest/out"
[ -f "$dest/match.json" ] || cp "$here/examples/sample_match.json" "$dest/match.json"
cd "$dest"
if [ -n "${NODE_MODULES:-}" ] && [ -d "$NODE_MODULES" ]; then
  ln -sfn "$NODE_MODULES" node_modules
else
  npm install --no-audit --no-fund --loglevel=error
fi
python3 "$here/scripts/build.py" match.json --lang he --silent --project .
echo "מוכן: $dest  (לערוך match.json, ואז scripts/render.sh)"
