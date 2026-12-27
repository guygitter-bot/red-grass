// לוח המחוונים: מציירים על קנבס את המכשירים האמיתיים של הטיסה (אופק, מהירות, גובה, כיוון, מנוע, מפה)
const D = Math.PI / 180;
const fmt = (v) => Math.round(v).toLocaleString('en-US');

function horizon(x, w, h, s, { r = 0, big = false } = {}) {
  x.save();
  x.beginPath();
  if (r) x.arc(0, 0, r, 0, 7);
  else x.rect(-w / 2, -h / 2, w, h);
  x.clip();
  x.rotate(-s.bank);
  const k = h / (50 * D);
  x.translate(0, s.pitch * k);
  x.fillStyle = '#2f7fc4';
  x.fillRect(-w * 2, -h * 6, w * 4, h * 6);
  x.fillStyle = '#7d5228';
  x.fillRect(-w * 2, 0, w * 4, h * 6);
  x.strokeStyle = x.fillStyle = '#fff';
  x.lineWidth = big ? 3 : 2;
  x.beginPath();
  x.moveTo(-w * 2, 0);
  x.lineTo(w * 2, 0);
  x.stroke();
  x.font = `${big ? 15 : 11}px system-ui`;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  for (let a = -80; a <= 80; a += 5) {
    if (!a) continue;
    const y = -a * D * k;
    const l = a % 10 ? w * 0.07 : w * 0.15;
    x.beginPath();
    x.moveTo(-l, y);
    x.lineTo(l, y);
    x.stroke();
    if (a % 10 === 0) {
      x.fillText(Math.abs(a), -l - 16, y);
      x.fillText(Math.abs(a), l + 16, y);
    }
  }
  x.restore();
  x.strokeStyle = '#ffce3a';
  x.lineWidth = big ? 6 : 4;
  const q = r || w * 0.4;
  x.beginPath();
  x.moveTo(-q * 0.62, 0);
  x.lineTo(-q * 0.24, 0);
  x.lineTo(-q * 0.12, q * 0.1);
  x.moveTo(q * 0.62, 0);
  x.lineTo(q * 0.24, 0);
  x.lineTo(q * 0.12, q * 0.1);
  x.stroke();
  x.fillStyle = '#ffce3a';
  x.fillRect(-3, -3, 6, 6);
}

function tape(x, X, Y, w, h, val, step, px, left, col = '#fff') {
  x.save();
  x.beginPath();
  x.rect(X, Y - h / 2, w, h);
  x.clip();
  x.fillStyle = 'rgba(16,20,26,.72)';
  x.fillRect(X, Y - h / 2, w, h);
  x.strokeStyle = x.fillStyle = col;
  x.lineWidth = 2;
  x.font = '16px system-ui';
  x.textBaseline = 'middle';
  x.textAlign = left ? 'right' : 'left';
  const a = Math.floor((val - h / 2 / px) / step) * step;
  for (let v = a; v < val + h / 2 / px + step; v += step) {
    const y = Y - (v - val) * px;
    x.beginPath();
    x.moveTo(left ? X + w : X, y);
    x.lineTo(left ? X + w - 9 : X + 9, y);
    x.stroke();
    if (Math.round(v / step) % 2 === 0) x.fillText(Math.round(v), left ? X + w - 14 : X + 14, y);
  }
  x.restore();
  x.fillStyle = '#05080b';
  x.strokeStyle = col;
  x.fillRect(X, Y - 15, w, 30);
  x.strokeRect(X, Y - 15, w, 30);
  x.fillStyle = col;
  x.font = '600 20px system-ui';
  x.textAlign = 'center';
  x.fillText(fmt(val), X + w / 2, Y + 1);
}

