// שליחת סיכום חודשי לעובד: העתקה, וואטסאפ, מייל, וקובץ CSV ל-Excel
import { useMemo, useState } from 'react';
import Icon from './Icon';
import Modal from './Modal';
import { csvText, mailtoUrl, monthLabel, summaryText, whatsappUrl } from '../lib/clock';

export default function SummaryDialog({ employee, days, month, onClose }) {
  const text = useMemo(() => summaryText(employee, days, month), [employee, days, month]);
  const [copied, setCopied] = useState(false);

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
    a.download = `hours-${month}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <Modal title={`סיכום ל${employee.name} · ${monthLabel(month)}`} label="שליחת סיכום לעובד" onClose={onClose} wide>
      <div className="flex flex-col gap-4">
        <textarea readOnly value={text} dir="rtl" rows={11} className="field w-full resize-y leading-relaxed" />
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={copy} className="btn">
            <Icon name={copied ? 'check' : 'copy'} size={18} />
            {copied ? 'הועתק' : 'העתקה'}
          </button>
          <a href={whatsappUrl(employee.phone, text)} target="_blank" rel="noreferrer" className="btn btn-primary">
            <Icon name="chat" size={18} />
            וואטסאפ
          </a>
          <a href={mailtoUrl(employee.email, `שעות עבודה – ${monthLabel(month)}`, text)} className="btn">
            <Icon name="mail" size={18} />
            מייל
          </a>
          <button type="button" onClick={download} className="btn">
            <Icon name="download" size={18} />
            קובץ ל-Excel
          </button>
        </div>
        {!employee.phone && <p className="text-sm text-muted">אין מספר טלפון לעובד – בוואטסאפ תבחרי איש קשר ידנית.</p>}
      </div>
    </Modal>
  );
}
