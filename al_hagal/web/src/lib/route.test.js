import { describe, expect, it } from 'vitest';
import { parseRoute } from './route.js';

describe('parseRoute', () => {
  it('דף הבית', () => {
    expect(parseRoute('')).toEqual({ name: 'landing' });
    expect(parseRoute('#/')).toEqual({ name: 'landing' });
    expect(parseRoute('#/nope')).toEqual({ name: 'landing' });
  });
  it('מסכים פשוטים', () => {
    expect(parseRoute('#/login').name).toBe('login');
    expect(parseRoute('#/signup').name).toBe('signup');
    expect(parseRoute('#/me/').name).toBe('me');
    expect(parseRoute('#/join').name).toBe('join');
    expect(parseRoute('#/admin').name).toBe('admin');
  });
  it('שיר חדש וקיים', () => {
    expect(parseRoute('#/song/new')).toEqual({ name: 'song', id: '' });
    expect(parseRoute('#/song/abc123')).toEqual({ name: 'song', id: 'abc123' });
    expect(parseRoute('#/song').name).toBe('landing');
  });
  it('החדר האישי וההפסקה', () => {
    expect(parseRoute('#/m/KEY-1_x')).toEqual({ name: 'room', key: 'KEY-1_x' });
    expect(parseRoute('#/m/KEY-1_x/stop')).toEqual({ name: 'stop', key: 'KEY-1_x' });
  });
});
