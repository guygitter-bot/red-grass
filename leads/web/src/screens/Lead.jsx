import { useEffect, useState } from 'react';
import { ContactSheet } from '../components/ContactSheet';
import Icon from '../components/Icon';
import { SelectField, Sheet, StageTag, TextField, useBusy, useToast } from '../components/ui';
import { WhatsApp } from '../components/WhatsApp';
import { api } from '../lib/api';
import { answerText, money, prettyPhone, sourceName, stageOf, toLocalInput, when } from '../lib/desk';
import { go } from '../lib/route';

const KIND = { created: 'plus', note: 'edit', call: 'phone', whatsapp: 'chat', meeting: 'user', status: 'next', assign: 'user', follow: 'clock', followDone: 'check' };
const LOG_AS = [['note', 'הערה'], ['call', 'שיחה'], ['meeting', 'פגישה']];

function logTitle(x) {
  if (x.kind === 'status') return `עבר לשלב "${x.text}"`;
  if (x.kind === 'assign') return x.text === 'בלי שיוך' ? 'השיוך בוטל' : `שויך אל ${x.text}`;
  if (x.kind === 'follow') return `נקבעה תזכורת ל${when(Number(x.text))}`;
  if (x.kind === 'followDone') return 'התזכורת סומנה כטופלה';
  if (x.kind === 'whatsapp') return 'נפתחה הודעת וואטסאפ';
  if (x.kind === 'call') return 'שיחה';
  if (x.kind === 'meeting') return 'פגישה';
  return x.kind === 'created' ? x.text : '';
}

function presets() {
  const at = (days, h) => {
    const d = new Date();
    d.setDate(d.getDate() + days);
    d.setHours(h, 0, 0, 0);
    return d.getTime();
  };
  const list = [['מחר בבוקר', at(1, 10)], ['מחר אחר הצהריים', at(1, 16)], ['בעוד שבוע', at(7, 10)]];
  if (new Date().getHours() < 16) list.unshift(['היום ב־17:00', at(0, 17)]);
  return list;
}

function FollowUp({ lead, onSave, onClose }) {
  const [at, setAt] = useState(toLocalInput(lead.followUp?.at || presets()[0][1]));
  const [text, setText] = useState(lead.followUp?.text || '');
  return (
    <Sheet title="מתי לחזור?" onClose={onClose}>
      <div className="mb-4 flex flex-wrap gap-2">{presets().map(([name, t]) => <button key={name} type="button" className="btn btn-sm" aria-pressed={toLocalInput(t) === at} onClick={() => setAt(toLocalInput(t))}>{name}</button>)}</div>
      <div className="grid gap-4">
        <TextField label="תאריך ושעה" type="datetime-local" value={at} onChange={setAt} />
        <TextField label="על מה" value={text} onChange={setText} placeholder="לשלוח השוואת מחירים" />
        <button type="button" className="btn btn-main" disabled={!at} onClick={() => onSave({ at: new Date(at).getTime(), text })}>לקבוע תזכורת</button>
      </div>
    </Sheet>
  );
}

