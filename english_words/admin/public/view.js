// בניית כרטיס לכל ילד (פונקציות טהורות – נבדקות בלי דפדפן)
export const PASS = 80;
// התרגולים מקובצים לפי מבחן (סוגי התרגול של מבחן 26.12 מתחילים ב-"j2-")
export const TESTS = [
  {
    id: 't2', title: '📗 מבחן 26.12', stages: [
      ['j2-words', 'פירוש מילים'], ['j2-exam', '🎓 מבחן לדוגמה'], ['j2-game', '🎮 משחק העיר'], ['j2-digraph', '🎧 Sh / Ph / Ch / Th'],
      ['j2-bank', '📦 מחסן מילים'], ['j2-picsent', '🧩 משפט ותמונה'], ['j2-qa', '❓ שאלה ותשובה'],
      ['j2-translate', '📖 תרגום משפטים'], ['j2-reading', '📄 טקסט קצר'],
    ],
  },
  {
    id: 't1', title: '📘 מבחן 2.11', stages: [
      ['words', 'שלב 1 – מילים'], ['sentences', 'שלב 2 – משפטים'], ['exam', '🎓 מבחן לדוגמה'],
      ['listen', '🎧 שומעים ובוחרים'], ['letters', '🔠 אותיות גדולות וקטנות'], ['opening', '🅰️ אות פותחת'],
      ['picture', '🖼️ תמונה ומילה'], ['bank', '📦 מחסן מילים'], ['picsent', '🧩 משפט ותמונה'],
    ],
  },
];
const STAGES = TESTS.flatMap((t) => t.stages);
// במבחן 2.11 מילים ומשפטים תמיד מוצגים; שאר התרגולים – רק אחרי שהילד שיחק בהם
const ALWAYS = ['words', 'sentences'];
const TITLE = Object.fromEntries(STAGES);
const TEST_OF = Object.fromEntries(TESTS.flatMap((t) => t.stages.map(([m]) => [m, t])));

// השם מגיע מהאפליקציה של הילד – תמיד לנקות לפני שמציגים
export function esc(text) {
  return String(text ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

export function when(ms) {
  if (!ms) return '';
  return new Date(ms).toLocaleString('he-IL', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function stage(s, title) {
  if (!s || !s.attempts) return `<div class="stage"><h3>${title}</h3><p class="muted">עוד לא שיחק</p></div>`;
  const status = s.passed
    ? `<span class="badge good">✅ עבר 80% אחרי ${s.attemptsToPass === 1 ? 'ניסיון אחד' : `${s.attemptsToPass} ניסיונות`}</span>`
    : `<span class="badge wait">⏳ עוד לא הגיע ל-80%</span>`;
  const missed = s.missed.length
    ? `<p class="muted">הכי קשה לו:</p><div class="chips">${s.missed.map((m) => `<span class="chip"><b dir="ltr">${esc(m.en)}</b> ×${m.times}</span>`).join('')}</div>`
    : '';
  return `<div class="stage">
    <h3>${title}</h3>
    ${status}
    <div class="nums">
      <div><b>${s.attempts}</b><span>ניסיונות</span></div>
      <div><b>${s.best}%</b><span>הכי טוב</span></div>
      <div><b>${s.average}%</b><span>ממוצע</span></div>
      <div><b>${s.last}%</b><span>אחרון</span></div>
    </div>
    ${missed}
  </div>`;
}

export function kidHtml(k) {
  const rounds = (k.rounds || []).slice(0, 20).map((r) => `<tr>
      <td>${when(r.at)}</td>
      <td>${(TITLE[r.mode] || r.mode).replace(/^שלב \d – /, '')}<small class="muted"> · ${TEST_OF[r.mode]?.title.replace(/^\S+ מבחן /, '') || ''}</small></td>
      <td>${r.correct}/${r.total}</td>
      <td class="${r.percent >= PASS ? 'ok' : 'no'}">${r.percent}%</td>
    </tr>`).join('');
  // סגור כברירת מחדל – רק לחיצה על השם פותחת את כל הנתונים
  return `<details class="card kid" data-id="${esc(k.id)}">
    <summary class="head">
      <h2>${esc(k.name)}</h2>
      <span class="muted">${k.lastSeen ? 'פעם אחרונה: ' + when(k.lastSeen) : ''}</span>
    </summary>
    ${TESTS.map((t) => {
      const shown = t.stages.filter(([m]) => ALWAYS.includes(m) || k.summary?.[m]?.attempts);
      return shown.length ? `<h3 class="test">${t.title}</h3><div class="stages">${shown.map(([m, title]) => stage(k.summary?.[m], title)).join('')}</div>` : '';
    }).join('')}
    ${rounds ? `<details><summary>כל הסיבובים</summary><table><thead><tr><th>מתי</th><th>שלב</th><th>נכון</th><th>אחוז</th></tr></thead><tbody>${rounds}</tbody></table></details>` : ''}
    <button class="link danger" data-delete="${esc(k.id)}" data-name="${esc(k.name)}">מחיקת הילד מהרשימה</button>
  </details>`;
}
