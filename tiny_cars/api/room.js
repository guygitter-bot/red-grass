// מרוץ אחד (Durable Object לכל קוד), עד 4 מכוניות, דרך WebSocket.
//
// אחסון: room -> { code, open, hostId, phase, world, level, seed, startAt, autoAt, endAt, touched,
//                  players: [{ id, token, name, color, trail, ready, ms, coins, s, out, wins, stars, next }],
//                  cup, order, round, over }
//   open  = מרוץ מהיר (מתחיל לבד כשיש שניים); אחרת מרוץ של חברים, ומי שפתח מתחיל
//   phase = lobby (מחכים) | loading (כולם טוענים את המסלול) | race | result
//   cup   = כמה מרוצים באליפות (0 = מרוץ אחד); order = העולמות לפי הסדר; round = איזה מרוץ עכשיו; over = האליפות נגמרה
//   wins / stars = ניצחונות וכוכבים שנאספו באליפות; next = מוכן למרוץ הבא
//   ms    = זמן הסיום; s = כמה רחוק הגיע (למי שלא סיים); out = עזב באמצע
// מקום המכוניות בזמן המרוץ עובר מיד לאחרים ולא נשמר – רק שינויים אמיתיים נכתבים.
// כל לקוח מחשב את המכונית של עצמו; השרת קובע מתי מתחילים, מי סיים ומתי נגמר.
import { cleanName, COLOR_IDS, CUPS, LEVELS, MAX_PLAYERS, NICKS, RUDE, SEEDS, TRAIL_IDS, VERSION, WORLD_IDS } from './model.js';

export const LOAD_MS = 25000; // כמה מחכים למי שטוען לאט
export const COUNT_MS = 4000; // ספירה לאחור
export const AUTO_MS = 12000; // מרוץ מהיר: כמה מחכים לעוד שחקנים אחרי שיש שניים
export const AUTO_FULL_MS = 4000;
export const AFTER_FIRST_MS = 45000; // כמה זמן יש לאחרים אחרי שהראשון סיים
export const NEXT_MS = 20000; // באליפות: כמה מחכים בין מרוץ למרוץ
export const BACK_MS = 60000; // נשאר רק אחד: כמה מחכים שמישהו יחזור לפני שהאליפות נגמרת
const USE_GAP_MS = 700; // בין מתנה למתנה
export const MAX_RACE_MS = 5 * 60000;
export const MIN_RACE_MS = 20000; // מהר מזה אי אפשר
const KEEP_MS = 6 * 3600000;
const MAX_MSG = 400;
const MAX_RATE = 40; // הודעות בשנייה לחיבור
const ID_RE = /^[\w-]{8,40}$/;
const num = (v, lo, hi) => (Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : 0);

export class Room {
  constructor(state, env = {}) {
    this.state = state;
    this.now = env.NOW || (() => Date.now());
    this.random = env.RANDOM || Math.random;
    this.rate = new Map();
    this.used = new Map();
    this.room = null;
    state.blockConcurrencyWhile(async () => {
      this.room = (await state.storage.get('room')) || null;
    });
  }

  async fetch(request) {
    const path = new URL(request.url).pathname;
    if (path === '/make') {
      if (this.room) return Response.json({ error: 'taken' }, { status: 409 });
      const b = await request.json();
      this.room = {
        code: b.code, open: Boolean(b.open), hostId: null, phase: 'lobby', seed: 0, startAt: 0, autoAt: 0, endAt: 0, players: [],
        cup: 0, order: [], round: 0, over: false,
        world: WORLD_IDS.includes(b.world) ? b.world : WORLD_IDS[0],
        level: Number.isInteger(b.level) ? num(b.level, 0, LEVELS - 1) : 0,
      };
      await this.save();
      return Response.json({ code: b.code });
    }
    // האם אפשר להצטרף עכשיו (לשאלה של המרוץ המהיר)
    if (path === '/open') {
      const r = this.room;
      return Response.json({ ok: Boolean(r && r.phase === 'lobby' && this.sockets().length < MAX_PLAYERS && r.players.length < MAX_PLAYERS) });
    }
    if (request.headers.get('upgrade') !== 'websocket') return new Response('websocket only', { status: 426 });
    const [client, server] = Object.values(new WebSocketPair());
    this.state.acceptWebSocket(server);
    if (this.state.getWebSockets().length > MAX_PLAYERS * 4) server.close(4008, 'full');
    return new Response(null, { status: 101, webSocket: client });
  }

