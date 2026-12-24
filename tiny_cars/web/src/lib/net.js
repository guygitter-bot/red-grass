// החיבור לשרת המרוצים: פתיחת מרוץ, WebSocket שמתחבר מחדש לבד, ושעון משותף
import { VERSION } from '../../../api/model.js';

export const API = (import.meta.env.VITE_API_URL || 'https://tiny-cars-api.guygitter.workers.dev').replace(/\/$/, '');

/** מזהה קבוע לשחקן במכשיר הזה */
export function me() {
  const make = () => ({ id: crypto.randomUUID(), token: crypto.randomUUID() });
  try {
    const old = JSON.parse(localStorage.getItem('tc_player'));
    if (old?.id && old?.token) return old;
    const fresh = make();
    localStorage.setItem('tc_player', JSON.stringify(fresh));
    return fresh;
  } catch {
    return make();
  }
}

export async function newRace(kind, setup) {
  const res = await fetch(`${API}/${kind}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(setup), signal: AbortSignal.timeout(10000) });
  const data = await res.json();
  if (!res.ok || !data.code) throw new Error(data.error || 'תקלה');
  return data.code;
}

// סיבות שאין טעם לנסות שוב אחריהן
const FINAL = { full: 'המרוץ מלא, אפשר עד 4', missing: 'המרוץ הזה כבר לא קיים', version: 'יש גרסה חדשה של המשחק. סגרו אותו ופתחו שוב', bad: 'לא הצלחנו להיכנס למרוץ' };

/** on: { room, pos, use(יריב השתמש במתנה), link(מחובר?), wait(ממתינים שהמרוץ ייגמר), end(סיבה) } */
export function connect(code, who, on) {
  let ws = null;
  let closed = false;
  let tries = 0;
  let timer = 0;
  let beat = 0;
  let best = Infinity;
  let shift = 0; // שעון השרת פחות השעון שלנו
  const player = me();
  const stop = (why) => {
    if (closed) return;
    closed = true;
    clearTimeout(timer);
    clearInterval(beat);
    ws?.close();
    if (why) on.end(why);
  };
  const again = (ms) => {
    clearTimeout(timer);
    if (!closed) timer = setTimeout(open, ms);
  };
  const send = (m) => {
    if (ws?.readyState === 1) ws.send(JSON.stringify(m));
  };
  const hello = () => send({ t: 'hi', ver: VERSION, ...player, ...who });
  function open() {
    const mine = new WebSocket(`${API.replace(/^http/, 'ws')}/ws/${code}`);
    ws = mine;
    let waiting = false;
    mine.onopen = () => {
      hello();
      for (const ms of [0, 250, 600, 1200]) setTimeout(() => send({ t: 'ping', c: performance.now() }), ms);
      clearInterval(beat);
      beat = setInterval(() => send({ t: 'ping', c: performance.now() }), 15000);
    };
    mine.onmessage = (e) => {
      if (mine !== ws || closed) return;
      const m = JSON.parse(e.data);
      if (m.t === 'p') on.pos(m.id, m.p);
      else if (m.t === 'use') on.use(m);
      else if (m.t === 'pong') {
        const trip = performance.now() - m.c;
        if (trip < best) {
          best = trip;
          shift = m.now + trip / 2 - Date.now();
        }
      } else if (m.t === 'room') {
        tries = 0;
        if (best === Infinity) shift = m.now - Date.now();
        on.link(true);
        on.room(m);
      } else if (m.t === 'no') {
        if (FINAL[m.why]) stop(FINAL[m.why]);
        else {
          waiting = true;
          on.wait();
        }
      }
    };
    mine.onclose = (e) => {
      if (mine !== ws || closed) return;
      if (e.code === 4001) return stop('המרוץ נפתח בחלון אחר');
      if (e.code === 4008) return stop(FINAL.full);
      if (!waiting) {
        on.link(false);
        tries += 1;
        if (tries > 8) return stop('אין חיבור למרוץ. בדקו את האינטרנט ונסו שוב');
      }
      again(waiting ? 3000 : Math.min(5000, 400 * 2 ** tries));
    };
  }
  open();
  return {
    code, send, id: player.id,
    now: () => Date.now() + shift,
    /** שינוי שם או צבע בחדר ההמתנה */
    update(next) {
      who = { ...who, ...next };
      hello();
    },
    leave() {
      send({ t: 'bye' });
      stop();
    },
  };
}
