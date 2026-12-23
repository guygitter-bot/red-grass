import { test } from 'node:test';
import assert from 'node:assert/strict';
import { esc, kidHtml } from '../public/view.js';

const kid = {
  id: 'abcdefgh1234', name: '<img src=x onerror=alert(1)>', lastSeen: 1,
  summary: {
    words: { attempts: 3, passed: true, attemptsToPass: 2, best: 86, average: 75, last: 86, missed: [{ en: 'cat', times: 2 }] },
    sentences: { attempts: 0, passed: false, attemptsToPass: null, best: null, average: null, last: null, missed: [] },
  },
  rounds: [{ mode: 'words', correct: 30, total: 35, percent: 86, at: 1 }],
};

test('שם לא יכול להכניס קוד לדף', () => {
  const html = kidHtml(kid);
  assert.ok(!html.includes('<img'));
  assert.ok(html.includes(esc(kid.name)));
});

test('הכרטיס מראה מצב, ניסיונות ומילים קשות', () => {
  const html = kidHtml(kid);
  assert.ok(html.includes('עבר 80% אחרי 2 ניסיונות'));
  assert.ok(html.includes('עוד לא שיחק'));
  assert.ok(html.includes('cat'));
  assert.ok(html.includes('30/35'));
});

test('תרגולי המבחן מוצגים רק אחרי ששיחק בהם', () => {
  assert.ok(!kidHtml(kid).includes('מבחן לדוגמה'));
  const played = { ...kid, summary: { ...kid.summary, exam: { attempts: 1, passed: false, attemptsToPass: null, best: 70, average: 70, last: 70, missed: [{ en: 'B→b', times: 1 }] } },
    rounds: [{ mode: 'exam', correct: 22, total: 32, percent: 69, at: 1 }] };
  const html = kidHtml(played);
  assert.ok(html.includes('מבחן לדוגמה'));
  assert.ok(html.includes('B→b'));
});

test('כרטיס הילד סגור, והשם הוא הכפתור שפותח', () => {
  const html = kidHtml(kid);
  assert.ok(html.startsWith('<details class="card kid"'));
  assert.ok(!html.startsWith('<details class="card kid" open'));
  assert.ok(html.indexOf('<summary class="head">') < html.indexOf('<h2>'));
});

import { TESTS } from '../public/view.js';
import { MODES } from '../../api/stats.js';

test('הניהול מציג כל סוג תרגול שהשרת שומר', () => {
  const shown = TESTS.flatMap((t) => t.stages.map(([m]) => m));
  assert.deepEqual([...shown].sort(), [...MODES].sort());
});

test('מבחן 26.12 מופיע רק אחרי ששיחק בו', () => {
  const k = { ...kid, summary: { ...kid.summary } };
  assert.ok(!kidHtml(k).includes('מבחן 26.12'));
  k.summary['j2-qa'] = { attempts: 1, passed: true, attemptsToPass: 1, best: 90, average: 90, last: 90, missed: [] };
  k.rounds = [{ mode: 'j2-qa', correct: 9, total: 10, percent: 90, at: 1 }];
  const html = kidHtml(k);
  assert.ok(html.includes('מבחן 26.12'));
  assert.ok(html.includes('שאלה ותשובה'));
});

test('משימה שהופסקה מוצגת כהופסקה ובלי "null"', () => {
  const html = kidHtml({ ...kid, summary: { ...kid.summary, 'j2-game-words': { attempts: 1, stopped: 1, passed: false, attemptsToPass: null, best: null, average: 50, last: 50, missed: [] } },
    rounds: [{ mode: 'j2-game-words', correct: 1, total: 2, planned: 10, stopped: true, percent: 50, at: 1 }] });
  assert.ok(html.includes('מונית המילים') && html.includes('הופסק, מתוך 10') && !html.includes('null'));
});
