import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildCity, stopPoints, pickStops, pushOut, onRoad, groundHeight, streetName, LIMIT, PITCH, HALF } from '../public/game/city.js';
import { MISSIONS, PAINTS, newMission, current, answer, result, roundOf, safeSave, buyPaint } from '../public/game/mission.js';
import { J2_MODES } from '../public/jet2.js';

test('בניינים לא עומדים על הכביש', () => {
  const { buildings, parks } = buildCity();
  assert.ok(buildings.length > 100 && parks.length === 4);
  for (const b of buildings) for (const sx of [-1, 1]) for (const sz of [-1, 1]) assert.ok(!onRoad(b.x + sx * b.w / 2, b.z + sz * b.d / 2), `${b.x},${b.z}`);
  assert.deepEqual(buildCity(), buildCity());
});

test('נקודות התשובות על הכביש, רחוקות זו מזו ולא על השחקן', () => {
  const pts = stopPoints(), { buildings } = buildCity();
  for (const p of pts) { assert.ok(onRoad(p.x, p.z)); assert.equal(pushOut({ ...p }, 1.2, buildings), null); }
  for (let k = 0; k < 200; k++) {
    const me = { x: (Math.random() - 0.5) * 540, z: (Math.random() - 0.5) * 540 }, n = 3 + (k % 3);
    const s = pickStops(pts, me, Math.random() * 6, n);
    assert.equal(s.length, n);
    s.forEach((a, i) => { assert.ok(Math.hypot(a.x - me.x, a.z - me.z) > 34); s.forEach((b, j) => { if (i !== j) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) >= 12); }); });
  }
});

test('אי אפשר להיכנס לבניין או לצאת מהעיר', () => {
  const { buildings } = buildCity(), b = buildings.find((x) => x.inside);
  const p = { x: b.x + b.w / 2 - 0.5, z: b.z };
  assert.ok(pushOut(p, 1, buildings));
  assert.ok(p.x >= b.x + b.w / 2 + 1 - 1e-9);
  const q = { x: 9999, z: 0 }; pushOut(q, 1, buildings); assert.ok(q.x <= LIMIT.maxX);
  assert.equal(groundHeight(0, 40), 0);
  assert.ok(groundHeight(PITCH / 2, HALF + 3) > 0);
  assert.equal(streetName(0, 40), 'Friend Street');
});

test('כל משימה: שאלות תקינות, תשובות שאפשר להציג בעיר (עד 5)', () => {
  for (const m of MISSIONS) {
    assert.ok(J2_MODES.includes(m.mode), m.mode);
    for (let k = 0; k < 10; k++) {
      const x = newMission(m.id);
      assert.ok(x.questions.length >= 4 && x.questions.length <= m.count, `${m.id} ${x.questions.length}`);
      for (const q of x.questions) assert.ok(q.options.length <= 5 && q.options.includes(q.answer));
    }
  }
  assert.equal(newMission('exam').questions.length, 14);
  assert.equal(newMission('nope'), null);
});

test('ניקוד: רק ניסיון ראשון נחשב, ו-80% כדי לעבור', () => {
  const m = newMission('words');
  for (let i = 0; i < 10; i++) {
    const q = current(m);
    if (i < 2) { const w = q.options.find((o) => o !== q.answer); assert.deepEqual(answer(m, w), { ok: false }); answer(m, w); }
    const r = answer(m, q.answer);
    assert.equal(r.ok, true); assert.equal(r.firstTry, i >= 2); assert.equal(r.done, i === 9);
  }
  const r = result(m);
  assert.equal(r.correct, 8); assert.equal(r.percent, 80); assert.equal(r.passed, true); assert.equal(r.wrong.length, 2);
  assert.equal(current(m), null); assert.equal(answer(m, 'x'), null);
});

test('שמירה: נתונים שבורים לא מפילים, וצבע קונים רק עם מספיק כסף', () => {
  for (const bad of [null, 'x', [], { money: -5, paint: 'gold', owned: 'z', quality: 'ultra', best: { words: 'a' } }]) {
    const s = safeSave(bad); assert.equal(s.money, 0); assert.equal(s.paint, 'red'); assert.equal(s.quality, 'auto'); assert.deepEqual(s.best, {});
  }
  const s = safeSave({ money: 600 });
  assert.equal(buyPaint(s, 'gold'), false); assert.equal(buyPaint(s, 'blue'), true); assert.equal(s.money, 100);
  assert.equal(buyPaint(s, 'red'), true); assert.equal(buyPaint(s, 'blue'), true); assert.equal(s.money, 100);
  assert.equal(safeSave(JSON.parse(JSON.stringify(s))).paint, 'blue');
  assert.equal(new Set(PAINTS.map((p) => p.id)).size, PAINTS.length);
});

test('הגלגל ישר: הדגם המקורי מופנה הצידה, ואסור שההטיה תישאר בקובץ', () => {
  const buf = readFileSync(new URL('../public/game/assets/wheel.glb', import.meta.url));
  const g = JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)).toString());
  let half = 0;
  for (const n of g.nodes) {
    if (n.mesh === undefined) continue;
    const [, ry, rz] = n.rotation || [0, 0, 0];
    assert.ok(!n.matrix && Math.abs(ry) < 1e-3 && Math.abs(rz) < 1e-3, 'מותר סיבוב רק סביב ציר הגלגל');
    for (const p of g.meshes[n.mesh].primitives) {
      const a = g.accessors[p.attributes.POSITION], unit = a.normalized ? { 5120: 127, 5122: 32767 }[a.componentType] : 1;
      for (const v of [a.min[0], a.max[0]]) half = Math.max(half, Math.abs((v / unit) * (n.scale?.[0] ?? 1) + (n.translation?.[0] ?? 0)));
    }
  }
  assert.ok(half > 0.1 && half < 0.16, `חצי רוחב הגלגל: ${half}`);
});

test('סיבוב לניהול: כלום לפני תשובה, חלקי באמצע, ומלא בסוף – עם אותו מזהה', () => {
  const m = newMission('words');
  assert.equal(roundOf(m), null);
  answer(m, current(m).answer);
  answer(m, 'לא נכון');
  const part = roundOf(m, 1);
  assert.deepEqual([part.mode, part.correct, part.total, part.stopped, part.planned, part.wrong.length], ['j2-game-words', 1, 2, true, 10, 1]);
  while (current(m)) answer(m, current(m).answer);
  const full = roundOf(m, 2);
  assert.deepEqual([full.correct, full.total, full.stopped, full.run], [9, 10, undefined, part.run]);
});
