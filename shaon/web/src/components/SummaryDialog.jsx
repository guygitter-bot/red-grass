// שליחת סיכום חודשי לעובד: העתקה, וואטסאפ, מייל, וקובץ CSV ל-Excel
import { useEffect, useMemo, useState } from 'react';
import { csvText, mailtoUrl, monthLabel, summaryText, whatsappUrl } from '../lib/clock';

export default function SummaryDialog({ employee, days, month, onClose }) {
  const text = useMemo(() => summaryText(employee, days, month), [employee, days, month]);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // אין הרשאה ללוח – אפשר לסמן ולהעתיק ידנית מתיבת הטקסט
    }
  };

  const download = () => {
    const blob = new Blob([csvText(employee, days, month)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `שעות-${employee.name}-${month}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const b = 'rounded-xl border border-line bg-card px-4 py-2.5 text-center text-sm font-bold hover:border-stamp';
  return (
    <div className="fixed inset-0 z-30 grid place-items-center bg-black/50 p-4" onClick={onClose}>
      <div role="dialog" aria-label="שליחת סיכום לעובד" onClick={(e) => e.stopPropagation()} className="punch max-h-[92dvh] w-full max-w-lg overflow-auto">
        <div className="punch-body flex flex-col gap-3 p-5">
          <h2 className="text-xl font-extrabold">
            סיכום ל{employee.name} · {monthLabel(month)}
          </h2>
          <textarea readOnly value={text} dir="rtl" rows={12} className="field w-full resize-y font-[inherit] text-sm leading-relaxed" />
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={copy} className={b}>
              {copied ? 'הועתק ✓' : 'העתקה'}
            </button>
            <a href={whatsappUrl(employee.phone, text)} target="_blank" rel="noreferrer" className={b}>
              וואטסאפ
            </a>
            <a href={mailtoUrl(employee.email, `שעות עבודה – ${monthLabel(month)}`, text)} className={b}>
              מייל
            </a>
            <button type="button" onClick={download} className={b}>
              הורדת קובץ ל-Excel
            </button>
          </div>
          {!employee.phone && <p className="text-xs text-muted">אין מספר טלפון לעובד – בוואטסאפ תבחרי איש קשר ידנית.</p>}
          <button type="button" onClick={onClose} className="self-start rounded-xl border border-line px-4 py-2 text-sm font-semibold">
            סגירה
          </button>
        </div>
      </div>
    </div>
  );
}
