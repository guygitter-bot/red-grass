// דוחות רבעוניים בדף מניה (חברות אמריקאיות): הכנסות, שולי רווח, רווח נקי, רווח למניה וצמיחה לעומת אשתקד,
// מהדוחות הרשמיים ב-SEC. נטען רק כשפותחים. רק מספרים – לא המלצה ולא ייעוץ השקעות.
import { useEffect, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { api } from '../lib/api';
import { fmtDay } from '../lib/congress';
import { EARNINGS_NOT_US, EARNINGS_SOURCE, fmtBig, fmtEps, fmtMargin, fmtYoy, maybeUsFiler, periodLabel } from '../lib/earnings';
import { tone } from '../lib/format';
import { ErrorBox, Num, Spinner } from './ui';

const TH = 'whitespace-nowrap px-2 py-1.5 text-start text-xs font-medium text-muted';
const TD = 'whitespace-nowrap px-2 py-1.5 text-sm';

function Table({ rows }) {
  return (
    <div className="no-scrollbar -mx-1 overflow-x-auto" tabIndex={0} aria-label="טבלת הרבעונים (אפשר לגלול הצידה)">
      <table className="w-full min-w-[34rem] border-collapse text-start">
        <thead>
          <tr className="border-b border-line">
            <th className={TH}>רבעון</th>
            <th className={TH}>הכנסות</th>
            <th className={TH}>צמיחה</th>
            <th className={TH}>שולי תפעול</th>
            <th className={TH}>רווח נקי</th>
            <th className={TH}>למניה</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.end} className="border-b border-line/60 last:border-0">
              <td className={`${TD} font-medium`}>{periodLabel(r.end)}{r.derived ? <span title="חושב מהדוח השנתי"> *</span> : ''}</td>
              <td className={TD}><Num>{fmtBig(r.revenue)}</Num></td>
              <td className={`${TD} ${tone(r.revenueYoy)}`}><Num>{fmtYoy(r.revenueYoy)}</Num></td>
              <td className={TD}><Num>{fmtMargin(r.operatingMargin)}</Num></td>
              <td className={TD}><Num>{fmtBig(r.netIncome)}</Num></td>
              <td className={TD}><Num>{fmtEps(r.eps)}</Num></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Body({ e }) {
  const cur = e.rows[0];
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          ['הכנסות ברבעון האחרון', fmtBig(cur.revenue), fmtYoy(cur.revenueYoy), cur.revenueYoy],
          ['רווח נקי', fmtBig(cur.netIncome), fmtYoy(cur.netIncomeYoy), cur.netIncomeYoy],
          ['הכנסות ב-12 החודשים האחרונים', fmtBig(e.ttm.revenue), '', null],
          ['רווח נקי ב-12 החודשים האחרונים', fmtBig(e.ttm.netIncome), '', null],
        ].map(([label, value, delta, d]) => (
          <div key={label} className="rounded-xl bg-soft p-2.5">
            <div className="text-xs text-muted">{label}</div>
            <Num className="block text-base font-bold">{value}</Num>
            {delta && <Num className={`block text-xs ${tone(d)}`}>{delta} לעומת אשתקד</Num>}
          </div>
        ))}
      </div>

      {e.changes.length > 0 && (
        <div>
          <h3 className="mb-1 text-sm font-bold">מה השתנה</h3>
          <ul className="list-disc space-y-1 ps-5 text-sm">
            {e.changes.map((c) => <li key={c}>{c}</li>)}
          </ul>
        </div>
      )}

      <div>
        <h3 className="mb-1 text-sm font-bold">{e.rows.length} הרבעונים האחרונים</h3>
        <Table rows={e.rows} />
        {e.rows.some((r) => r.derived) && <p className="mt-1 text-xs text-muted">* רבעון 4 חושב: הדוח השנתי פחות שלושת הרבעונים.</p>}
      </div>

      {e.stale && <p className="rounded-xl bg-down-soft px-3 py-2 text-xs text-down">הדוח האחרון שנמצא ישן (מ-{periodLabel(e.latestEnd)}) – ייתכן שהחברה עוד לא הגישה את החדש.</p>}
      <p className="text-xs text-muted">
        {EARNINGS_SOURCE}{e.filed ? <> · הוגש ב-<Num>{fmtDay(e.filed)}</Num></> : ''}. מספרים בלבד – לא המלצה ולא ייעוץ השקעות.
      </p>
    </div>
  );
}

export default function Earnings({ symbol }) {
  const supported = maybeUsFiler(symbol);
  const [open, setOpen] = useState(false);
  const [state, setState] = useState({ symbol: '', data: null, error: '' });

  // טוענים רק כשפותחים (ושוב אם עוברים למניה אחרת)
  useEffect(() => {
    if (!open || !supported || state.symbol === symbol) return;
    setState({ symbol, data: null, error: '' });
    api('/earnings', { symbol })
      .then((data) => setState({ symbol, data, error: '' }))
      .catch((e) => setState({ symbol, data: null, error: e.message }));
  }, [open, symbol, supported, state.symbol]);

  if (!supported) {
    return (
      <div className="rounded-2xl border border-line bg-card p-4 opacity-80">
        <span className="block font-bold">📑 דוחות רבעוניים</span>
        <span className="block text-xs text-muted">{EARNINGS_NOT_US}</span>
      </div>
    );
  }
  const ready = state.symbol === symbol;
  const data = ready ? state.data : null;
  return (
    <div className="rounded-2xl border border-line bg-card">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-center justify-between gap-3 p-4 text-start">
        <span>
          <span className="block font-bold">📑 דוחות רבעוניים</span>
          <span className="block text-xs text-muted">הכנסות, רווחים ושולי רווח ב-6 הרבעונים האחרונים, ומה השתנה</span>
        </span>
        <ChevronDown size={20} className={`shrink-0 text-muted transition ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="border-t border-line p-4">
          {!ready || (!data && !state.error) ? <Spinner label="קוראים את הדוחות הרשמיים..." />
            : state.error ? <ErrorBox>{state.error}</ErrorBox>
              : data.unavailable ? <p className="text-sm text-muted">{data.unavailable}</p>
                : <Body e={data.earnings} />}
        </div>
      )}
    </div>
  );
}