export function pfd(x, w, h, s) {
  x.fillStyle = '#06080a';
  x.fillRect(0, 0, w, h);
  x.save();
  x.translate(w / 2, h * 0.46);
  horizon(x, w * 0.52, h * 0.66, s, { big: true });
  tape(x, -w * 0.47, 0, w * 0.17, h * 0.7, s.kmh, 20, 1.5, true);
  tape(x, w * 0.29, 0, w * 0.18, h * 0.7, s.alt, 50, 0.6, false);
  // קשת הגלגול
  x.strokeStyle = '#fff';
  x.lineWidth = 2;
  x.beginPath();
  x.arc(0, 0, h * 0.3, -Math.PI * 0.8, -Math.PI * 0.2);
  x.stroke();
  x.save();
  x.rotate(-s.bank);
  x.fillStyle = '#ffce3a';
  x.beginPath();
  x.moveTo(0, -h * 0.3);
  x.lineTo(-8, -h * 0.3 + 14);
  x.lineTo(8, -h * 0.3 + 14);
  x.fill();
  x.restore();
  x.restore();
  heading(x, w / 2, h * 0.93, w * 0.62, s.hdg);
  x.fillStyle = s.vs < -8 ? '#ff7a4a' : '#8fe3a0';
  x.font = '600 16px system-ui';
  x.textAlign = 'right';
  x.fillText(`${s.vs > 0 ? '▲' : '▼'} ${Math.abs(s.vs).toFixed(0)}`, w - 10, h * 0.93);
}
function heading(x, cx, y, w, hdg, col = '#fff') {
  x.save();
  x.beginPath();
  x.rect(cx - w / 2, y - 20, w, 40);
  x.clip();
  x.fillStyle = x.strokeStyle = col;
  x.lineWidth = 2;
  x.font = '600 16px system-ui';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  const names = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' };
  for (let a = Math.floor(hdg / 10) * 10 - 50; a <= hdg + 60; a += 10) {
    const X = cx + ((a - hdg) * w) / 90;
    x.fillRect(X - 1, y + 8, 2, 8);
    const q = ((a % 360) + 360) % 360;
    if (q % 30 === 0) x.fillText(names[q] ?? q / 10, X, y - 4);
  }
  x.restore();
  x.fillStyle = '#ffce3a';
  x.beginPath();
  x.moveTo(cx, y + 6);
  x.lineTo(cx - 7, y + 19);
  x.lineTo(cx + 7, y + 19);
  x.fill();
}

/** מסך ניווט: קו החוף והערים סביב המטוס */
export function nav(x, w, h, s, map, green = false) {
  x.fillStyle = '#04070a';
  x.fillRect(0, 0, w, h);
  const ink = green ? '#54e08a' : '#5fd0f2';
  x.save();
  x.translate(w / 2, h * 0.6);
  x.rotate(-s.hdg * D);
  const k = w / 46000;
  if (map.img) {
    x.save();
    x.globalAlpha = 0.75;
    x.drawImage(map.img, (map.x0 - s.x) * k, (map.z0 - s.z) * k, map.w * k, map.h * k);
    x.restore();
  }
  x.restore();
  x.strokeStyle = ink;
  x.lineWidth = 1.5;
  for (const r of [10000, 20000]) {
    x.beginPath();
    x.arc(w / 2, h * 0.6, r * k, 0, 7);
    x.stroke();
  }
  x.fillStyle = '#fff';
  x.font = '600 15px system-ui';
  x.textAlign = 'center';
  x.direction = 'rtl';
  const c = Math.cos(-s.hdg * D);
  const n = Math.sin(-s.hdg * D);
  for (const p of map.places) {
    const dx = (p.x - s.x) * k;
    const dz = (p.z - s.z) * k;
    const X = w / 2 + dx * c - dz * n;
    const Y = h * 0.6 + dx * n + dz * c;
    if (X < 6 || X > w - 6 || Y < 24 || Y > h - 6) continue;
    x.fillStyle = p.air ? '#ff8ae0' : '#fff';
    x.fillRect(X - 3, Y - 3, 6, 6);
    x.fillText(p.name, X, Y - 9);
  }
  x.direction = 'ltr';
  x.fillStyle = '#ffce3a';
  x.beginPath();
  x.moveTo(w / 2, h * 0.6 - 14);
  x.lineTo(w / 2 - 9, h * 0.6 + 9);
  x.lineTo(w / 2, h * 0.6 + 4);
  x.lineTo(w / 2 + 9, h * 0.6 + 9);
  x.fill();
  x.fillStyle = ink;
  x.font = '700 18px system-ui';
  x.fillText(`${String(Math.round(s.hdg) % 360).padStart(3, '0')}°`, w / 2, 18);
}

