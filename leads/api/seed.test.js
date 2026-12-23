// התוכן של המערכת לדוגמה עובר בשרת האמיתי, והמספרים שמוצגים בו הגיוניים
import test from 'node:test';
import assert from 'node:assert/strict';
import { Desk } from './desk.js';
import { fakeStorage } from './fake.js';
import { DEMO_COUNT, DEMO_FORMS, seedDemo } from './seed.js';

test('demo content loads through the real server', async () => {
  const clock = { shift: 0 };
  const storage = fakeStorage();
  const desk = new Desk({ storage, waitUntil() {} }, { NOW: () => Date.now() + clock.shift });
  const { owner, agent } = await seedDemo(desk, storage, clock);
  const ask = async (path, token) => (await desk.fetch(new Request(`https://desk${path}`, { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: '{}' }))).json();
  const { leads } = await ask('/leads', owner);
  assert.equal(leads.length, DEMO_COUNT);
  assert.deepEqual(leads.map((l) => l.createdAt), leads.map((l) => l.createdAt).sort((a, b) => b - a));
  assert.ok(leads.every((l) => l.createdAt <= Date.now() && /^050000\d{4}$/.test(l.phone)), 'only invented phone numbers');
  assert.equal(leads.filter((l) => l.status === 'new').length, 5);
  assert.equal(leads.filter((l) => l.earlier).length, 1);
  const { forms } = await ask('/state', owner);
  assert.equal(forms.length, DEMO_FORMS.length);
  assert.ok(forms.every((f) => f.stats.views >= f.stats.submits && f.stats.submits > 0));
  const mine = (await ask('/leads', agent)).leads;
  assert.ok(mine.length > 5 && mine.length < leads.length);
});
