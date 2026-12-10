// הסיכום: כרטיס כהה גדול (שעות החודש, ימים, שכר משוער, שליחה) וטבלה של כל העובדים
import Icon from './Icon';
import { estimatedPay, fmtDecimal, fmtHM, fmtMoney, totals } from '../lib/clock';

// גל אדום עדין ברקע הכרטיס הכהה
function Wave() {
  return (
    <svg className="hero-wave" viewBox="0 0 400 300" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 230C70 190 120 270 200 235S330 160 400 200V300H0Z" fill="#e3262f" fillOpacity="0.16" />
      <path d="M0 260C90 225 150 290 235 262S350 215 400 240V300H0Z" fill="#e3262f" fillOpacity="0.14" />
    </svg>
  );
}

export function SummaryHero({ emp, days, month, onSend, onEdit }) {
  const t = totals(emp.id, days, month);
  const pay = estimatedPay(t.minutes, emp.rate);
  const stats = [
    ['עבודה', t.work, 'bg-brand'],
    ['חופש', t.vac, 'bg-vac'],
    ['מחלה', t.sick, 'bg-sick'],
  ];
  return (
    <section className="hero flex flex-col gap-5 p-5 lg:p-6" aria-label={`סיכום ${emp.name}`}>
      <Wave />
      <div className="flex items-center gap-3">
        <div className="title grid h-11 w-11 flex-none place-items-center rounded-2xl bg-brand text-xl font-extrabold shadow-[0_10px_20px_-8px_rgb(227_38_47/0.7)]">{[...emp.name][0]}</div>
        <div className="min-w-0 flex-1 leading-tight">
          <h2 className="truncate text-xl font-extrabold">{emp.name}</h2>
          <p className="text-sm text-white/65">סיכום החודש</p>
        </div>
        <button onClick={onEdit} className="btn btn-glass !min-h-11 !px-4 !text-sm">
          <Icon name="user" size={18} />
          פרטי עובד
        </button>
      </div>

      <div>
        <div className="title num text-[3.5rem] font-extrabold leading-none tracking-tight lg:text-6xl" aria-label="שעות החודש">
          {fmtHM(t.minutes)}
        </div>
        <p className="mt-2 text-sm text-white/65">
          שעות החודש · <span className="num font-semibold text-white/90">{fmtDecimal(t.minutes)}</span> בעשרוני
        </p>
      </div>

      <dl className="grid grid-cols-3 gap-2">
        {stats.map(([k, v, dot]) => (
          <div key={k} className="rounded-2xl border border-white/10 bg-white/[0.07] px-3 py-3">
            <dt className="flex items-center gap-1.5 text-xs text-white/70">
              <span className={`h-2 w-2 rounded-full ${dot}`} />
              {k}
            </dt>
            <dd className="title num mt-1 text-2xl font-bold">{v}</dd>
          </div>
        ))}
      </dl>

      {pay !== null && (
        <div className="flex items-baseline justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.07] px-4 py-3">
          <span className="text-sm text-white/75">שכר משוער (הערכה)</span>
          <span className="title num text-xl font-extrabold">{fmtMoney(pay)}</span>
        </div>
      )}

      <button onClick={onSend} className="btn btn-primary w-full !min-h-12 !text-base">
        <Icon name="send" size={19} />
        שליחת סיכום לעובד
      </button>
    </section>
  );
}

export function AllEmployees({ employees, days, month, selected }) {
  return (
    <section className="tile p-5">
      <h2 className="mb-2 text-base font-extrabold">כל העובדים החודש</h2>
      <table className="w-full text-sm">
        <thead className="text-xs text-muted">
          <tr>
            <th className="py-2 text-start font-semibold">עובד</th>
            <th className="py-2 text-end font-semibold">שעות</th>
            <th className="py-2 text-end font-semibold">חופש</th>
            <th className="py-2 text-end font-semibold">מחלה</th>
          </tr>
        </thead>
        <tbody>
          {employees.map((e) => {
            const x = totals(e.id, days, month);
            return (
              <tr key={e.id} className="border-t border-line">
                <td className={`py-2.5 font-bold ${e.id === selected ? 'text-brand-ink' : ''}`}>{e.name}</td>
                <td className="num py-2.5 text-end font-semibold">{fmtHM(x.minutes)}</td>
                <td className="num py-2.5 text-end text-muted">{x.vac}</td>
                <td className="num py-2.5 text-end text-muted">{x.sick}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