  /** חיבורים של שחקנים שנכנסו */
  sockets() {
    return this.state.getWebSockets().filter((w) => w.deserializeAttachment()?.id);
  }
  online(id) {
    return this.sockets().some((w) => w.deserializeAttachment().id === id);
  }
  send(ws, data) {
    try {
      ws.send(JSON.stringify(data));
    } catch {
      // החיבור כבר נסגר
    }
  }
  view(id) {
    const { players, ...room } = this.room;
    const on = players.filter((p) => this.online(p.id));
    const host = on.some((p) => p.id === room.hostId) ? room.hostId : on[0]?.id;
    return {
      t: 'room', ...room, hostId: host, you: id, now: this.now(),
      players: players.map(({ token, ...p }) => ({ ...p, on: on.some((o) => o.id === p.id) })),
    };
  }
  async share() {
    for (const w of this.sockets()) this.send(w, this.view(w.deserializeAttachment().id));
    await this.save();
  }
  /** שמירה + קביעת השעון המעורר הבא */
  async save() {
    const r = this.room;
    r.touched = this.now();
    await this.state.storage.put('room', r);
    const next = { lobby: r.autoAt, loading: r.endAt, race: r.endAt, result: r.autoAt }[r.phase];
    await this.state.storage.setAlarm(next || r.touched + KEEP_MS);
  }

