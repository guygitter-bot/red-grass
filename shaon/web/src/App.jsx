// "שעון נוכחות" – רישום שעות העבודה של העובדים. מסך אחד: עובדים (לשוניות), הכרטיס החודשי, והסיכום בצד.
// כל שינוי ביום נשמר מיד בשרת (אחרי חצי שנייה בלי שינוי נוסף באותו יום); בכשל המסך לא מאבד את מה שהוקלד.
import { useCallback, useEffect, useRef, useState } from 'react';
import Login from './components/Login';
import MonthCard from './components/MonthCard';
import SidePanel from './components/SidePanel';
import EmployeeDialog from './components/EmployeeDialog';
import SummaryDialog from './components/SummaryDialog';
import { call } from './lib/api';
import { dayKey, monthLabel, safeDay, safeEmployee, shiftMonth, todayStr } from './lib/clock';
import { getTheme, setTheme } from './lib/theme';

const SAVE_DELAY = 500;
const THEMES = { auto: 'אוטומטי', light: 'בהיר', dark: 'לילה' };
const NEXT_THEME = { auto: 'light', light: 'dark', dark: 'auto' };

export default function App() {
  const [phase, setPhase] = useState('loading'); // loading | login | app | error
  const [locked, setLocked] = useState(true);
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
      setLocked(!!data.locked);
      if (!data.auth) return setPhase('login');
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
        if (!pending.current.size && !inflight.current) setStatus({ kind: 'saved', text: 'נשמר ✓' });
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
      setStatus({ kind: 'saved', text: 'נשמר ✓' });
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

  const logout = async () => {
    try {
      await call('logout');
    } catch {
      // גם אם השרת לא ענה – המכשיר יוצא
    }
    setPhase('login');
    setEmployees([]);
    setDays({});
  };

  const cycleTheme = () => {
    const t = NEXT_THEME[theme];
    setTheme(t);
    setThemeState(t);
  };

  if (phase === 'loading') return <p className="grid min-h-dvh place-items-center text-muted">טוען…</p>;
  if (phase === 'error')
    return (
      <main className="grid min-h-dvh place-items-center p-6 text-center">
        <div className="flex flex-col items-center gap-3">
          <p className="font-semibold text-bad">{loadError || 'אין חיבור לשרת'}</p>
          <button onClick={() => load(month)} className="rounded-xl bg-stamp px-5 py-2.5 font-bold text-white dark:text-[#12121c]">
            לנסות שוב
          </button>
        </div>
      </main>
    );
  if (phase === 'login') return <Login locked={locked} month={month} onDone={(data) => (data.auth ? enter(data, month) : setPhase('login'))} />;

  const emp = employees.find((e) => e.id === selected);
  const statusColor = status.kind === 'error' ? 'text-bad' : status.kind === 'saved' ? 'text-ok' : 'text-muted';
  const arrow = 'grid h-10 w-10 place-items-center rounded-xl border border-line bg-card text-xl font-bold hover:border-stamp';

  return (
    <div className="mx-auto flex min-h-dvh max-w-6xl flex-col gap-4 p-3 pb-10 lg:p-6">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h1 className="text-2xl font-extrabold text-stamp lg:text-3xl">שעון נוכחות</h1>
        {/* בכיוון ימין-לשמאל: החץ הימני = חודש קודם, השמאלי = הבא */}
        <div className="flex items-center gap-2">
          <button aria-label="חודש קודם" onClick={() => setMonth(shiftMonth(month, -1))} className={arrow}>
            →
          </button>
          <div className="title min-w-36 text-center text-lg font-bold">{monthLabel(month)}</div>
          <button aria-label="חודש הבא" onClick={() => setMonth(shiftMonth(month, 1))} className={arrow}>
            ←
          </button>
        </div>
        <span role="status" className={`text-sm font-semibold ${statusColor}`}>
          {status.text}
        </span>
        <div className="ms-auto flex gap-2 text-sm">
          <button onClick={cycleTheme} className="rounded-xl border border-line bg-card px-3 py-2 font-semibold" aria-label="מצב תצוגה">
            {THEMES[theme]}
          </button>
          <button onClick={logout} className="rounded-xl border border-line bg-card px-3 py-2 font-semibold">
            יציאה
          </button>
        </div>
      </header>

      <nav aria-label="עובדים" className="flex flex-wrap items-center gap-2">
        {employees.map((e) => (
          <button
            key={e.id}
            aria-pressed={e.id === selected}
            onClick={() => setSelected(e.id)}
            className={`rounded-full border-2 px-4 py-1.5 font-bold ${e.id === selected ? 'border-stamp bg-stamp text-white dark:text-[#12121c]' : 'border-line bg-card'}`}
          >
            {e.name}
          </button>
        ))}
        <form onSubmit={addEmployee} className="flex gap-2">
          <input value={newName} onChange={(e) => setNewName(e.target.value)} maxLength={60} placeholder="שם עובד חדש" aria-label="שם עובד חדש" className="field w-40 text-sm" />
          <button disabled={!newName.trim()} className="rounded-xl border border-stamp px-3 py-2 text-sm font-bold text-stamp disabled:opacity-40">
            הוספת עובד
          </button>
        </form>
      </nav>

      {emp ? (
        <div className="grid gap-4 lg:grid-cols-[1fr_22rem] lg:items-start">
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-3">
              <h2 className="text-xl font-extrabold">{emp.name}</h2>
              <button onClick={() => setDialog('employee')} className="rounded-xl border border-line bg-card px-3 py-1.5 text-sm font-semibold">
                פרטי עובד
              </button>
            </div>
            <MonthCard emp={emp} month={month} days={days} onChange={changeDay} />
          </div>
          <SidePanel emp={emp} employees={employees} days={days} month={month} onSend={() => setDialog('summary')} />
        </div>
      ) : (
        <p className="punch p-6 text-center text-muted">עוד אין עובדים. אפשר להוסיף את הראשון למעלה.</p>
      )}

      {dialog === 'employee' && emp && <EmployeeDialog employee={emp} onSave={saveEmployee} onDelete={deleteEmployee} onClose={() => setDialog(null)} />}
      {dialog === 'summary' && emp && <SummaryDialog employee={emp} days={days} month={month} onClose={() => setDialog(null)} />}
    </div>
  );
}
