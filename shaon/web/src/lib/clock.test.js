import { describe, it, expect } from 'vitest';
import { csvText, dayKey, estimatedPay, fmtDecimal, fmtHM, markedDays, mailtoUrl, monthDays, monthLabel, safeDay, safeEmployee, shiftMonth, summaryText, todayStr, toMin, totals, waNumber, whatsappUrl, workMinutes } from './clock';

const emp = { id: 'e1', name: 'דנה', phone: '050-1234567', email: 'd@x.co', rate: 40 };
const days = {
  'e1|2026-12-03': { t: 'work', s: '08:00', e: '16:30' },
  'e1|2026-12-04': { t: 'work', s: '22:00', e: '06:00' },
  'e1|2026-12-07': { t: 'vac' },
  'e1|2026-12-08': { t: 'sick' },
  'e1|2026-12-09': { t: 'work', s: '09:00', e: '' },
  'e1|2026-12-10': { t: '', n: 'איחרה בגלל גשם' },
  'e1|2026-12-11': { t: 'work', s: '08:00', e: '12:00', n: 'חצי יום' },
  'e2|2026-12-03': { t: 'work', s: '08:00', e: '10:00' },
};

describe('clock', () => {
  it('מחשב דקות, כולל משמרת לילה', () => {
    expect(toMin('08:30')).toBe(510);
    expect(toMin('8:30')).toBe(null);
    expect(workMinutes('08:00', '16:30')).toBe(510);
    expect(workMinutes('22:00', '06:00')).toBe(480);
    expect(workMinutes('08:00', '08:00')).toBe(1440);
    expect(workMinutes('08:00', '')).toBe(null);
  });
  it('מעצב שעות', () => {
    expect(fmtHM(510)).toBe('8:30');
    expect(fmtHM(65)).toBe('1:05');
    expect(fmtHM(0)).toBe('0:00');
    expect(fmtDecimal(510)).toBe('8.50');
  });
  it('ימי החודש והיום בשבוע', () => {
    const d = monthDays('2026-12');
    expect(d.length).toBe(31);
    expect(d[0]).toEqual({ date: '2026-12-01', n: 1, wd: 2 }); // יום שלישי
    expect(monthDays('2028-02').length).toBe(29);
    expect(monthDays('2026-12')[3].wd).toBe(5); // 4.12.2026 – שישי
  });
  it('מעבר בין חודשים', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(shiftMonth('2026-05', 0)).toBe('2026-05');
    expect(monthLabel('2026-12')).toBe('דצמבר 2026');
    expect(todayStr(new Date(2026, 0, 5))).toBe('2026-01-05');
  });
  it('סיכום חודשי לעובד אחד בלבד', () => {
    expect(totals('e1', days, '2026-12')).toEqual({ minutes: 1230, work: 4, vac: 1, sick: 1 });
    expect(totals('e2', days, '2026-12').minutes).toBe(120);
    expect(totals('e1', days, '2027-01')).toEqual({ minutes: 0, work: 0, vac: 0, sick: 0 });
    expect(estimatedPay(990, 40)).toBeCloseTo(660);
    expect(estimatedPay(990, null)).toBe(null);
  });
  it('ברירות מחדל לנתונים ישנים', () => {
    expect(safeDay(null)).toBe(null);
    expect(safeDay({ t: 'x' })).toBe(null);
    expect(safeDay({ t: 'vac', s: '08:00' })).toEqual({ t: 'vac', s: '', e: '', n: '' });
    expect(safeDay({ t: 'work', s: 'bad', e: '10:00' })).toEqual({ t: 'work', s: '', e: '10:00', n: '' });
    expect(safeDay({ t: '', n: 'הערה' })).toEqual({ t: '', s: '', e: '', n: 'הערה' });
    expect(safeDay({ t: '', n: 'x'.repeat(300) }).n.length).toBe(200);
    expect(safeEmployee({ id: 'a', name: 'x' })).toEqual({ id: 'a', name: 'x', phone: '', email: '', rate: null, order: 0, active: true });
    expect(safeEmployee({ rate: '45' }).rate).toBe(45);
    expect(safeEmployee({ rate: -1 }).rate).toBe(null);
    expect(safeEmployee(null).active).toBe(true);
  });
  it('הימים המסומנים בסדר', () => {
    expect(markedDays('e1', days, '2026-12').map((d) => d.n)).toEqual([3, 4, 7, 8, 9, 10, 11]);
  });
  it('טקסט הסיכום', () => {
    const t = summaryText(emp, days, '2026-12');
    expect(t).toContain('שלום דנה,');
    expect(t).toContain('דצמבר 2026');
    expect(t).toContain('03/12 (חמישי): 08:00–16:30 = 8:30');
    expect(t).toContain('04/12 (שישי): 22:00–06:00 = 8:00');
    expect(t).toContain('07/12 (שני): חופש');
    expect(t).toContain('08/12 (שלישי): מחלה');
    expect(t).toContain('09/12 (רביעי): עבודה (שעות לא מולאו)');
    expect(t).toContain('סה״כ שעות: 20:30 (20.50)');
    expect(t).toContain('ימי עבודה: 4 | חופש: 1 | מחלה: 1');
    expect(t).toContain('שכר משוער');
    expect(summaryText({ ...emp, rate: null }, days, '2026-12')).not.toContain('שכר');
    expect(t).toContain('10/12 (חמישי): איחרה בגלל גשם');
    expect(t).toContain('11/12 (שישי): 08:00–12:00 = 4:00 – חצי יום');
    expect(summaryText(emp, {}, '2026-12')).toContain('לא סומנו ימים');
  });
  it('CSV עם BOM וכותרות בעברית', () => {
    const c = csvText(emp, days, '2026-12');
    expect(c.charCodeAt(0)).toBe(0xfeff);
    expect(c).toContain('"תאריך","יום","סוג","התחלה","סיום","שעות","שעות (עשרוני)","הערות"');
    expect(c).toContain('"03/12/2026","חמישי","עבודה","08:00","16:30","8:30","8.50",""');
    expect(c).toContain('"סה״כ"');
    expect(c).toContain('"820.00"');
    expect(c).toContain('"שעות (עשרוני)","הערות"');
    expect(c).toContain('"11/12/2026","שישי","עבודה","08:00","12:00","4:00","4.00","חצי יום"');
    expect(c).toContain('"10/12/2026","חמישי","","","","","","איחרה בגלל גשם"');
  });
  it('קישורי וואטסאפ ומייל', () => {
    expect(waNumber('050-1234567')).toBe('972501234567');
    expect(waNumber('+972 52 765 4321')).toBe('972527654321');
    expect(waNumber('')).toBe('');
    expect(whatsappUrl('0501234567', 'היי')).toBe(`https://wa.me/972501234567?text=${encodeURIComponent('היי')}`);
    expect(whatsappUrl('', 'x')).toMatch(/^https:\/\/wa\.me\/\?text=/);
    expect(mailtoUrl('a@b.co', 'נושא', 'גוף')).toBe(`mailto:a@b.co?subject=${encodeURIComponent('נושא')}&body=${encodeURIComponent('גוף')}`);
    expect(dayKey('e1', '2026-12-03')).toBe('e1|2026-12-03');
  });
});
