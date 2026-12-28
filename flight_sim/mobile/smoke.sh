#!/usr/bin/env bash
# בדיקה באמולטור: נפתח, נוסעים ברכבת, "אחורה" עוצר ואז חוזר. צילומי מסך בתיקייה smoke/
set -uo pipefail
mkdir -p smoke
A=app.hasimulator
shot() { adb exec-out screencap -p > "smoke/$1.png"; }
alive() { adb shell pidof $A > /dev/null || { echo "::error::the app is not running ($1)"; adb logcat -d -t 300 > smoke/log.txt; exit 1; }; }
adb install -r "$RUNNER_TEMP/simulator.apk" || exit 1
# ההסבר של אנדרואיד על מסך מלא (מופיע פעם אחת) בולע את הלחיצה הראשונה על "אחורה"
adb shell settings put secure immersive_mode_confirmations confirmed
adb logcat -c
adb shell am start -W -n $A/.MainActivity
sleep 15; alive open; shot 1-open
npm install --prefix "$RUNNER_TEMP/ws" --silent ws > /dev/null
NODE_PATH="$RUNNER_TEMP/ws/node_modules" node flight_sim/mobile/smoke.cjs $A
R=$?
alive end
adb logcat -d -t 400 | grep -iE "Capacitor|chromium|AndroidRuntime" | tail -60 > smoke/log.txt
exit $R
