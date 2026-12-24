import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker, { Lobby, newCode, originAllowed, Room } from './worker.js';
import { AFTER_FIRST_MS, AUTO_MS, COUNT_MS, LOAD_MS } from './room.js';
import { cleanName, CODE_RE, NICKS, VERSION } from './model.js';

// Durable Object מדומה: זיכרון, שעון וחיבורים שאוספים את מה שנשלח אליהם
function fakeState() {
  const map = new Map();
  const st = {
    alarm: null, list: [],
    storage: {
      async get(k) { return structuredClone(map.get(k)); },
      async put(k, v) { map.set(k, structuredClone(v)); },
      async setAlarm(t) { st.alarm = t; },
      async deleteAll() { map.clear(); },
    },
    blockConcurrencyWhile: (fn) => fn(),
    getWebSockets: () => st.list,
  };
  return st;
}
class Sock {
  constructor(state) { this.state = state; this.got = []; this.att = null; state.list.push(this); }
  send(s) { this.got.push(JSON.parse(s)); }
  close(code) { this.closed = code; this.state.list = this.state.list.filter((w) => w !== this); }
  serializeAttachment(a) { this.att = a; }
  deserializeAttachment() { return this.att; }
  get room() { return this.got.filter((m) => m.t === 'room').at(-1); }
}
async function setup(open = false) {
  const env = { time: 1_000_000, NOW: () => env.time, RANDOM: () => 0.4 };
  const state = fakeState();
  const room = new Room(state, env);
  await room.fetch(new Request('https://r/make', { method: 'POST', body: JSON.stringify({ code: 'ABCDE', open, world: 'snow', level: 1 }) }));
  const join = async (n, extra = {}) => {
    const w = new Sock(state);
    await room.webSocketMessage(w, JSON.stringify({ t: 'hi', ver: VERSION, id: `player-${n}`, token: `token-${n}-xx`, name: `שחקן ${n}`, color: 'red', ...extra }));
    return w;
  };
  const say = (w, m) => room.webSocketMessage(w, JSON.stringify(m));
  const wait = async (ms) => { env.time += ms; if (state.alarm && env.time >= state.alarm) await room.alarm(); };
  return { env, state, room, join, say, wait };
}
async function toRace(g, socks) {
  const { seed } = socks[0].room;
  for (const w of socks) await g.say(w, { t: 'ready', seed });
  await g.wait(COUNT_MS);
}

test('מרוץ חברים: הצטרפות, צבעים שונים, התחלה רק אצל המארח, וסיום לפי זמן', async () => {
  const g = await setup();
  const a = await g.join(1);
  await g.say(a, { t: 'start' });
  assert.equal(a.room.phase, 'lobby'); // לבד לא מתחילים
  const b = await g.join(2);
  assert.deepEqual(b.room.players.map((p) => p.color), ['red', 'blue']);
  assert.equal(JSON.stringify(b.got).includes('token'), false);
  await g.say(b, { t: 'start' });
  assert.equal(b.room.phase, 'lobby');
  await g.say(a, { t: 'set', world: 'beach', level: 3 });
  await g.say(b, { t: 'set', world: 'kids' });
  assert.equal(b.room.world, 'beach');
  await g.say(a, { t: 'start' });
  assert.equal(b.room.phase, 'loading');
  await g.say(a, { t: 'ready', seed: a.room.seed });
  assert.equal(a.room.phase, 'loading');
  await toRace(g, [a, b]);
  assert.equal(b.room.phase, 'race');
  assert.equal(b.room.startAt, g.env.time);
  await g.say(a, { t: 'p', p: [50, 0.1, 1, 9, 0, 0] });
  assert.deepEqual(b.got.at(-1), { t: 'p', id: 'player-1', p: [50, 0.1, 1, 9, 0, 0] });
  await g.say(a, { t: 'fin', ms: 100 });
  assert.equal(a.room.players[0].ms, 0); // מוקדם מדי
  await g.wait(60000);
  await g.say(b, { t: 'fin', ms: 5, coins: 9 });
  assert.equal(b.room.players[1].ms, 58500); // לא יותר משנייה וחצי פחות ממה שהשרת ראה
  await g.wait(3000);
  await g.say(a, { t: 'fin', ms: 62900 });
  assert.equal(a.room.phase, 'result');
  assert.deepEqual(a.room.players.map((p) => p.id), ['player-2', 'player-1']);
  const { seed } = a.room;
  await g.say(b, { t: 'again' });
  assert.equal(a.room.phase, 'lobby');
  await g.say(a, { t: 'start' });
  assert.notEqual(a.room.seed, seed);
});

