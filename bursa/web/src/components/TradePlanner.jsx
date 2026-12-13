// מתכנן עסקה + "מכונת הזמן" בדף מניה: כמה מניות לקנות, איפה הסטופ והיעד, ומה קרה בעבר לעסקה כזאת.
// החישוב כולו בדפדפן (lib/trade.js, lib/timemachine.js). זה כלי תכנון, לא המלצה ולא ייעוץ השקעות.
import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Clock, Gamepad2, Bell } from 'lucide-react';
import { api } from '../lib/api';
import { currencySymbol, fmtPct, fmtPrice } from '../lib/format';
import { toast } from '../lib/hooks';
import { atr, planTrade, safePlan } from '../lib/trade';
import { runTimeMachine } from '../lib/timemachine';
import { Button, Card, ErrorBox, Field, Num, Spinner, Tabs, inputCls } from './ui';

const KEY = 'bursa_trade_plan';

function loadForm() {
  try {
    return safePlan(JSON.parse(localStorage.getItem(KEY) || 'null'));
  } catch {
    return safePlan(null);
  }
}

const money = (n, cs) => <Num>{n < 0 ? '-' : ''}{cs}{fmtPrice(Math.abs(n))}</Num>;

// שורה בטבלת התוצאה
function Row({ label, children, strong }) {
  return (
    <div className={`flex items-baseline justify-between gap-3 py-1.5 text-sm ${strong ? 'font-bold' : ''}`}>
      <span className="text-muted">{label}</span>
      <span>{children}</span>
    </div>
  );
}

// כפתורי בחירה קטנים
function Choice({ options, value, onChange }) {
  return (
    <div className="flex flex-wrap gap-1">
      {options.map(([id, label]) => (
        <button key={String(id)} type="button" onClick={() => onChange(id)} className={`min-h-9 rounded-lg px-3 text-sm font-medium ${value === id ? 'bg-accent text-on-accent' : 'bg-soft text-muted'}`}>{label}</button>
      ))}
    </div>
  );
}

// היסטוגרמה של מחירי הסיום: עמודות, עם קו לסטופ, לכניסה וליעד
function Histogram({ hist, entry, stop, target, cs }) {
  const max = Math.max(1, ...hist.bins);
  const span = hist.hi - hist.lo || 1;
  const pos = (v) => Math.max(0, Math.min(100, ((v - hist.lo) / span) * 100));
  const mark = (v, color, label) => (v >= hist.lo && v <= hist.hi ? (
    <div className="absolute inset-y-0 w-px" style={{ left: `${pos(v)}%`, background: color }} title={label} />
  ) : null);
  return (
    <div dir="ltr">
      <div className="relative flex h-24 items-end gap-px">
        {hist.bins.map((n, i) => (
          <div key={i} className="flex-1 rounded-t-sm bg-accent/60" style={{ height: `${(n / max) * 100}%` }} />
        ))}
        {mark(stop, 'var(--color-down)', 'סטופ')}
        {mark(entry, 'var(--color-muted)', 'כניסה')}
        {mark(target, 'var(--color-up)', 'יעד')}
      </div>
      <div className="mt-1 flex justify-between text-xs text-muted"><Num>{cs}{fmtPrice(hist.lo)}</Num><Num>{cs}{fmtPrice(hist.hi)}</Num></div>
    </div>
  );
}

function Outcomes({ sim, cs, entry, stop, target }) {
  return (
    <>
      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl bg-up-soft p-2"><div className="text-xs text-muted">יעד קודם</div><Num className="text-xl font-bold text-up">{Math.round(sim.pTarget * 100)}%</Num></div>
        <div className="rounded-xl bg-down-soft p-2"><div className="text-xs text-muted">סטופ קודם</div><Num className="text-xl font-bold text-down">{Math.round(sim.pStop * 100)}%</Num></div>
        <div className="rounded-xl bg-page p-2"><div className="text-xs text-muted">עדיין פתוח</div><Num className="text-xl font-bold">{Math.round(sim.pOpen * 100)}%</Num></div>
      </div>
      <div className="mt-3 flex flex-wrap items-baseline justify-between gap-x-4 text-sm">
        <span>תוצאה ממוצעת: <Num className="font-bold">{`\u200E${sim.avgR > 0 ? "+" : ""}${sim.avgR.toFixed(2)}R`}</Num></span>
        <span className="text-muted">טווח סביר לסיום (90%): <Num>{cs}{fmtPrice(sim.p5)} – {cs}{fmtPrice(sim.p95)}</Num></span>
      </div>
      <div className="mb-1 mt-3 text-xs text-muted">איפה המחיר מסיים אם מחזיקים עד הסוף ({sim.runs.toLocaleString('en-US')} מסלולים)</div>
      <Histogram hist={sim.hist} entry={entry} stop={stop} target={target} cs={cs} />
    </>
  );
}

