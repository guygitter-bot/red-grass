// אחסון בזיכרון שמתנהג כמו Durable Object – לבדיקות, לשרת המקומי (dev.mjs) ולמערכת לדוגמה שבדפדפן (web/src/demo)
export function fakeStorage() {
  const map = new Map();
  const clone = (v) => (v === undefined ? v : structuredClone(v));
  const s = {
    map,
    alarmAt: null,
    async get(k) { return clone(map.get(k)); },
    async put(k, v) {
      if (typeof k === 'object') {
        if (Object.keys(k).length > 128) throw new Error('too many keys');
        for (const [a, b] of Object.entries(k)) map.set(a, clone(b));
      } else map.set(k, clone(v));
    },
    async delete(k) {
      if ([k].flat().length > 128) throw new Error('too many keys');
      for (const x of [k].flat()) map.delete(x);
    },
    async list({ prefix = '', limit = Infinity, reverse = false, end, startAfter } = {}) {
      let keys = [...map.keys()].filter((x) => x.startsWith(prefix) && (!end || x < end) && (!startAfter || x > startAfter)).sort();
      if (reverse) keys.reverse();
      return new Map(keys.slice(0, limit).map((x) => [x, clone(map.get(x))]));
    },
    async setAlarm(t) { s.alarmAt = t; },
  };
  return s;
}

export function fakeEnv(extra = {}) {
  return { ALLOWED_ORIGINS: 'https://hashairu-pratim.pages.dev,http://localhost:4173,http://localhost:5173', APP_URL: 'https://hashairu-pratim.pages.dev/', ...extra };
}
