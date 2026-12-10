// הכרטיס החודשי של עובד: שורה קומפקטית לכל יום – סוג (שלושה צ'יפים), שעות ליום עבודה והערה
import { useState } from 'react';
import Icon from './Icon';
import { MAX_NOTE, TYPE_LABEL, WEEKDAYS, dayKey, dayMinutes, fmtHM, monthDays, safeDay, todayStr } from '../lib/clock';

function DayRow({ d, value, today, onChange }) {
  const day = safeDay(value);
  const weekend = d.wd === 5 || d.wd === 6;
  const mins = day ? dayMinutes(day) : 0;
  const type = day?.t || '';
  const note = day?.n || '';
  const [noteOpen, setNoteOpen] = useState(false);
  const set = (patch) => onChange(d.date, { ...(day || { t: '', s: '', e: '', n: '' }), ...patch });
  // בחירת סוג: לחיצה על הנבחר מנקה אותו (ההערה נשארת), ויום עבודה שומר את השעות שכבר הוזנו
  const pick = (t) => {
    const next = t === type ? '' : t;
    set({ t: next, s: next === 'work' ? day?.s || '' : '', e: next === 'work' ? day?.e || '' : '' });
  };
  const showNote = !!note || noteOpen;
  return (
    <li
      className={`day-row grid grid-cols-[3.25rem_minmax(0,1fr)] items-center gap-x-2 gap-y-2 px-3 py-2.5 lg:grid-cols-[4rem_minmax(0,17.5rem)_minmax(0,1fr)] lg:gap-x-4 lg:px-4 lg:py-2.5 ${weekend ? 'weekend' : ''} ${today ? 'today' : ''} ${type || note ? '' : 'empty'}`}
      data-date={d.date}
    >
      <div className="flex flex-col items-start leading-tight">
        <div className={`title num text-xl font-bold ${weekend && !today ? 'text-muted' : ''}`}>{d.n}</div>
        {today ? <span className="mt-0.5 rounded-full bg-brand px-2 py-px text-xs font-bold text-white">היום</span> : <div className="text-xs text-muted">{WEEKDAYS[d.wd]}</div>}
      </div>

      <div className="flex items-center gap-1.5" role="group" aria-label={`סוג יום ${d.n}`}>
        {Object.entries(TYPE_LABEL).map(([k, v]) => (
          <button key={k} type="button" aria-pressed={type === k} aria-label={`${v} ${d.n}`} onClick={() => pick(k)} className={`chip chip-${k} flex-1 lg:flex-none`}>
            {v}
          </button>
        ))}
        {!showNote && (
          <button type="button" aria-label={`הוספת הערה ${d.n}`} onClick={() => setNoteOpen(true)} className="iconbtn !h-11 !w-11 border-transparent bg-transparent text-muted hover:text-ink">
            <Icon name="note" size={20} />
          </button>
        )}
      </div>

      {type === 'work' ? (
        <div className="col-start-2 flex items-center gap-2 lg:col-start-3 lg:row-start-1">
          <input type="time" aria-label={`התחלה ${d.n}`} value={day.s} onChange={(e) => set({ s: e.target.value })} dir="ltr" className="field num w-full min-w-0 flex-1 lg:min-w-[6.75rem]" />
          <span className="text-muted">–</span>
          <input type="time" aria-label={`סיום ${d.n}`} value={day.e} onChange={(e) => set({ e: e.target.value })} dir="ltr" className="field num w-full min-w-0 flex-1 lg:min-w-[6.75rem]" />
          <span className="num min-w-[3.6rem] rounded-full bg-brand-soft px-2.5 py-1 text-center text-sm font-bold text-brand-ink">{day.s && day.e ? fmtHM(mins) : '–'}</span>
        </div>
      ) : null}

      <input
        aria-label={`הערה ${d.n}`}
        value={note}
        onChange={(e) => set({ n: e.target.value })}
        maxLength={MAX_NOTE}
        placeholder="הערה"
        autoFocus={noteOpen && !note}
        className={`field col-start-2 min-w-0 lg:col-span-2 ${showNote ? '' : 'hidden'}`}
      />
    </li>
  );
}

export default function MonthCard({ emp, month, days, onChange }) {
  const today = todayStr();
  return (
    <section className="tile p-1.5 lg:p-2">
      <ul>
        {monthDays(month).map((d) => (
          <DayRow key={d.date} d={d} value={days[dayKey(emp.id, d.date)]} today={d.date === today} onChange={(date, v) => onChange(emp.id, date, v)} />
        ))}
      </ul>
    </section>
  );
}