  async webSocketMessage(ws, raw) {
    const sec = Math.floor(this.now() / 1000);
    const seen = this.rate.get(ws);
    const count = seen?.sec === sec ? seen.n + 1 : 1;
    this.rate.set(ws, { sec, n: count });
    if (typeof raw !== 'string' || raw.length > MAX_MSG || count > MAX_RATE) return;
    let m;
    try {
      m = JSON.parse(raw);
    } catch {
      return;
    }
    if (!m || typeof m !== 'object') return;
    const id = ws.deserializeAttachment()?.id;
    if (m.t === 'ping') return this.send(ws, { t: 'pong', c: m.c, now: this.now() });
    if (m.t === 'hi') return this.hello(ws, m);
    const r = this.room;
    const me = r?.players.find((p) => p.id === id);
    if (!me) return;

    // מקום המכונית: [s, d, y, v, מהירות הצידה, נפל?, השפעות]. ממשיך גם אחרי קו הסיום, עד שהמכונית נעצרת
    if (m.t === 'p') {
      if (r.phase !== 'race' || !Array.isArray(m.p) || m.p.length !== 7 || !m.p.every(Number.isFinite)) return;
      if (!me.ms) me.s = num(m.p[0], 0, 5000);
      const out = JSON.stringify({ t: 'p', id, p: m.p });
      for (const w of this.sockets()) {
        if (w === ws) continue;
        try {
          w.send(out);
        } catch {
          // החיבור כבר נסגר
        }
      }
      return;
    }
    // מתנה שפועלת על יריבים: ברק ודיו על מי שלפניי (ואם אני ראשון – על כולם), קליפה נשארת על המסלול
    if (m.t === 'use') {
      if (r.phase !== 'race' || !RUDE.includes(m.k) || this.now() < r.startAt || this.now() - (this.used.get(id) || 0) < USE_GAP_MS) return;
      this.used.set(id, this.now());
      const others = r.players.filter((p) => p !== me && !p.ms && !p.out);
      const ahead = others.filter((p) => p.s > me.s);
      const to = (m.k === 'peel' || !ahead.length ? others : ahead).map((p) => p.id);
      const out = { t: 'use', id, k: m.k, to, s: num(m.s, 0, 5000), d: num(m.d, -3, 3) };
      for (const w of this.sockets()) this.send(w, out);
      return;
    }
    const host = this.view(id).hostId === id;
    if (m.t === 'set' && host && !r.open && r.phase === 'lobby') {
      if (WORLD_IDS.includes(m.world)) r.world = m.world;
      if (Number.isInteger(m.level) && m.level >= 0 && m.level < LEVELS) r.level = m.level;
      if (CUPS.includes(m.cup)) r.cup = m.cup;
      await this.share();
    } else if (m.t === 'start' && host && !r.open && r.phase === 'lobby' && this.sockets().length >= 2) {
      if (r.cup) this.openCup();
      await this.begin();
    } else if (m.t === 'ready' && ['loading', 'race'].includes(r.phase) && m.seed === r.seed) {
      if (me.ready) return;
      me.ready = true;
      await this.maybeGo();
      await this.share();
    } else if (m.t === 'fin' && r.phase === 'race' && !me.ms) {
      const real = this.now() - r.startAt;
      if (real < MIN_RACE_MS) return;
      // הזמן נמדד אצל השחקן, אבל לא יכול להיות רחוק ממה שהשרת ראה
      me.ms = Math.round(num(m.ms, real - 1500, real)) || real;
      me.coins = Math.round(num(m.coins, 0, 500));
      if (r.players.filter((p) => p.ms).length === 1) r.endAt = Math.min(r.endAt, this.now() + AFTER_FIRST_MS);
      this.maybeEnd();
      await this.share();
    } else if (m.t === 'again' && this.between()) {
      me.next = true;
      if (!await this.maybeNext()) await this.share();
    } else if (m.t === 'again' && r.phase === 'result') {
      this.toLobby();
      await this.share();
    } else if (m.t === 'bye') {
      ws.close(1000, 'bye');
      await this.left(ws, true);
    }
  }

  async hello(ws, m) {
    const no = (code, why) => {
      this.send(ws, { t: 'no', why });
      ws.close(code, why);
    };
    const r = this.room;
    if (!r) return no(4004, 'missing');
    if (m.ver !== VERSION) return no(4010, 'version');
    if (!ID_RE.test(m.id || '') || !ID_RE.test(m.token || '')) return no(4000, 'bad');
    let me = r.players.find((p) => p.id === m.id);
    if (me && me.token !== m.token) return no(4003, 'bad');
    if (!me) {
      if (r.phase !== 'lobby') {
        // מי שמגיע באמצע מחכה בחוץ
        return no(4009, r.phase === 'result' && r.players.length < MAX_PLAYERS ? 'soon' : 'busy');
      }
      if (r.players.length >= MAX_PLAYERS) r.players = r.players.filter((p) => this.online(p.id));
      if (r.players.length >= MAX_PLAYERS) return no(4008, 'full');
      me = { id: m.id, token: m.token, name: '', color: '', ready: false, ms: 0, coins: 0, s: 0, out: false, wins: 0, stars: 0, next: false };
      r.players.push(me);
      r.hostId ||= me.id;
    }
    // אותו שחקן התחבר שוב (רשת שנפלה): החיבור הישן נסגר
    for (const w of this.sockets()) {
      if (w !== ws && w.deserializeAttachment().id === m.id) {
        w.serializeAttachment(null);
        w.close(4001, 'replaced');
      }
    }
    ws.serializeAttachment({ id: m.id });
    me.out = false;
    me.trail = TRAIL_IDS.includes(m.trail) ? m.trail : TRAIL_IDS[0];
    const others = r.players.filter((p) => p !== me);
    if (r.phase === 'lobby') {
      const free = (c) => COLOR_IDS.includes(c) && !others.some((p) => p.color === c);
      me.color = [m.color, me.color, ...COLOR_IDS].find(free);
      if (r.open) {
        me.name = NICKS.includes(me.name) ? me.name : this.nick(others);
      } else me.name = cleanName(m.name) || `נהג ${r.players.indexOf(me) + 1}`;
      this.plan();
    }
    await this.share();
  }
  nick(others) {
    const free = NICKS.filter((n) => !others.some((p) => p.name === n));
    return free[Math.floor(this.random() * free.length)];
  }

