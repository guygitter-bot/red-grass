// סיכום התוצאות של ילד אחד לכל שלב (פונקציה טהורה – נבדקת בלי שרת)
export const PASS = 80;
// כל סוגי התרגול באפליקציה (מילים, משפטים, סעיפי המבחן ומבחן לדוגמה)
export const MODES = [
  // מבחן 2.11
  'words', 'sentences', 'listen', 'letters', 'opening', 'picture', 'bank', 'picsent', 'exam',
  // מבחן 26.12 (יחידה 1, JET 2) – כל סוג תרגול חדש חייב להופיע כאן, אחרת הסיבובים שלו לא נשמרים (יש בדיקה)
  'j2-words', 'j2-digraph', 'j2-bank', 'j2-picsent', 'j2-qa', 'j2-translate', 'j2-reading', 'j2-exam', 'j2-game',
  // משחק העיר: כל משימה בנפרד ('j2-game' – סיבובים ישנים, מלפני ההפרדה)
  'j2-game-exam', 'j2-game-words', 'j2-game-digraph', 'j2-game-bank',
  'j2-game-picsent', 'j2-game-qa', 'j2-game-translate', 'j2-game-reading',
];

export function summarize(rounds) {
  const out = {};
  for (const mode of MODES) {
    const list = rounds.filter((r) => r.mode === mode).sort((a, b) => a.at - b.at);
    // משימה שהופסקה נספרת כניסיון, אבל לא כ"עבר" ולא כ"הכי טוב" (תשובה אחת נכונה היא לא 100%)
    const full = list.filter((r) => !r.stopped);
    const firstPass = list.findIndex((r) => !r.stopped && r.percent >= PASS);
    // בממוצע: משקל לפי החלק שהילד הספיק
    const weight = (r) => (r.stopped ? r.total / r.planned : 1);
    const missed = {};
    for (const r of list) for (const w of r.wrong || []) missed[w] = (missed[w] || 0) + 1;
    out[mode] = {
      attempts: list.length,
      stopped: list.length - full.length,
      passed: firstPass >= 0,
      // כמה סיבובים עד שהגיע ל-80% (כולל הסיבוב שעבר)
      attemptsToPass: firstPass >= 0 ? firstPass + 1 : null,
      best: full.length ? Math.max(...full.map((r) => r.percent)) : null,
      average: list.length ? Math.round(list.reduce((s, r) => s + r.percent * weight(r), 0) / list.reduce((s, r) => s + weight(r), 0)) : null,
      last: list.length ? list[list.length - 1].percent : null,
      missed: Object.entries(missed).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([en, times]) => ({ en, times })),
    };
  }
  return out;
}

// בדיקת סיבוב שנשלח מהאפליקציה – לא סומכים על מה שמגיע
export function cleanRound(r, now) {
  if (!r || typeof r !== 'object') return null;
  const mode = MODES.includes(r.mode) ? r.mode : null;
  const total = Number.isInteger(r.total) ? r.total : NaN;
  const correct = Number.isInteger(r.correct) ? r.correct : NaN;
  if (!mode || !(total >= 1 && total <= 100) || !(correct >= 0 && correct <= total)) return null;
  const wrong = (Array.isArray(r.wrong) ? r.wrong : [])
    .filter((w) => typeof w === 'string').map((w) => w.slice(0, 60)).slice(0, 100);
  const at = Number.isFinite(r.at) && r.at > 0 && r.at <= now + 60_000 ? Math.floor(r.at) : now;
  const out = { mode, total, correct, percent: Math.round((correct / total) * 100), wrong, at };
  if (typeof r.run === 'string' && /^[a-z0-9]{8,32}$/.test(r.run)) out.run = r.run;
  if (r.stopped === true) {
    if (!Number.isInteger(r.planned) || r.planned < total || r.planned > 100) return null;
    out.stopped = true;
    out.planned = r.planned;
  }
  return out;
}

// הוספת סיבובים: אותו משחק (run) מחליף את עצמו, ומשימה שהושלמה לא חוזרת להיות "הופסקה"
export function addRounds(all, rounds) {
  const out = [...all];
  for (const r of rounds) {
    const i = r.run ? out.findIndex((x) => x.run === r.run) : -1;
    if (i >= 0) {
      if (r.stopped && (!out[i].stopped || out[i].total > r.total)) continue;
      out.splice(i, 1);
    }
    out.push(r);
  }
  return out;
}

export function cleanName(name) {
  return String(name || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 30) || 'ילד/ה';
}