export default function TradePlanner({ symbol, name, price, currency, onUserChange }) {
  const cs = currencySymbol(currency);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(loadForm);
  const [bars, setBars] = useState({}); // { daily, intraday }
  const [loadErr, setLoadErr] = useState('');
  const [tm, setTm] = useState(null);
  const [tmBusy, setTmBusy] = useState(false);
  const [busy, setBusy] = useState('');
  const loading = useRef({});
  const plan = useMemo(() => safePlan(form), [form]);

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  // כל שינוי בנתונים מוחק את התוצאה הקודמת של מכונת הזמן
  useEffect(() => {
    setTm(null);
    try {
      localStorage.setItem(KEY, JSON.stringify(form));
    } catch {
      // מצב פרטי: לא נשמר
    }
  }, [form, symbol]);

  // נרות: יומיים כשפותחים, ושל 5 דקות כשבוחרים "עסקה לאותו יום"
  const need = !open ? '' : plan.intraday ? 'intraday' : 'daily';
  const loadBars = (mode) => {
    const k = `${symbol}:${mode}`;
    if (bars[k] || loading.current[k]) return;
    loading.current[k] = true;
    setLoadErr('');
    api('/bars', { symbol, mode })
      .then((r) => setBars((b) => ({ ...b, [k]: r.candles })))
      .catch((e) => setLoadErr(e.message))
      .finally(() => {
        loading.current[k] = false;
      });
  };
  useEffect(() => {
    if (need) loadBars(need);
    if (need === 'intraday') loadBars('daily');
  }, [need, symbol]); // eslint-disable-line react-hooks/exhaustive-deps

  const daily = bars[`${symbol}:daily`];
  const intraday = bars[`${symbol}:intraday`];
  const atrValue = useMemo(() => (daily ? atr(daily, 14) : null), [daily]);
  const res = useMemo(() => planTrade({ entry: price, plan, atr: atrValue }), [price, plan, atrValue]);

  const switchMode = (intra) => set({ intraday: intra, atrMult: intra ? 0.5 : 2 });

  const run = () => {
    const candles = plan.intraday ? intraday : daily;
    setTmBusy(true);
    // נותנים לדפדפן לצייר את "מחשבים..." לפני שהחישוב תופס את החוט
    setTimeout(() => {
      const t0 = performance.now();
      const r = runTimeMachine({ mode: plan.intraday ? 'intraday' : 'daily', candles, entry: price, stop: res.stop, target: res.target, horizon: plan.horizon });
      setTm({ ...r, entry: price, stop: res.stop, target: res.target, ms: Math.round(performance.now() - t0) });
      setTmBusy(false);
    }, 30);
  };

  const buy = async () => {
    if (!res.ok) return;
    if (!window.confirm(`לקנות ${res.shares} מניות של ${name || symbol} בתיק הדמה במחיר השוק?`)) return;
    setBusy('buy');
    try {
      const r = await api('/demo/trade', { symbol, side: 'buy', qty: res.shares });
      toast('נקנה בתיק הדמה');
      onUserChange?.(r);
    } catch (e) {
      toast(e.message);
    } finally {
      setBusy('');
    }
  };

  const alerts = async () => {
    if (!res.ok) return;
    setBusy('alert');
    try {
      await api('/price-alert', { symbol, op: 'below', price: res.stop });
      const r = await api('/price-alert', { symbol, op: 'above', price: res.target });
      toast('נוספו התראות על הסטופ והיעד');
      onUserChange?.({ palerts: r.palerts }, true);
    } catch (e) {
      toast(e.message);
    } finally {
      setBusy('');
    }
  };

  const numInput = (key, props = {}) => (
    <input className={inputCls} dir="ltr" inputMode="decimal" value={form[key]} onChange={(e) => set({ [key]: e.target.value.replace(',', '.') })} {...props} />
  );
  const waiting = need && !(need === 'daily' ? daily : intraday && daily) && !loadErr;
  const bothReady = plan.intraday ? !!(intraday && daily) : !!daily;

  return (
    <Card className="p-0">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-center justify-between gap-3 p-4 text-start">
        <span>
          <span className="block font-bold">🧮 מתכנן עסקה ומכונת הזמן</span>
          <span className="block text-xs text-muted">כמה מניות לקנות, איפה הסטופ והיעד, ומה קרה בעבר לעסקה כזאת</span>
        </span>
        <ChevronDown size={20} className={`shrink-0 text-muted transition ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="border-t border-line p-4">
          <Tabs tabs={[[false, 'כמה ימים / שבועות'], [true, 'עסקה לאותו יום']]} value={plan.intraday} onChange={switchMode} />

          <div className="grid grid-cols-1 gap-x-4 sm:grid-cols-2 lg:grid-cols-3">
            <Field label={`סכום פנוי (${cs.trim() || currency})`}>{numInput('amount')}</Field>
            <Field label="הפסד מקסימלי שאני מוכן/ה לקבל בעסקה" hint="מה שיילך אם הסטופ יפגע">{numInput('maxLoss')}</Field>
            {!plan.intraday && (
              <Field label="אופק (ימי מסחר)"><Choice options={[[5, '5'], [20, '20'], [60, '60']]} value={plan.horizon} onChange={(h) => set({ horizon: h })} /></Field>
            )}
            <div className="mb-3">
              <span className="mb-1 block text-sm font-medium">סטופ</span>
              <Choice options={[['atr', 'לפי ATR'], ['pct', 'באחוזים'], ['price', 'מחיר ידני']]} value={plan.stopMode} onChange={(m) => set({ stopMode: m })} />
              <div className="mt-2">
                {plan.stopMode === 'atr' && <>{numInput('atrMult')}<span className="mt-1 block text-xs text-muted">מכפיל של ATR יומי (14 ימים){atrValue != null && <> · ATR כרגע <Num>{cs}{fmtPrice(atrValue)}</Num></>}{plan.intraday && ' · לעסקה ביום עדיף מכפיל קטן'}</span></>}
                {plan.stopMode === 'pct' && <>{numInput('stopPct')}<span className="mt-1 block text-xs text-muted">אחוז מתחת למחיר</span></>}
                {plan.stopMode === 'price' && numInput('stopPrice', { placeholder: 'מחיר סטופ' })}
              </div>
            </div>
            <div className="mb-3">
              <span className="mb-1 block text-sm font-medium">יעד</span>
              <Choice options={[['r1', '1R'], ['r2', '2R'], ['r3', '3R'], ['price', 'מחיר ידני']]} value={plan.targetMode === 'price' ? 'price' : `r${plan.targetR}`} onChange={(v) => (v === 'price' ? set({ targetMode: 'price' }) : set({ targetMode: 'r', targetR: Number(v.slice(1)) }))} />
              <div className="mt-2">
                {plan.targetMode === 'price' ? numInput('targetPrice', { placeholder: 'מחיר יעד' }) : <span className="block text-xs text-muted">R הוא ההפסד אם הסטופ נפגע. יעד 2R = רווח כפול מהסיכון.</span>}
              </div>
            </div>
          </div>

          {loadErr && <div className="mb-3"><ErrorBox>{loadErr}</ErrorBox></div>}
          {waiting && <Spinner label="טוענים נתוני עבר..." />}

          {!waiting && (
            <div className="rounded-xl bg-page p-3 lg:max-w-lg">
              <Row label="כניסה (המחיר עכשיו)">{money(price, cs)}</Row>
              {res.stop != null && <Row label="סטופ"><Num className="me-2 text-xs text-muted">{fmtPct(-res.stopPct, 1, false)}</Num>{money(res.stop, cs)}</Row>}
              {res.target != null && <Row label="יעד">{money(res.target, cs)}</Row>}
              {res.stop != null && <Row label="סיכון למניה">{money(res.riskPerShare, cs)}</Row>}
              {res.rr != null && <Row label="סיכוי מול סיכון"><Num>1 : {res.rr.toFixed(2).replace(/\.?0+$/, '')}</Num></Row>}
              {res.ok && (
                <>
                  <div className="my-1 border-t border-line" />
                  <Row label="כמה מניות" strong><Num>{res.shares}</Num></Row>
                  <Row label="עלות הקנייה">{money(res.cost, cs)}</Row>
                  <Row label="הפסד אם הסטופ נפגע"><span className="text-down">{money(-res.lossAtStop, cs)}</span></Row>
                  <Row label="רווח אם היעד מושג"><span className="text-up">{money(res.gainAtTarget, cs)}</span></Row>
                  <p className="mt-1 text-xs text-muted">{res.limitedBy === 'loss' ? 'הכמות נקבעה לפי ההפסד המקסימלי שהגדרתם.' : 'הכמות נקבעה לפי הסכום הפנוי (ההפסד בסטופ קטן ממה שהגדרתם).'}</p>
                </>
              )}
              {res.errors.map((e, i) => <p key={i} className="mt-2 rounded-lg bg-down-soft p-2 text-sm text-down">{e}</p>)}
            </div>
          )}

          {res.ok && !waiting && (
            <div className="mt-3 flex flex-wrap gap-2">
              <Button variant="ghost" busy={busy === 'buy'} onClick={buy}><Gamepad2 size={16} /> לקנות בתיק הדמה</Button>
              <Button variant="ghost" busy={busy === 'alert'} onClick={alerts}><Bell size={16} /> התראה בסטופ וביעד</Button>
              <Button variant="primary" busy={tmBusy} disabled={!bothReady} onClick={run}><Clock size={16} /> להריץ את מכונת הזמן</Button>
            </div>
          )}

          {tm && !tm.ok && <div className="mt-3"><ErrorBox>{tm.error}</ErrorBox></div>}
          {tm?.ok && (
            <div className="mt-4 space-y-3 rounded-xl border border-line p-3">
              <h4 className="font-bold">מכונת הזמן{tm.mode === 'intraday' ? ' – לאותו יום' : ` – ${tm.steps} ימי מסחר`}</h4>
              <Outcomes sim={tm.sim} cs={cs} entry={tm.entry} stop={tm.stop} target={tm.target} />
              <div className="rounded-xl bg-page p-3 text-sm">
                <div className="mb-1 font-bold">מה קרה בפועל בעבר</div>
                <div className="flex flex-wrap gap-x-4 gap-y-1">
                  <span>הגיעו ליעד: <Num className="font-bold text-up">{tm.history.target}</Num></span>
                  <span>נפגעו בסטופ: <Num className="font-bold text-down">{tm.history.stop}</Num></span>
                  <span>לא הגיעו לאף אחד: <Num className="font-bold">{tm.history.open}</Num></span>
                  <span className="text-muted">מתוך <Num>{tm.history.n}</Num> {tm.mode === 'intraday' ? 'ימי מסחר' : 'ימי כניסה'}</span>
                </div>
              </div>
              <p className="text-sm font-medium leading-relaxed">{tm.verdict.sim} {tm.verdict.history}</p>
              <p className="text-xs leading-relaxed text-muted">סימולציה סטטיסטית מהעבר – לא תחזית ולא ייעוץ השקעות. החישוב מניח שהעתיד דומה לעבר, ושנר שנוגע גם בסטופ וגם ביעד נספר כסטופ. קפיצות מחיר (פערים) וחדשות לא מובטחות להיות בו. נבדק על {tm.sim.runs.toLocaleString('en-US')} מסלולים ב-<Num>{tm.ms}</Num> מילישניות.</p>
            </div>
          )}
          <p className="mt-3 text-xs text-muted">כלי תכנון בלבד – לא ייעוץ השקעות.</p>
        </div>
      )}
    </Card>
  );
}