test('עד 4, מי שמגיע באמצע לא נכנס, וגרסה ישנה מקבלת הסבר', async () => {
  const g = await setup();
  const w = [];
  for (let i = 1; i <= 4; i++) w.push(await g.join(i));
  assert.equal(new Set(w[3].room.players.map((p) => p.color)).size, 4);
  assert.equal((await g.join(5)).got[0].why, 'full');
  assert.equal((await g.join(6, { ver: 0 })).got[0].why, 'version');
  assert.equal((await g.join(1, { token: 'another-token' })).got[0].why, 'bad');
  await g.say(w[0], { t: 'start' });
  assert.equal((await g.join(5)).got[0].why, 'busy');
});

test('מרוץ מהיר: כינוי במקום שם, מתחיל לבד, ומתבטל כשנשאר אחד', async () => {
  const g = await setup(true);
  const a = await g.join(1, { name: 'שם פרטי' });
  assert.ok(NICKS.includes(a.room.players[0].name));
  assert.equal(a.room.autoAt, 0);
  const b = await g.join(2);
  assert.equal(b.room.autoAt, g.env.time + AUTO_MS);
  b.close();
  await g.room.webSocketClose(b);
  assert.equal(a.room.autoAt, 0);
  assert.equal(a.room.players.length, 1);
  await g.join(3);
  await g.wait(AUTO_MS);
  assert.equal(a.room.phase, 'loading');
});

test('רשת שנפלה: חוזרים לאותו מקום; מי שעזב לא מעכב', async () => {
  const g = await setup();
  const a = await g.join(1);
  const b = await g.join(2);
  const c = await g.join(3);
  await g.say(a, { t: 'start' });
  await toRace(g, [a, b, c]);
  b.close();
  await g.room.webSocketClose(b);
  assert.equal(a.room.phase, 'race');
  assert.equal(a.room.players[1].on, false);
  const b2 = await g.join(2);
  assert.equal(b2.room.phase, 'race');
  await g.say(c, { t: 'bye' });
  await g.wait(50000);
  await g.say(b2, { t: 'fin', ms: 49900 });
  assert.equal(a.room.phase, 'race');
  await g.wait(AFTER_FIRST_MS);
  assert.equal(a.room.phase, 'result');
  assert.equal(a.room.players[0].id, 'player-2');
});

test('מי שנתקע בטעינה לא עוצר את כולם, וכולם יצאו = נגמר', async () => {
  const g = await setup();
  const a = await g.join(1);
  const b = await g.join(2);
  await g.say(a, { t: 'start' });
  await g.say(a, { t: 'ready', seed: a.room.seed });
  await g.wait(LOAD_MS);
  assert.equal(a.room.phase, 'race');
  for (const w of [a, b]) {
    w.close();
    await g.room.webSocketClose(w);
  }
  assert.equal(g.room.room.phase, 'result');
});

test('הודעות זבל והצפה לא מפילות', async () => {
  const g = await setup();
  const a = await g.join(1);
  for (const x of ['{', 'null', '5', '[]', 'x'.repeat(900), JSON.stringify({ t: 'p', p: ['a'] })]) await g.room.webSocketMessage(a, x);
  const n = a.got.length;
  for (let i = 0; i < 200; i++) await g.say(a, { t: 'ping', c: i });
  assert.ok(a.got.length - n < 60);
});

test('השרת: אתר זר נחסם, קודים תקינים, ומרוץ מהיר מפגיש את שניהם', async () => {
  const list = 'https://mechonit-ktana.pages.dev,https://*.mechonit-ktana.pages.dev';
  assert.equal(originAllowed('https://a1.mechonit-ktana.pages.dev', list), true);
  assert.equal(originAllowed('https://mechonit-ktana.pages.dev.evil.com', list), false);
  assert.match(newCode(), CODE_RE);
  assert.equal(cleanName('  דנה\u202e  כהן-לוי-ארוך-מאוד '), 'דנה כהן-לוי-');
  const rooms = new Map();
  const env = { ALLOWED_ORIGINS: list };
  const ns = (map, make) => ({ idFromName: (n) => n, get: (id) => { if (!map.has(id)) map.set(id, make()); return map.get(id); } });
  env.ROOMS = ns(rooms, () => new Room(fakeState(), {}));
  env.LOBBY = ns(new Map(), () => new Lobby(fakeState(), env));
  const post = (path, origin) => worker.fetch(new Request(`https://x${path}`, { method: 'POST', headers: { origin }, body: '{"world":"kids"}' }), env);
  assert.equal((await post('/create', 'https://evil.com')).status, 403);
  const site = 'https://mechonit-ktana.pages.dev';
  const [one, two] = await Promise.all([post('/quick', site), post('/quick', site)]);
  const code = (await one.json()).code;
  assert.equal((await two.json()).code, code);
  assert.notEqual((await (await post('/create', site)).json()).code, code);
});