export function engine(x, w, h, s, n, green = false) {
  x.fillStyle = '#05080a';
  x.fillRect(0, 0, w, h);
  const ink = green ? '#54e08a' : '#e9eef2';
  const cols = Math.min(4, n);
  const r = Math.min(w / cols / 2 - 12, h * 0.2);
  for (let i = 0; i < cols; i += 1) {
    const X = (w * (i + 0.5)) / cols;
    const v = s.thr * (0.97 + 0.03 * Math.sin(s.t * 3 + i * 2)) + s.ab * 0.12;
    [[h * 0.3, v, 100], [h * 0.68, 0.35 + v * 0.5, 850]].forEach(([Y, q, m]) => {
      x.lineWidth = 7;
      x.strokeStyle = '#223038';
      x.beginPath();
      x.arc(X, Y, r, Math.PI * 0.75, Math.PI * 2.1);
      x.stroke();
      x.strokeStyle = q > 1 ? '#ff9a3a' : ink;
      x.beginPath();
      x.arc(X, Y, r, Math.PI * 0.75, Math.PI * (0.75 + 1.2 * Math.min(1.12, q)));
      x.stroke();
      x.fillStyle = ink;
      x.font = '600 17px system-ui';
      x.textAlign = 'center';
      x.fillText(Math.round(q * m), X, Y + 6);
    });
  }
  x.font = '600 15px system-ui';
  x.textAlign = 'center';
  x.fillStyle = s.gear > 0.9 ? '#54e08a' : s.gear < 0.1 ? '#53616b' : '#ffb03a';
  x.fillText('GEAR', w * 0.25, h - 14);
  x.fillStyle = s.flaps > 0.05 ? '#54e08a' : '#53616b';
  x.fillText('FLAPS', w * 0.5, h - 14);
  x.fillStyle = s.brake > 0.05 ? '#ffb03a' : '#53616b';
  x.fillText('BRAKE', w * 0.76, h - 14);
}

/** מחוג עגול כמו במטוס קל */
export function dial(x, cx, cy, r, kind, s) {
  x.save();
  x.translate(cx, cy);
  const g = x.createRadialGradient(0, -r * 0.3, r * 0.2, 0, 0, r * 1.12);
  g.addColorStop(0, '#5b5f63');
  g.addColorStop(1, '#17191b');
  x.fillStyle = g;
  x.beginPath();
  x.arc(0, 0, r * 1.12, 0, 7);
  x.fill();
  x.fillStyle = '#0a0b0c';
  x.beginPath();
  x.arc(0, 0, r, 0, 7);
  x.fill();
  const needle = (a, l, w, c = '#f4f4f0') => {
    x.save();
    x.rotate(a);
    x.fillStyle = c;
    x.beginPath();
    x.moveTo(-w, r * 0.16);
    x.lineTo(-w * 0.7, -l * 0.8);
    x.lineTo(0, -l);
    x.lineTo(w * 0.7, -l * 0.8);
    x.lineTo(w, r * 0.16);
    x.fill();
    x.restore();
  };
  const marks = (n, a0, a1, lab, every = 1) => {
    x.strokeStyle = x.fillStyle = '#f4f4f0';
    x.font = `600 ${Math.round(r * 0.19)}px system-ui`;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    for (let i = 0; i <= n; i += 1) {
      const a = a0 + ((a1 - a0) * i) / n;
      const big = i % every === 0;
      x.lineWidth = big ? 4 : 2;
      x.beginPath();
      x.moveTo(Math.sin(a) * r * 0.95, -Math.cos(a) * r * 0.95);
      x.lineTo(Math.sin(a) * r * (big ? 0.8 : 0.87), -Math.cos(a) * r * (big ? 0.8 : 0.87));
      x.stroke();
      const t = big ? lab(i) : null;
      if (t !== null) x.fillText(t, Math.sin(a) * r * 0.64, -Math.cos(a) * r * 0.64);
    }
  };
  const title = (t) => {
    x.fillStyle = '#b9bdc0';
    x.font = `600 ${Math.round(r * 0.13)}px system-ui`;
    x.textAlign = 'center';
    x.fillText(t, 0, r * 0.34);
  };
  if (kind === 'asi') {
    const a = (v) => 0.45 + (v / 320) * 5.4;
    [[95, 230, '#3fae5a'], [230, 290, '#e7b52c'], [290, 300, '#d43a2a']].forEach(([p, q, c]) => {
      x.strokeStyle = c;
      x.lineWidth = r * 0.07;
      x.beginPath();
      x.arc(0, 0, r * 0.9, a(p) - Math.PI / 2, a(q) - Math.PI / 2);
      x.stroke();
    });
    marks(16, a(0), a(320), (i) => i * 20, 2);
    title('KM/H');
    needle(a(Math.min(330, s.kmh)), r * 0.82, r * 0.05);
  } else if (kind === 'alt') {
    marks(20, 0, Math.PI * 2, (i) => (i === 20 ? null : i / 2), 2);
    title('ALT M');
    needle((s.alt / 10000) * Math.PI * 2, r * 0.5, r * 0.075);
    needle((s.alt / 1000) * Math.PI * 2, r * 0.84, r * 0.045);
  } else if (kind === 'vsi') {
    marks(10, -Math.PI * 0.5 - 2.6, -Math.PI * 0.5 + 2.6, (i) => Math.abs(i - 5) * 2, 1);
    title('M/S');
    needle(-Math.PI / 2 + (Math.max(-10, Math.min(10, s.vs)) / 10) * 2.6, r * 0.8, r * 0.045);
  } else if (kind === 'att') {
    horizon(x, r * 2, r * 2, s, { r: r * 0.96 });
  } else if (kind === 'hdg') {
    x.save();
    x.rotate(-s.hdg * D);
    marks(36, 0, Math.PI * 2, (i) => ({ 0: 'N', 9: 'E', 18: 'S', 27: 'W', 36: null })[i] ?? (i === 36 ? null : i), 3);
    x.restore();
    x.fillStyle = '#ffb03a';
    x.beginPath();
    x.moveTo(0, -r * 0.42);
    x.lineTo(r * 0.09, 0);
    x.lineTo(r * 0.32, r * 0.12);
    x.lineTo(r * 0.06, r * 0.12);
    x.lineTo(r * 0.12, r * 0.34);
    x.lineTo(-r * 0.12, r * 0.34);
    x.lineTo(-r * 0.06, r * 0.12);
    x.lineTo(-r * 0.32, r * 0.12);
    x.lineTo(-r * 0.09, 0);
    x.fill();
  } else if (kind === 'rpm') {
    marks(14, -2.1, 2.1, (i) => i * 2, 2);
    title('RPM ×100');
    needle(-2.1 + (0.25 + 0.72 * s.thr) * 4.2 * (27 / 28), r * 0.8, r * 0.05);
  } else {
    // מחוון פנייה
    x.save();
    x.rotate(Math.max(-0.7, Math.min(0.7, s.bank * 0.6)));
    x.fillStyle = '#f4f4f0';
    x.fillRect(-r * 0.7, -r * 0.03, r * 1.4, r * 0.07);
    x.fillRect(-r * 0.05, -r * 0.2, r * 0.1, r * 0.2);
    x.beginPath();
    x.arc(0, 0, r * 0.12, 0, 7);
    x.fill();
    x.restore();
    x.fillStyle = '#d9d9d2';
    x.fillRect(-r * 0.45, r * 0.45, r * 0.9, r * 0.2);
    x.fillStyle = '#111';
    x.beginPath();
    x.arc(Math.max(-1, Math.min(1, s.beta * -9)) * r * 0.33, r * 0.55, r * 0.09, 0, 7);
    x.fill();
    title('TURN');
  }
  x.restore();
}

