import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildJ2, J2_MODES, J2_TITLES, J2_WORDS, J2_PIC_WORDS, DIGRAPHS, DIGRAPH_WORDS, J2_READINGS, J2_SENTENCES, J2_PIC_SENTENCES, J2_LINKS } from '../public/jet2.js';
import { saidWord } from '../public/match.js';

test('מבחן 26.12: בכל סוג שאלה התשובה הנכונה בין התשובות, בלי כפילויות', () => {
  for (const mode of J2_MODES) {
    for (let round = 0; round < 5; round++) {
      const qs = buildJ2(mode);
      assert.ok(qs.length > 0, mode);
      for (const q of qs) {
        assert.ok(q.options.includes(q.answer), `${mode}: ${q.key}`);
        assert.equal(new Set(q.options).size, q.options.length, `${mode}: ${q.key}`);
        assert.ok(q.options.length >= 3 && q.options.length <= 5, mode);
        assert.ok(q.key.length <= 60, q.key);
      }
    }
  }
});

test('כל סוג תרגול עם שם', () => {
  for (const m of J2_MODES) assert.ok(J2_TITLES[m], m);
  assert.ok(J2_MODES.every((m) => m.startsWith('j2-')));
});

test('30 המילים מהטבלה, בלי כפילויות, ותמונה לכל מילה שבמחסן', () => {
  assert.equal(J2_WORDS.length, 30);
  assert.equal(new Set(J2_WORDS.map((w) => w.en)).size, 30);
  assert.equal(new Set(J2_WORDS.map((w) => w.he)).size, 30);
  for (const w of J2_PIC_WORDS) assert.ok(w.pic, w.en);
  assert.ok(J2_PIC_WORDS.length >= 15);
});

test('Sh/Ph/Ch/Th: בכל מילה בדיוק צירוף אחד, והוא הנכון', () => {
  for (const w of DIGRAPH_WORDS) {
    const found = DIGRAPHS.filter((d) => w.en.includes(d));
    assert.deepEqual(found, [w.d], w.en);
  }
  for (const d of DIGRAPHS) assert.ok(DIGRAPH_WORDS.filter((w) => w.d === d).length >= 4, d);
});

test('טקסט קצר: כל תשובה נכונה מופיעה בטקסט', () => {
  for (const r of J2_READINGS) {
    for (const x of r.questions) {
      assert.ok(r.text.toLowerCase().includes(x.options[0].toLowerCase().replace(/^a /, '')), `${x.q} → ${x.options[0]}`);
      assert.equal(new Set(x.options).size, x.options.length);
    }
  }
});

test('תרגום ומשפט-תמונה: בלי כפילויות', () => {
  assert.equal(new Set(J2_SENTENCES.map((s) => s.he)).size, J2_SENTENCES.length);
  assert.equal(new Set(J2_PIC_SENTENCES.map((s) => s.pic.join(''))).size, J2_PIC_SENTENCES.length);
});

test('מבחן לדוגמה: כל הסעיפים לפי הסדר', () => {
  const qs = buildJ2('j2-exam');
  assert.equal(qs.length, 28);
  assert.deepEqual([...new Set(qs.map((q) => q.section))], ['j2-digraph', 'j2-words', 'j2-bank', 'j2-picsent', 'j2-qa', 'j2-translate', 'j2-reading']);
});

test('מיקרופון: ביטויים עם כמה מילים וסימן שאלה', () => {
  const find = (en) => J2_WORDS.find((w) => w.en === en);
  assert.ok(saidWord(['how old are you'], find('How old are you?')));
  assert.ok(saidWord(['How old are you?'], find('How old are you?')));
  assert.ok(saidWord(['I live in'], find('I live in')));
  assert.ok(saidWord(['pencil case'], find('pencil case')));
  assert.ok(saidWord(['meat'], find('meet')));
  assert.ok(!saidWord(['pencil'], find('pencil case')));
});

test('קישורים למשחקים', () => {
  assert.equal(J2_LINKS.length, 4);
  for (const u of J2_LINKS) assert.ok(u.startsWith('https://wordwall.net/'));
});
