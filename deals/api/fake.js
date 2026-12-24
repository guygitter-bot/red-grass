// אחסון מדומה של Durable Object (לבדיקות ולשרת המקומי dev.mjs)
import { Site } from './site.js';

export class MemoryStorage {
  constructor() {
    this.map = new Map();
  }
  async get(key) {
    if (Array.isArray(key)) return new Map(key.filter((k) => this.map.has(k)).map((k) => [k, structuredClone(this.map.get(k))]));
    const v = this.map.get(key);
    return v === undefined ? undefined : structuredClone(v);
  }
  async put(key, value) {
    if (typeof key === 'object' && Object.keys(key).length > 128) throw new Error('too many keys in one put');
    if (typeof key === 'object') for (const [k, v] of Object.entries(key)) this.map.set(k, structuredClone(v));
    else this.map.set(key, structuredClone(value));
  }
  async delete(key) {
    for (const k of [].concat(key)) this.map.delete(k);
  }
  async list({ prefix = '' } = {}) {
    return new Map([...this.map].filter(([k]) => k.startsWith(prefix)).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => [k, structuredClone(v)]));
  }
}

export function fakeNamespace(env) {
  const storage = new MemoryStorage();
  let obj = null;
  return { storage, idFromName: (n) => n, get: () => (obj ||= new Site({ storage }, env)) };
}