export default function Lead(desk) {
  const { route, settings, members, me, manager, refresh, update } = desk;
  const toast = useToast();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState('');
  const [note, setNote] = useState('');
  const [kind, setKind] = useState('note');
  const [busy, run] = useBusy();
  const load = () => api('/lead', { id: route.id }).then(setData, (e) => setError(e.message));
  const row = desk.leads.find((l) => l.id === route.id);
  useEffect(() => {
    load();
  }, [route.id, row?.updatedAt]);

  if (error) return <div className="py-10"><h1 className="text-2xl">{error}</h1><a className="btn mt-5" href="#/leads">לכל הלידים</a></div>;
  if (!data) return <div className="h-80 rounded-md bg-card" aria-label="טוען" />;
  const { lead, related } = data;
  const stage = stageOf(settings, lead.status);
  const patch = async (p, message) => {
    const next = await update(lead.id, p);
    if (next) {
      setData((d) => ({ ...d, lead: next }));
      if (message) toast(message);
    }
    return next;
  };
  const who = (id) => members.find((m) => m.id === id)?.name || '';
  const late = lead.followUp && lead.followUp.at <= Date.now();

  return (
    <>
      <a href="#/leads" className="-ms-2 mb-3 inline-flex min-h-11 items-center gap-1 px-2 no-underline hover:underline"><Icon name="back" size={20} />לכל הלידים</a>
      <header className="mb-6 flex flex-wrap items-end gap-x-6 gap-y-4">
        <span className="num num-big rounded-[28px] bg-ticket px-5 py-6 text-[4rem] text-on-ticket">{lead.no}</span>
        <div className="min-w-0 grow">
          <h1 className="text-[2.1rem] break-words sm:text-[2.5rem]">{lead.name || 'בלי שם'}</h1>
          <p className="mt-1 text-muted">{lead.formTitle || 'נוסף ידנית'}{lead.formTitle && lead.source ? `, דרך ${sourceName(lead.source)}` : ''}. {when(lead.createdAt)}</p>
        </div>
        <div className="flex w-full flex-wrap gap-2 sm:w-auto">
          {lead.phone && <a className="btn btn-main grow sm:grow-0" href={`tel:${lead.phone}`}><Icon name="phone" /><span dir="ltr">{prettyPhone(lead.phone)}</span></a>}
          {lead.phone && <button type="button" className="btn grow sm:grow-0" onClick={() => setOpen('wa')}><Icon name="chat" />וואטסאפ</button>}
          {lead.email && <a className="btn grow sm:grow-0" href={`mailto:${lead.email}`}><Icon name="mail" />מייל</a>}
        </div>
      </header>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:gap-10">
        <div className="grid content-start gap-7">
          <div className="grid grid-cols-2 gap-4">
            <SelectField label="שלב" value={lead.status} onChange={(status) => patch({ status })} options={settings.stages.map((s) => [s.id, s.name])} />
            {manager
              ? <SelectField label="מטפל" value={lead.assignee} onChange={(assignee) => patch({ assignee })} options={[['', 'בלי שיוך'], ...members.map((m) => [m.id, m.name])]} />
              : <div className="self-end pb-3"><StageTag settings={settings} stage={stage} /></div>}
          </div>

          <section>
            <h2 className="mb-2 text-xl">תזכורת</h2>
            {lead.followUp ? (
              <div className="rounded-[28px] bg-card p-5">
                <p className={`font-medium ${late ? 'text-late' : ''}`}>{late ? 'היה צריך לחזור ' : 'לחזור '}{when(lead.followUp.at)}</p>
                {lead.followUp.text && <p>{lead.followUp.text}</p>}
                <div className="mt-3 flex gap-2"><button type="button" className="btn btn-sm" onClick={() => patch({ followUp: null }, 'התזכורת טופלה')}><Icon name="check" size={18} />טופל</button><button type="button" className="btn btn-sm" onClick={() => setOpen('follow')}>לדחות או לשנות</button></div>
              </div>
            ) : <button type="button" className="btn" onClick={() => setOpen('follow')}><Icon name="clock" />לקבוע מתי לחזור</button>}
          </section>

          <section>
            <div className="mb-1 flex items-center justify-between"><h2 className="text-xl">הפרטים</h2><button type="button" className="btn-icon" onClick={() => setOpen('edit')} aria-label="עריכת פרטים"><Icon name="edit" /></button></div>
            <dl className="rounded-[28px] bg-card px-5 py-1">
              {[...(lead.value ? [['שווי משוער', money(lead.value)]] : []), ...(lead.tags.length ? [['תגיות', lead.tags.join(', ')]] : []), ...(lead.answers.length ? lead.answers.map((a) => [a.label, answerText(a), a.type]) : [['טלפון', prettyPhone(lead.phone)], ['מייל', lead.email]].filter((x) => x[1]))].map(([label, value, type], i) => (
                <div key={i} className="border-b border-line py-3 last:border-0"><dt className="text-sm text-muted">{label}</dt><dd className="font-medium break-words whitespace-pre-line">{['phone', 'email'].includes(type) ? <bdi dir="ltr">{value}</bdi> : value}</dd></div>
              ))}
            </dl>
          </section>

          {related.length > 0 && (
            <section><h2 className="mb-1 text-xl">פניות נוספות מאותו טלפון</h2>
              <ul className="rounded-[28px] bg-card p-2">{related.map((l) => <li key={l.id}><a href={`#/lead/${l.id}`} className="flex min-h-16 items-center gap-3 rounded-md px-3 py-2 no-underline transition-colors hover:bg-soft"><span className="num num-chip">{l.no}</span><span className="grow truncate">{l.formTitle || 'נוסף ידנית'}<span className="block text-sm text-muted">{when(l.createdAt)}</span></span><StageTag settings={settings} stage={stageOf(settings, l.status)} /></a></li>)}</ul>
            </section>
          )}
          {manager && <button type="button" className="btn btn-sm btn-danger justify-self-start" onClick={() => setOpen('delete')}><Icon name="trash" size={18} />למחוק את הליד</button>}
        </div>

        <section>
          <h2 className="mb-3 text-xl">מה קרה עד עכשיו</h2>
          <form className="mb-5" onSubmit={(e) => { e.preventDefault(); run(async () => { if (await patch({ note, kind })) { setNote(''); setKind('note'); } }); }}>
            <textarea aria-label="הערה חדשה" className="input" placeholder="מה סוכם? מה חשוב לזכור?" value={note} onChange={(e) => setNote(e.target.value)} />
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {LOG_AS.map(([k, name]) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)} className={`min-h-11 rounded-full px-4 font-medium transition-colors ${kind === k ? 'bg-ink text-page' : 'bg-card hover:bg-soft'}`}>{name}</button>)}
              <button type="submit" className="btn btn-sm btn-main ms-auto" disabled={busy || !note.trim()}>לרשום</button>
            </div>
          </form>
          <ol className="rounded-[28px] bg-card px-5 py-1">
            {[...lead.log].reverse().map((x, i) => (
              <li key={`${x.at}-${i}`} className="flex gap-3 border-b border-line py-3 last:border-0">
                <Icon name={KIND[x.kind] || 'edit'} size={20} className="mt-0.5 text-muted" />
                <div className="min-w-0 grow">
                  {logTitle(x) && <p className="font-medium">{logTitle(x)}</p>}
                  {['note', 'call', 'meeting', 'whatsapp'].includes(x.kind) && x.text && <p className="break-words whitespace-pre-line">{x.text}</p>}
                  <p className="text-sm text-muted">{when(x.at)}{who(x.by) ? `, ${who(x.by)}` : ''}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>
      </div>

      {open === 'wa' && <WhatsApp lead={lead} settings={settings} me={me} update={async (id, p) => patch(p)} onClose={() => setOpen('')} />}
      {open === 'follow' && <FollowUp lead={lead} onClose={() => setOpen('')} onSave={async (followUp) => { if (await patch({ followUp }, `תזכורת נקבעה ל${when(followUp.at)}`)) setOpen(''); }} />}
      {open === 'edit' && <ContactSheet lead={lead} onClose={() => setOpen('')} onSaved={(l) => { setData((d) => ({ ...d, lead: l })); setOpen(''); refresh(); }} />}
      {open === 'delete' && (
        <Sheet title="למחוק את הליד?" onClose={() => setOpen('')}>
          <p>כל הפרטים, התשובות וההערות של {lead.name || 'הליד'} יימחקו לתמיד. אי אפשר לשחזר.</p>
          <div className="mt-5 flex gap-2"><button type="button" className="btn btn-danger" disabled={busy} onClick={() => run(async () => { await api('/lead/delete', { id: lead.id }); go('leads'); toast('הליד נמחק'); await refresh(); })}>למחוק לתמיד</button><button type="button" className="btn" onClick={() => setOpen('')}>להשאיר</button></div>
        </Sheet>
      )}
    </>
  );
}