  /** מרוץ מהיר: מתי מתחילים לבד */
  plan() {
    const r = this.room;
    if (!r.open || r.phase !== 'lobby') return;
    const n = this.sockets().length;
    if (n < 2) r.autoAt = 0;
    else if (n >= MAX_PLAYERS) r.autoAt = Math.min(r.autoAt || Infinity, this.now() + AUTO_FULL_MS);
    else r.autoAt ||= this.now() + AUTO_MS;
  }
  openCup() {
    const r = this.room;
    // מתחילים בעולם שנבחר, ואחריו השאר בסדר מקרי
    const rest = WORLD_IDS.filter((w) => w !== r.world).map((w) => [this.random(), w]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
    Object.assign(r, { order: [r.world, ...rest].slice(0, r.cup), round: 0, over: false });
    for (const p of r.players) Object.assign(p, { wins: 0, stars: 0 });
  }
  /** באמצע אליפות, בין מרוץ למרוץ */
  between() {
    const r = this.room;
    return r.phase === 'result' && r.cup > 0 && !r.over;
  }
  /** כולם מוכנים (או שהזמן נגמר) – למרוץ הבא. נשאר רק אחד? האליפות נגמרת */
  async maybeNext(force = false) {
    const r = this.room;
    if (!this.between()) return false;
    const here = r.players.filter((p) => this.online(p.id));
    if (here.length < 2 && force && !r.waited) {
      Object.assign(r, { waited: true, autoAt: this.now() + BACK_MS });
      await this.share();
      return true;
    }
    if (here.length < 2 && force) {
      Object.assign(r, { over: true, autoAt: 0 });
      await this.share();
      return true;
    }
    if (here.length < 2 || (!force && !here.every((p) => p.next))) return false;
    r.round += 1;
    r.world = r.order[r.round];
    r.players.reverse(); // מי שסיים אחרון יוצא מהשורה הראשונה
    await this.begin();
    return true;
  }
  async begin() {
    const r = this.room;
    // באליפות מי שהתנתק נשאר ברשימה עם הניצחונות שלו, ויכול לחזור
    if (!r.cup) r.players = r.players.filter((p) => this.online(p.id));
    this.used.clear();
    Object.assign(r, { phase: 'loading', waited: false, autoAt: 0, startAt: 0, endAt: this.now() + LOAD_MS });
    // מסלול אחר מהפעם הקודמת
    r.seed = 1 + ((r.seed + Math.floor(this.random() * (SEEDS - 1))) % SEEDS);
    for (const p of r.players) Object.assign(p, { ready: false, ms: 0, coins: 0, s: 0, out: !this.online(p.id), next: false });
    await this.share();
  }
  async maybeGo(force = false) {
    const r = this.room;
    if (r.phase !== 'loading') return;
    const here = r.players.filter((p) => !p.out);
    if (!force && !here.every((p) => p.ready)) return;
    r.phase = 'race';
    r.startAt = this.now() + COUNT_MS;
    r.endAt = r.startAt + MAX_RACE_MS;
  }
  maybeEnd() {
    const r = this.room;
    if (r.phase === 'race' && r.players.every((p) => p.ms || p.out)) this.end();
  }
  end() {
    const r = this.room;
    r.phase = 'result';
    r.endAt = 0;
    // מי שסיים לפי הזמן, ואחריו השאר לפי כמה רחוק הגיעו
    r.players.sort((a, b) => (a.ms || Infinity) - (b.ms || Infinity) || b.s - a.s || 0);
    if (!r.cup) return;
    for (const p of r.players) p.stars += p.coins;
    if (r.players[0].ms) r.players[0].wins += 1;
    r.over = r.round + 1 >= r.order.length;
    r.autoAt = r.over ? 0 : this.now() + NEXT_MS;
  }
  toLobby() {
    const r = this.room;
    Object.assign(r, { phase: 'lobby', round: 0, over: false, order: [] });
    r.players = r.players.filter((p) => this.online(p.id));
    if (r.open) r.world = WORLD_IDS[(WORLD_IDS.indexOf(r.world) + 1) % WORLD_IDS.length];
    r.autoAt = 0;
    this.plan();
  }

  async alarm() {
    const r = this.room;
    if (!r) return;
    const t = this.now();
    if (r.phase === 'lobby' && r.autoAt && t >= r.autoAt - 50) {
      if (this.sockets().length >= 2) return this.begin();
      r.autoAt = 0;
      return this.share();
    }
    if (r.phase === 'loading' && t >= r.endAt - 50) {
      // מי שעוד לא סיים לטעון יצטרף באיחור
      await this.maybeGo(true);
      return this.share();
    }
    if (this.between() && t >= r.autoAt - 50) {
      await this.maybeNext(true);
      return;
    }
    if (r.phase === 'race' && t >= r.endAt - 50) {
      this.end();
      return this.share();
    }
    if (t - r.touched >= KEEP_MS - 1000) {
      for (const w of this.state.getWebSockets()) w.close(1000, 'old');
      this.room = null;
      return this.state.storage.deleteAll();
    }
    return this.save();
  }

  async webSocketClose(ws) {
    await this.left(ws);
  }
  async webSocketError(ws) {
    await this.left(ws);
  }
  /** gone = יצא בכוונה. אחרת אולי רק הרשת נפלה, והוא יכול לחזור לאותו מקום */
  async left(ws, gone = false) {
    this.rate.delete(ws);
    const id = ws.deserializeAttachment()?.id;
    if (!id || !this.room) return;
    ws.serializeAttachment(null);
    const r = this.room;
    const me = r.players.find((p) => p.id === id);
    if (!me) return;
    if (r.phase === 'lobby') {
      if (gone || r.open) r.players = r.players.filter((p) => p !== me);
      if (!this.sockets().length || this.sockets().length < 2) r.autoAt = 0;
    } else if (gone || r.phase === 'loading') me.out = true;
    if (r.phase === 'loading') await this.maybeGo();
    // כל מי שנשאר סיים, או שכולם התנתקו
    if (r.phase === 'race' && r.players.every((p) => p.ms || p.out || !this.online(p.id))) this.end();
    if (await this.maybeNext()) return;
    await this.share();
  }
}

/** המרוץ המהיר: מחזיר את הקוד של המרוץ שפתוח עכשיו, או פותח חדש */
export class Lobby {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    this.queue = Promise.resolve();
  }
  fetch(request) {
    const job = this.queue.then(() => this.find(request));
    this.queue = job.catch(() => {});
    return job;
  }
  async find(request) {
    const { code: fresh, world, level } = await request.json();
    const ask = (code, path, body) => this.env.ROOMS.get(this.env.ROOMS.idFromName(code))
      .fetch(new Request(`https://room${path}`, { method: 'POST', body: JSON.stringify(body || {}) })).then((r) => r.json());
    const code = await this.state.storage.get('code');
    if (code && (await ask(code, '/open')).ok) return Response.json({ code });
    await ask(fresh, '/make', { code: fresh, open: true, world, level });
    await this.state.storage.put('code', fresh);
    return Response.json({ code: fresh });
  }
}
