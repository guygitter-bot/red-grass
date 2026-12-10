// הצד: סיכום החודש של העובד שנבחר, שכר משוער, וטבלה של כל העובדים
import { estimatedPay, fmtDecimal, fmtHM, fmtMoney, totals } from '../lib/clock';

export default function SidePanel({ emp, employees, days, month, onSend }) {
  const t = totals(emp.id, days, month);
  const pay = estimatedPay(t.minutes, emp.rate);
  return (
    <aside className="flex flex-col gap-4 lg:sticky lg:top-4 lg:self-start">
      <section className="punch">
        <div className="punch-body flex flex-col gap-3 p-4">
          <h2 className="text-base font-bold text-muted">סיכום – {emp.name}</h2>
          <div className="flex flex-wrap items-center gap-3">
            <div className="stamp">
              <div className="num text-4xl">{fmtHM(t.minutes)}</div>
              <div className="mt-1 text-xs font-bold">שעות החודש</div>
            </div>
            <div className="num text-lg font-bold text-muted">{fmtDecimal(t.minutes)}</div>
          </div>
          <dl className="grid grid-cols-3 gap-2 text-center">
            {[
              ['עבודה', t.work],
              ['חופש', t.vac],
              ['מחלה', t.sick],
            ].map(([k, v]) => (
              <div key={k} className="rounded-xl border border-line bg-page py-2">
                <dd className="num text-2xl font-extrabold">{v}</dd>
                <dt className="text-xs text-muted">{k}</dt>
              </div>
            ))}
          </dl>
          {pay !== null && (
            <div className="flex items-baseline justify-between rounded-xl bg-stamp-soft px-3 py-2">
              <span className="text-sm font-semibold">שכר משוער (הערכה)</span>
              <span className="num text-lg font-extrabold text-stamp">{fmtMoney(pay)}</span>
            </div>
          )}
          <button onClick={onSend} className="rounded-xl bg-stamp px-4 py-3 font-bold text-white dark:text-[#12121c]">
            שליחת סיכום לעובד
          </button>
        </div>
      </section>

      <section className="punch">
        <div className="punch-body p-4">
          <h2 className="mb-2 text-base font-bold text-muted">כל העובדים החודש</h2>
          <table className="w-full text-sm">
            <thead className="text-xs text-muted">
              <tr>
                <th className="py-1 text-start font-semibold">עובד</th>
                <th className="py-1 text-end font-semibold">שעות</th>
                <th className="py-1 text-end font-semibold">חופש</th>
                <th className="py-1 text-end font-semibold">מחלה</th>
              </tr>
            </thead>
            <tbody>
              {employees.map((e) => {
                const x = totals(e.id, days, month);
                return (
                  <tr key={e.id} className="border-t border-dashed border-line">
                    <td className="py-1.5 font-semibold">{e.name}</td>
                    <td className="num py-1.5 text-end">{fmtHM(x.minutes)}</td>
                    <td className="num py-1.5 text-end">{x.vac}</td>
                    <td className="num py-1.5 text-end">{x.sick}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </aside>
  );
}
