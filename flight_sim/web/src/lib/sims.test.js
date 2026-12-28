import { describe, expect, it } from 'vitest';
import { PARENT, SIMS, pathTo } from './sims.js';

describe('בחירת סימולטור', () => {
  it('מכל סימולטור חוזרים למסך הבחירה', () => {
    for (const s of SIMS) expect(PARENT[s.id]).toBe('sims');
  });
  it('הדרך אל מסך עוברת בכל מה שבאמצע, כדי ש"אחורה" יחזור מסך אחד', () => {
    expect(pathTo('menu', 'sims')).toEqual(['cockpit', 'menu']);
    expect(pathTo('menu', 'cockpit')).toEqual(['menu']);
    expect(pathTo('sea', 'sims')).toEqual(['sea']);
    expect(pathTo('cockpit', 'cockpit')).toEqual([]);
  });
});
