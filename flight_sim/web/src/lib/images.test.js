import { describe, it, expect } from 'vitest';
import { existsSync } from 'node:fs';
import { PLANES } from './planes.js';
import { STARTS } from './places.js';
import { MISSIONS } from './missions.js';
import { SIMS } from './sims.js';

describe('תמונות מסך הבית', () => {
  it('לכל סימולטור, מטוס, משימה ומקום יש תמונה', () => {
    const names = [...SIMS.map((s) => s.img), 'cockpit-wide', 'cockpit-tall', ...PLANES.flatMap((p) => [p.id, `${p.id}-wide`, `${p.id}-tall`]), ...MISSIONS.map((m) => `m-${m.id}`), ...STARTS.map((p) => `p-${p.id}`)];
    expect(names.filter((n) => !existsSync(new URL(`../../public/img/${n}.webp`, import.meta.url)))).toEqual([]);
  });
});
