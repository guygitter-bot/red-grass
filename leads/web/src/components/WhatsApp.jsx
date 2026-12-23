// הודעת וואטסאפ מוכנה: בוחרים נוסח, עורכים, ונפתח וואטסאפ. האפליקציה לא שולחת לבד
import { useState } from 'react';
import { fillTemplate, waLink } from '../lib/desk';
import { Sheet, TextField } from './ui';

export function WhatsApp({ lead, settings, me, update, onClose }) {
  const [text, setText] = useState(settings.templates[0] ? fillTemplate(settings.templates[0].text, lead, me.name) : '');
  return (
    <Sheet title={`וואטסאפ אל ${lead.name || 'הלקוח'}`} onClose={onClose}>
      <div className="mb-4 flex flex-wrap gap-2">
        {settings.templates.map((t) => <button key={t.id} type="button" className="btn btn-sm" onClick={() => setText(fillTemplate(t.text, lead, me.name))}>{t.name}</button>)}
      </div>
      <TextField area label="ההודעה" value={text} onChange={setText} />
      <a className="btn btn-main mt-4 w-full" href={waLink(lead.phone, text)} target="_blank" rel="noreferrer" onClick={() => { update(lead.id, { kind: 'whatsapp', note: text }); onClose(); }}>לפתוח בוואטסאפ</a>
    </Sheet>
  );
}
