// הדבקת טבלה (מאקסל / גוגל שיטס / CSV) לייבוא אנשי מדיה.
// מפרידים: טאב, נקודה-פסיק או פסיק (לפי השורה הראשונה). שורת כותרת (שם / מייל / תחנה / תפקיד / מקור) – אם יש.
import { ROLES } from './model.js';

const COLS = {
  name: ['שם', 'name', 'שם מלא'],
  email: ['מייל', 'אימייל', 'דוא"ל', 'email', 'e-mail', 'mail', 'כתובת'],
  outletName: ['תחנה', 'ערוץ', 'תחנה / ערוץ', 'outlet', 'station'],
  role: ['תפקיד', 'role'],
  sourceUrl: ['מקור', 'קישור', 'קישור למקור', 'sourceurl', 'source', 'url', 'link'],
};
const ORDER = ['name', 'email', 'outletName', 'role', 'sourceUrl'];

// מפרק שורה אחת לתאים, כולל מירכאות כפולות ב-CSV
export function splitLine(line, sep) {
  const out = [];
  let cur = '';
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') q = false;
      else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === sep) { out.push(cur.trim()); cur = ''; }
    else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

export function detectSep(line) {
  if (line.includes('\t')) return '\t';
  if (line.includes(';') && !line.includes(',')) return ';';
  return ',';
}

const colOf = (cell) => {
  const c = cell.trim().toLowerCase();
  return Object.keys(COLS).find((k) => COLS[k].some((n) => n.toLowerCase() === c)) || '';
};

const roleId = (v) => {
  const t = String(v || '').trim();
  return ROLES.find((r) => r.id === t || r.label === t || r.label.replace(/\/ית|\/ה/g, '') === t.replace(/\/ית|\/ה/g, ''))?.id || 'other';
};

// מחזיר { rows, hasHeader } – כל שורה: { name, email, outletName, role, source:'public', sourceUrl }
export function parseContactTable(raw) {
  const lines = String(raw || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (!lines.length) return { rows: [], hasHeader: false };
  const sep = detectSep(lines[0]);
  const first = splitLine(lines[0], sep);
  const mapped = first.map(colOf);
  const hasHeader = mapped.filter(Boolean).length >= 1 && !first.some((c) => c.includes('@'));
  const cols = hasHeader ? mapped : ORDER;
  const rows = [];
  for (const line of hasHeader ? lines.slice(1) : lines) {
    const cells = splitLine(line, sep);
    const row = { name: '', email: '', outletName: '', role: 'other', source: 'public', sourceUrl: '' };
    cells.forEach((cell, i) => {
      const k = cols[i];
      if (!k) return;
      row[k] = k === 'role' ? roleId(cell) : cell;
    });
    if (row.email || row.name) rows.push(row);
  }
  return { rows, hasHeader };
}
