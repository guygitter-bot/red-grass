import { describe, expect, it } from 'vitest';
import { checkFile, fmtSize } from './upload.js';

const f = (name, size) => ({ name, size });

describe('checkFile', () => {
  it('שיר תקין', () => {
    expect(checkFile('audio', f('a.MP3', 5e6))).toBe('');
    expect(checkFile('audio', f('a.flac', 5e6))).toBe('');
  });
  it('שיר גדול מדי / סוג לא נתמך / ריק', () => {
    expect(checkFile('audio', f('a.mp3', 61 * 1024 * 1024))).toMatch('60MB');
    expect(checkFile('audio', f('a.ogg', 100))).toMatch('MP3');
    expect(checkFile('audio', f('a.mp3', 0))).toMatch('ריק');
  });
  it('עטיפה', () => {
    expect(checkFile('cover', f('c.jpg', 1e6))).toBe('');
    expect(checkFile('cover', f('c.png', 7 * 1024 * 1024))).toMatch('6MB');
    expect(checkFile('cover', f('c.gif', 100))).toMatch('JPG');
  });
  it('גודל לתצוגה', () => {
    expect(fmtSize(2 * 1048576)).toBe('2.0MB');
    expect(fmtSize(2048)).toBe('2KB');
  });
});