/** תצוגה עילית של מטוס קרב. px = פיקסלים לכל רדיאן, כדי שהקווים יתאימו לעולם בחוץ */
export function hud(x, w, h, s, px) {
  x.clearRect(0, 0, w, h);
  const c = '#12e05f';
  x.strokeStyle = x.fillStyle = c;
  x.lineWidth = 5;
  x.font = '700 31px ui-monospace, monospace';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.save();
  x.translate(w / 2, h / 2);
  x.save();
  x.beginPath();
  x.rect(-w * 0.3, -h * 0.4, w * 0.6, h * 0.8);
  x.clip();
  x.rotate(-s.bank);
  for (let a = -90; a <= 90; a += 5) {
    const y = (s.pitch - a * D) * px;
    if (Math.abs(y) > h * 0.62) continue;
    x.setLineDash(a < 0 ? [12, 9] : []);
    const l = a === 0 ? w * 0.42 : w * 0.17;
    x.beginPath();
    x.moveTo(-l, y);
    x.lineTo(-w * 0.06, y);
    x.moveTo(w * 0.06, y);
    x.lineTo(l, y);
    x.stroke();
    if (a) {
      x.fillText(Math.abs(a), -l - 28, y);
      x.fillText(Math.abs(a), l + 28, y);
    }
  }
  x.setLineDash([]);
  x.restore();
  // לאן המטוס באמת עף
  const vx = s.beta * px;
  const vy = s.alpha * px;
  x.beginPath();
  x.arc(vx, vy, 10, 0, 7);
  x.moveTo(vx - 26, vy);
  x.lineTo(vx - 10, vy);
  x.moveTo(vx + 10, vy);
  x.lineTo(vx + 26, vy);
  x.moveTo(vx, vy - 10);
  x.lineTo(vx, vy - 22);
  x.stroke();
  x.restore();
  const box = (X, t) => {
    x.strokeRect(X - 66, h / 2 - 24, 132, 48);
    x.fillText(t, X, h / 2 + 1);
  };
  box(72, fmt(s.kmh));
  box(w - 74, fmt(s.alt));
  x.font = '700 27px ui-monospace, monospace';
  x.fillText(`M ${(s.kmh / 1224).toFixed(2)}`, 74, h / 2 + 50);
  x.fillText(`G ${s.g.toFixed(1)}`, 74, h / 2 + 82);
  x.fillText(`R ${fmt(Math.max(0, s.agl))}`, w - 74, h / 2 + 50);
  heading(x, w / 2, 32, w * 0.52, s.hdg, c);
}
