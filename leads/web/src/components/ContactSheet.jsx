// ליד חדש ידני / תיקון פרטי הקשר
import { useState } from 'react';
import { api } from '../lib/api';
import { Sheet, TextField, useBusy } from './ui';

export function ContactSheet({ lead, onClose, onSaved }) {
  const [v, setV] = useState({ name: lead?.name || '', phone: lead?.phone || '', email: lead?.email || '', value: lead?.value || '', tags: (lead?.tags || []).join(', '), source: lead?.source || '' });
  const [busy, run] = useBusy();
  const set = (k) => (x) => setV({ ...v, [k]: x });
  const save = (e) => {
    e.preventDefault();
    run(async () => onSaved((await api('/lead/save', { ...v, id: lead?.id, tags: v.tags.split(','), value: Number(v.value) || 0 })).lead));
  };
  return (
    <Sheet title={lead ? 'עריכת פרטים' : 'ליד חדש'} onClose={onClose}>
      <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
        <TextField className="sm:col-span-2" label="שם" value={v.name} onChange={set('name')} autoFocus />
        <TextField label="טלפון" type="tel" dir="ltr" value={v.phone} onChange={set('phone')} />
        <TextField label="מייל" type="email" dir="ltr" value={v.email} onChange={set('email')} />
        <TextField label="שווי משוער בשקלים" inputMode="numeric" dir="ltr" value={v.value} onChange={(x) => set('value')(x.replace(/[^\d.]/g, ''))} />
        <TextField label="תגיות" hint="מפרידים בפסיק" value={v.tags} onChange={set('tags')} />
        <button type="submit" className="btn btn-main sm:col-span-2" disabled={busy}>{busy ? 'שומר…' : lead ? 'לשמור' : 'להוסיף את הליד'}</button>
      </form>
    </Sheet>
  );
}
