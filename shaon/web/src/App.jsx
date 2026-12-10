// "שעון נוכחות" – רישום שעות העבודה של העובדים. מסך אחד: עובדים (לשוניות), הכרטיס החודשי, והסיכום בצד.
// כל שינוי ביום נשמר מיד בשרת (אחרי חצי שנייה בלי שינוי נוסף באותו יום); בכשל המסך לא מאבד את מה שהוקלד.
import { useCallback, useEffect, useRef, useState } from 'react';
import Icon from './components/Icon';
import MonthCard from './components/MonthCard';
import { AllEmployees, SummaryHero } from './components/SidePanel';
import EmployeeDialog from './components/EmployeeDialog';
import SummaryDialog from './components/SummaryDialog';
import { call } from './lib/api';
import { dayKey, monthLabel, safeDay, safeEmployee, shiftMonth, todayStr } from './lib/clock';
import { getTheme, setTheme } from './lib/theme';

const SAVE_DELAY = 500;
const THEMES = { auto: 'אוטומטי', light: 'בהיר', dark: 'לילה' };
const THEME_ICON = { auto: 'auto', light: 'sun', dark: 'moon' };
const NEXT_THEME = { auto: 'light', light: 'dark', dark: 'auto' };

export default function App() {
  const [phase, setPhase] = useState('loading'); // loading | app | error
  const [month, setMonth] = useState(todayStr().slice(0, 7));
  const [employees, setEmployees] = useState([]);
  const [days, setDays] = useState({});
  const [selected, setSelected] = useState('');
  const [status, setStatus] = useState({ kind: 'saved', text: '' });
  const [newName, setNewName] = useState('');
  const [dialog, setDialog] = useState(null); // 'employee' | 'summary' | null
  const [theme, setThemeState] = useState(getTheme());
  const [loadError, setLoadError] = useState('');
  const pending = useRef(new Map()); // מפתח יום -> { timer, body }
  const inflight = useRef(0);

  // טעינת חודש; ימים שעדיין לא נשמרו נשארים כפי שהוקלדו
  const load = useCallback(async (m) => {
    try {
      const data = await call('get', { month: m });
      enter(data, m);
    } catch (err) {
      setLoadError(err.message);
      setPhase((p) => (p === 'loading' ? 'error' : p));
      setStatus({ kind: 'error', text: err.message });
    }
  }, []);

  const enter = (data, m) => {
    const emps = (data.employees || []).map(safeEmployee);
    const d = { ...(data.days || {}) };
    for (const [key, p] of pending.current) {
      if (key.includes(`|${m}-`)) {
        if (p.body.t || p.body.n) d[key] = p.body;
        else delete d[key];
      }
    }
    setEmployees(emps);
    setDays(d);
    setSelected((cur) => (emps.some((e) => e.id === cur) ? cur : emps[0]?.id || ''));
    setPhase('app');
    setLoadError('');
  };

  useEffect(() => {
    load(month);
  }, [month, load]);

  // "נשמר" נעלם אחרי שתי שניות; שגיאה נשארת על המסך
  useEffect(() => {
    if (status.kind !== 'saved' || !status.text) return undefined;
    const t = setTimeout(() => setStatus({ kind: 'saved', text: '' }), 2000);
    return () => {
      clearTimeout(t);
    };
  }, [status]);

  const refreshStatus = () => {
    if (pending.current.size || inflight.current) setStatus({ kind: 'saving', text: 'שומר…' });
  };

  // שינוי ביום: מיד על המסך, ואחרי הפסקה קצרה – לשרת
  const changeDay = (empId, date, value) => {
    const key = dayKey(empId, date);
    const day = safeDay(value);
    setDays((d) => {
      const next = { ...d };
      if (day) next[key] = day;
      else delete next[key];
      return next;
    });
    const body = day || { t: '', s: '', e: '', n: '' };
    const old = pending.current.get(key);
    if (old) clearTimeout(old.timer);
    const timer = setTimeout(async () => {
      pending.current.delete(key);
      inflight.current++;
      try {
        await call('day', { emp: empId, date, ...body });
        inflight.current--;
        if (!pending.current.size && !inflight.current) setStatus({ kind: 'saved', text: 'נשמר' });
      } catch (err) {
        inflight.current--;
        // נשארים עם מה שהוקלד, ומנסים שוב בשינוי הבא
        setStatus({ kind: 'error', text: `לא נשמר: ${err.message}` });
      }
    }, SAVE_DELAY);
    pending.current.set(key, { timer, body });
    refreshStatus();
  };

  const run = async (fn) => {
    setStatus({ kind: 'saving', text: 'שומר…' });
    try {
      await fn();
      setStatus({ kind: 'saved', text: 'נשמר' });
    } catch (err) {
      setStatus({ kind: 'error', text: err.message });
    }
  };

  const addEmployee = (e) => {
    e.preventDefault();
    const name = newName.trim();
    if (!name) return;
    run(async () => {
      const r = await call('employee', { employee: { name } });
      setEmployees(r.employees.map(safeEmployee));
      setSelected(r.employee.id);
      setNewName('');
    });
  };

  const saveEmployee = (emp) =>
    run(async () => {
      const r = await call('employee', { employee: emp });
      setEmployees(r.employees.map(safeEmployee));
      setDialog(null);
    });

  const deleteEmployee = (emp) =>
    run(async () => {
      const r = await call('employee/delete', { id: emp.id });
      const emps = r.employees.map(safeEmployee);
      setEmployees(emps);
      setSelected(emps[0]?.id || '');
      setDialog(null);
    });

  const cycleTheme = () => {
    const t = NEXT_THEME[theme];
    setTheme(t);
    setThemeState(t);
  };

  if (phase === 'loading') return <p className="grid min-h-dvh place-items-center text-muted">טוען…</p>;
  if (phase === 'error')
    return (
      <main className="grid min-h-dvh place-items-center p-6 text-center">
        <div className="flex flex-col items-center gap-4">
          <p className="font-semibold text-bad">{loadError || 'אין חיבור לשרת'}</p>
          <button onClick={() => load(month)} className="btn btn-primary">
            לנסות שוב
          </button>
        </div>
      </main>
    );

  const emp = employees.find((e) => e.id === selected);
  const statusColor = status.kind === 'error' ? 'text-bad' : status.kind === 'saved' ? 'text-ok' : 'text-muted';
  const statusIcon = status.kind === 'error' ? 'alert' : status.kind === 'saved' ? 'check' : 'clock';
  const hero = emp && <SummaryHero emp={emp} days={days} month={month} onSend={() => setDialog('summary')} onEdit={() => setDialog('employee')} />;
  const table = <AllEmployees employees={employees} days={days} month={month} selected={selected} />;

  return (
    <div className="mx-auto flex min-h-dvh max-w-7xl flex-col gap-4 p-3 pb-24 lg:gap-5 lg:p-8 lg:pb-16">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <div className="flex items-center gap-3">
          <div className="grid h-11 w-11 place-items-center rounded-2xl bg-brand text-white shadow-[0_10px_20px_-8px_rgb(227_38_47/0.7)]">
            <Icon name="clock" size={26} />
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight lg:text-3xl">שעון נוכחות</h1>
        </div>
        {/* בכיוון ימין-לשמאל: החץ הימני = חודש קודם, השמאלי = הבא */}
        <div className="order-last flex w-full items-center justify-between gap-1 rounded-full border border-line bg-card p-1 shadow-tile lg:order-none lg:w-auto lg:justify-start">
          <button aria-label="חודש קודם" onClick={() => setMonth(shiftMonth(month, -1))} className="iconbtn !rounded-full !border-transparent">
            <Icon name="right" />
          </button>
          <div className="title min-w-36 text-center text-lg font-bold" aria-live="polite">
            {monthLabel(month)}
          </div>
          <button aria-label="חודש הבא" onClick={() => setMonth(shiftMonth(month, 1))} className="iconbtn !rounded-full !border-transparent">
            <Icon name="left" />
          </button>
        </div>
        <button onClick={cycleTheme} className="iconbtn ms-auto" aria-label={`מצב תצוגה: ${THEMES[theme]}`} title={`מצב תצוגה: ${THEMES[theme]}`}>
          <Icon name={THEME_ICON[theme]} />
        </button>
      </header>

      <nav aria-label="עובדים" className="flex flex-wrap items-center gap-2">
        {employees.map((e) => (
          <button
            key={e.id}
            aria-pressed={e.id === selected}
            onClick={() => setSelected(e.id)}
            className={`min-h-11 rounded-full border px-5 font-bold transition-colors ${e.id === selected ? 'border-ink bg-ink text-page' : 'border-line bg-card hover:border-ink'}`}
          >
            {e.name}
          </button>
        ))}
        <form onSubmit={addEmployee} className="flex w-full items-center gap-1 rounded-full border border-line bg-card p-1 ps-4 sm:w-auto">
          <input value={newName} onChange={(e) => setNewName(e.target.value)} maxLength={60} placeholder="שם עובד חדש" aria-label="שם עובד חדש" className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted sm:w-40 sm:flex-none" />
          <button disabled={!newName.trim()} className="btn btn-primary !min-h-10 !px-4 !text-sm">
            <Icon name="plus" size={18} />
            הוספת עובד
          </button>
        </form>
      </nav>

      {emp ? (
        <div className="grid gap-4 lg:grid-cols-[1fr_22rem] lg:items-start lg:gap-5">
          <div className="lg:hidden">{hero}</div>
          <MonthCard emp={emp} month={month} days={days} onChange={changeDay} />
          <div className="lg:hidden">{table}</div>
          <aside className="hidden flex-col gap-4 lg:sticky lg:top-6 lg:order-last lg:flex">
            {hero}
            {table}
          </aside>
        </div>
      ) : (
        <div className="tile grid place-items-center gap-3 p-10 text-center">
          <div className="grid h-14 w-14 place-items-center rounded-2xl bg-brand-soft text-brand-ink">
            <Icon name="user" size={28} />
          </div>
          <p className="text-lg font-bold">עוד אין עובדים</p>
          <p className="text-muted">אפשר להוסיף את הראשון בשדה שלמעלה.</p>
        </div>
      )}

      {status.text && (
        <div role="status" className={`pointer-events-none fixed inset-x-0 bottom-4 z-20 flex justify-center px-4 ${statusColor}`}>
          <span className="flex items-center gap-2 rounded-full border border-line bg-card px-4 py-2 text-sm font-bold shadow-tile">
            <Icon name={statusIcon} size={18} />
            {status.text}
          </span>
        </div>
      )}

      {dialog === 'employee' && emp && <EmployeeDialog employee={emp} onSave={saveEmployee} onDelete={deleteEmployee} onClose={() => setDialog(null)} />}
      {dialog === 'summary' && emp && <SummaryDialog employee={emp} days={days} month={month} onClose={() => setDialog(null)} />}
    </div>
  );
}
