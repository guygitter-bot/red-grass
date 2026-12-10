// פרטי עובד: שם, טלפון (לוואטסאפ), מייל, שכר לשעה (לא חובה) והסרה בשתי לחיצות
import { useState } from 'react';
import Icon from './Icon';
import Modal from './Modal';

export default function EmployeeDialog({ employee, onSave, onDelete, onClose }) {
  const [f, setF] = useState({ name: employee.name, phone: employee.phone, email: employee.email, rate: employee.rate ?? '' });
  const [sure, setSure] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const save = (e) => {
    e.preventDefault();
    onSave({ ...employee, name: f.name.trim(), phone: f.phone.trim(), email: f.email.trim(), rate: f.rate === '' ? null : Number(f.rate) });
  };

  const lab = 'flex flex-col gap-1.5 text-sm font-semibold';
  return (
    <Modal title="פרטי עובד" onClose={onClose}>
      <form onSubmit={save} className="flex flex-col gap-4">
        <label className={lab}>
          שם
          <input value={f.name} onChange={set('name')} maxLength={60} className="field" autoFocus />
        </label>
        <label className={lab}>
          טלפון (לשליחה בוואטסאפ)
          <input value={f.phone} onChange={set('phone')} maxLength={80} inputMode="tel" dir="ltr" className="field text-end" placeholder="050-0000000" />
        </label>
        <label className={lab}>
          מייל
          <input value={f.email} onChange={set('email')} maxLength={80} inputMode="email" dir="ltr" className="field text-end" />
        </label>
        <label className={lab}>
          שכר לשעה, ₪ (לא חובה)
          <input value={f.rate} onChange={set('rate')} inputMode="decimal" type="number" min="0" step="0.5" className="field" />
        </label>
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button disabled={!f.name.trim()} className="btn btn-primary">
            שמירה
          </button>
          <button type="button" onClick={onClose} className="btn">
            ביטול
          </button>
          <button type="button" onClick={() => (sure ? onDelete(employee) : setSure(true))} className={`btn ms-auto ${sure ? 'btn-danger' : 'text-bad'}`}>
            <Icon name="trash" size={18} />
            {sure ? 'בטוחה? ללחוץ שוב להסרה' : 'הסרת עובד'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
