// הכרטיס החודשי של עובד: שורה לכל יום – סוג, ושעת התחלה וסיום ליום עבודה
import { MAX_NOTE, TYPE_LABEL, WEEKDAYS, dayKey, dayMinutes, fmtHM, monthDays, safeDay, todayStr } from '../lib/clock';

function DayRow({ emp, d, value, today, onChange }) {
  const day = safeDay(value);
  const weekend = d.wd === 5 || d.wd === 6;
  const mins = day ? dayMinutes(day) : 0;
  const set = (patch) => onChange(d.date, { ...(day || { t: '', s: '', e: '', n: '' }), ...patch });
  const type = day?.t || '';
  const note = day?.n || '';
  // בחירת סוג: "—" משאיר את ההערה (אם יש), ויום עבודה שומר את השעות שכבר הוזנו
  const pick = (t) => set({ t, s: t === 'work' ? day?.s || '' : '', e: t === 'work' ? day?.e || '' : '' });
  return (
    <li className={`day-row grid grid-cols-[3.6rem_1fr] items-center gap-x-2 gap-y-1.5 px-3 py-2 lg:grid-cols-[4.4rem_9rem_1fr] ${weekend ? 'weekend' : ''} ${today ? 'today' : ''}`} data-date={d.date}>
      <div className="leading-tight">
        <div className="num text-lg font-extrabold">{d.n}</div>
        <div className="text-xs text-muted">{today ? 'היום' : WEEKDAYS[d.wd]}</div>
      </div>
      <select aria-label={`סוג יום ${d.n}`} value={type} onChange={(e) => pick(e.target.value)} className="field w-full text-sm lg:col-start-2">
        <option value="">—</option>
        {Object.entries(TYPE_LABEL).map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </select>
      <div className="col-span-2 flex flex-wrap items-center gap-2 lg:col-span-1 lg:col-start-3">
        {type === 'work' && (
          <div className="flex w-full items-center gap-2 lg:w-auto">
            <input type="time" aria-label={`התחלה ${d.n}`} value={day.s} onChange={(e) => set({ s: e.target.value })} dir="ltr" className="field num w-28 flex-1 text-base lg:flex-none" />
            <span className="text-muted">–</span>
            <input type="time" aria-label={`סיום ${d.n}`} value={day.e} onChange={(e) => set({ e: e.target.value })} dir="ltr" className="field num w-28 flex-1 text-base lg:flex-none" />
            <span className="num w-14 text-end text-sm font-bold text-stamp">{day.s && day.e ? fmtHM(mins) : ''}</span>
          </div>
        )}
        <input aria-label={`הערה ${d.n}`} value={note} onChange={(e) => set({ n: e.target.value })} maxLength={MAX_NOTE} placeholder="הערה" className="field w-full min-w-0 text-sm lg:w-auto lg:flex-1" />
      </div>
    </li>
  );
}

export default function MonthCard({ emp, month, days, onChange }) {
  const today = todayStr();
  return (
    <section className="punch">
      <ul className="punch-body">
        {monthDays(month).map((d) => (
          <DayRow key={d.date} emp={emp} d={d} value={days[dayKey(emp.id, d.date)]} today={d.date === today} onChange={(date, v) => onChange(emp.id, date, v)} />
        ))}
      </ul>
    </section>
  );
}
