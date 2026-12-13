// פריצות בוקר: מניות אמריקאיות שנסגרו מעל הגבוה של 15 הדקות הראשונות (מסחר יומי). כלי סינון בלבד, לא ייעוץ
import { fmtPrice } from '../lib/format';
import { stockLink, termLink } from '../lib/route';
import { Card, Num, SectionTitle } from './ui';

// שעה בשעון ישראל מתוך שניות Unix
export const ilTime = (sec) => new Intl.DateTimeFormat('he-IL', { timeZone: 'Asia/Jerusalem', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(sec * 1000));

function Row({ it }) {
  const { trigger } = it;
  return (
    <a href={stockLink(it.symbol)} className="block px-4 py-3 hover:bg-soft">
      <div className="flex items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-2">
          <span className="truncate font-medium"><bdi>{it.name || it.symbol}</bdi></span>
          <Num className="shrink-0 text-xs text-muted">{it.symbol}</Num>
        </span>
        <span className="shrink-0 rounded-lg bg-up-soft px-2 py-0.5 text-sm font-bold text-up"><Num>+{trigger.pct}%</Num> מעל הטווח</span>
      </div>
      <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted">
        <span>גבוה הטווח <Num>{fmtPrice(it.orHigh)}</Num></span>
        <span>פרצה ב-<Num>{ilTime(trigger.time)}</Num> ב-<Num>{fmtPrice(trigger.price)}</Num></span>
        {it.volRatio != null && <span>נפח <Num>×{it.volRatio}</Num> מהטווח</span>}
        <span>עכשיו <Num>{fmtPrice(it.last)}</Num> (<Num>{it.lastPct > 0 ? '+' : ''}{it.lastPct}%</Num>)</span>
      </div>
    </a>
  );
}

export default function OrbCard({ orb, open }) {
  let empty = null;
  if (!open?.us) empty = 'הבורסה בניו יורק סגורה – הסריקה רצה בשעות המסחר, 16:30 עד 23:00 שעון ישראל בערך';
  else if (!orb) empty = 'טווח הפתיחה (15 הדקות הראשונות) עוד לא הסתיים – הסריקה הראשונה תופיע כמה דקות אחרי';
  else if (!orb.items.length) empty = 'אין כרגע פריצות';
  const items = open?.us && orb ? orb.items : [];
  return (
    <div>
      <SectionTitle right={<a href={termLink('פריצת טווח פתיחה')} aria-label="מה זו פריצת טווח פתיחה?" className="flex h-7 w-7 items-center justify-center rounded-full border border-line text-sm text-muted hover:bg-soft">?</a>}>
        ⚡ פריצות בוקר (למסחר יומי)
      </SectionTitle>
      <p className="mb-2 rounded-xl border border-down/40 bg-down-soft px-3 py-2 text-xs font-medium text-down">
        מסחר יומי מסוכן במיוחד. זה רק כלי לסינון – לא המלצה ולא ייעוץ השקעות.
      </p>
      <Card className="divide-y divide-line p-0">
        {empty && <p className="p-4 text-center text-sm text-muted">{empty}</p>}
        {items.map((it) => <Row key={it.symbol} it={it} />)}
      </Card>
      {open?.us && orb && (
        <p className="mt-1 text-center text-xs text-muted">
          נסרקו {orb.scanned} מניות · עודכן ב-<Num>{ilTime(orb.t / 1000)}</Num>{orb.note ? ` · ${orb.note}` : ''}
        </p>
      )}
    </div>
  );
}
