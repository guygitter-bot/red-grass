// פרטי עובד: שם, טלפון (לוואטסאפ), מייל, שכר לשעה (לא חובה) והסרה בשתי לחיצות
import { useEffect, useState } from 'react';

export default function EmployeeDialog({ employee, onSave, onDelete, onClose }) {
  const [f, setF] = useState({ name: employee.name, phone: employee.phone, email: employee.email, rate: employee.rate ?? '' });
  const [sure, setSure] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  const save = (e) => {
    e.preventDefault();
    onSave({ ...employee, name: f.name.trim(), phone: f.phone.trim(), email: f.email.trim(), rate: f.rate === '' ? null : Number(f.rate) });
  };

  return (
    <div className="fixed inset-0 z-30 grid place-items-center bg-black/50 p-4" onClick={onClose}>
      <form role="dialog" aria-label="פרטי עובד" onSubmit={save} onClick={(e) => e.stopPropagation()} className="punch max-h-[92dvh] w-full max-w-md overflow-auto">
        <div className="punch-body flex flex-col gap-3 p-5">
          <h2 className="text-xl font-extrabold">פרטי עובד</h2>
          <label className="flex flex-col gap-1 text-sm font-semibold">
            שם
            <input value={f.name} onChange={set('name')} maxLength={60} className="field text-base" autoFocus />
          </label>
          <label className="flex flex-col gap-1 text-sm font-semibold">
            טלפון (לשליחה בוואטסאפ)
            <input value={f.phone} onChange={set('phone')} maxLength={80} inputMode="tel" dir="ltr" className="field text-base" placeholder="050-0000000" />
          </label>
          <label className="flex flex-col gap-1 text-sm font-semibold">
            מייל
            <input value={f.email} onChange={set('email')} maxLength={80} inputMode="email" dir="ltr" className="field text-base" />
          </label>
          <label className="flex flex-col gap-1 text-sm font-semibold">
            שכר לשעה, ₪ (לא חובה)
            <input value={f.rate} onChange={set('rate')} inputMode="decimal" type="number" min="0" step="0.5" className="field text-base" />
          </label>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button disabled={!f.name.trim()} className="rounded-xl bg-stamp px-5 py-2.5 font-bold text-white disabled:opacity-50 dark:text-[#12121c]">
              שמירה
            </button>
            <button type="button" onClick={onClose} className="rounded-xl border border-line px-4 py-2.5 font-semibold">
              ביטול
            </button>
            <button
              type="button"
              onClick={() => (sure ? onDelete(employee) : setSure(true))}
              className={`ms-auto rounded-xl border px-4 py-2.5 text-sm font-semibold ${sure ? 'border-bad bg-bad text-white dark:text-[#12121c]' : 'border-line text-bad'}`}
            >
              {sure ? 'בטוחה? ללחוץ שוב להסרה' : 'הסרת עובד'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
