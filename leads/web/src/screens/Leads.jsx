import { useEffect, useMemo, useState } from 'react';
import Icon from '../components/Icon';
import { ContactSheet } from '../components/ContactSheet';
import { Empty, Head, StageTag, stageTint, useBusy, useToast } from '../components/ui';
import { allLeads } from '../lib/api';
import { ago, before, download, filterLeads, money, prettyPhone, sourceName, stageOf, toCsv, when } from '../lib/desk';
import { go } from '../lib/route';

const PAGE = 60;

function Board({ leads, desk }) {
  const { settings, update, members } = desk;
  const [over, setOver] = useState('');
  return (
    <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-4 sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0">
      {settings.stages.map((s) => {
        const list = leads.filter((l) => l.status === s.id);
        const sum = list.reduce((n, l) => n + l.value, 0);
        return (
          <section key={s.id} aria-label={s.name} className={`w-[270px] shrink-0 snap-start rounded-[28px] p-2 lg:w-auto lg:min-w-[190px] lg:flex-1 ${over === s.id ? 'bg-[rgb(6_28_72/0.8)]' : 'bg-[rgb(6_28_72/0.45)]'}`}
            onDragOver={(e) => { e.preventDefault(); setOver(s.id); }} onDragLeave={() => setOver('')}
            onDrop={(e) => { e.preventDefault(); setOver(''); const id = e.dataTransfer.getData('text/plain'); if (leads.some((l) => l.id === id && l.status !== s.id)) update(id, { status: s.id }); }}>
            <h2 className={`flex items-center justify-between rounded-full px-4 py-2 text-base ${stageTint(settings, s)}`}>{s.name}<span className="num text-base">{list.length}</span></h2>
            {sum > 0 && <p className="px-2.5 pt-1.5 text-sm text-muted">{money(sum)}</p>}
            <ul className="mt-2 grid gap-2">
              {list.slice(0, PAGE).map((l) => (
                <li key={l.id} draggable onDragStart={(e) => e.dataTransfer.setData('text/plain', l.id)} className="cursor-grab rounded-md bg-card p-4 active:cursor-grabbing">
                  <a href={`#/lead/${l.id}`} className="block no-underline" draggable={false}>
                    <span className="flex items-start justify-between gap-2"><span className="font-medium break-words">{l.name || prettyPhone(l.phone)}</span><span className="num mt-1 text-sm text-muted">{l.no}</span></span>
                    <span className="mt-0.5 block text-sm text-muted">{l.followUp ? `לחזור ${when(l.followUp.at)}` : before(l.createdAt)}</span>
                    {l.assignee && <span className="block text-sm text-muted">{members.find((m) => m.id === l.assignee)?.name}</span>}
                  </a>
                  <select aria-label={`השלב של ${l.name}`} className="mt-2 min-h-11 w-full rounded-full bg-soft px-3 text-sm lg:hidden" value={l.status} onChange={(e) => update(l.id, { status: e.target.value })}>
                    {settings.stages.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                  </select>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

export default function Leads(desk) {
  const { leads, settings, forms, members, manager, route, refresh } = desk;
  const board = route.id === 'board';
  const [f, setF] = useState({ q: '', status: '', form: route.q?.get('form') || '', assignee: '', source: '' });
  const [more, setMore] = useState(!!f.form);
  const [limit, setLimit] = useState(PAGE);
  const [adding, setAdding] = useState(false);
  const [busy, run] = useBusy();
  const toast = useToast();
  const shown = useMemo(() => filterLeads(leads, f), [leads, f]);
  const base = useMemo(() => filterLeads(leads, { ...f, status: '' }), [leads, f]);
  const now = Date.now();
  useEffect(() => {
    setLimit(PAGE);
  }, [f]);

  const exportAll = () => run(async () => {
    const ids = new Set(shown.map((l) => l.id));
    const full = (await allLeads(true)).filter((l) => ids.has(l.id));
    download(`לידים ${new Date().toLocaleDateString('he-IL').replaceAll('.', '-')}.csv`, toCsv(full, settings, members));
    toast(`הורדו ${full.length} לידים לקובץ שנפתח ב-Excel`);
  });

  const sources = [...new Set(leads.map((l) => l.source || 'direct'))];
  const pick = (key, label, options) => (
    <select key={key} aria-label={label} className="input min-h-12! py-2! sm:w-auto!" value={f[key]} onChange={(e) => setF({ ...f, [key]: e.target.value })}>
      <option value="">{label}</option>{options.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
    </select>
  );

  return (
    <>
      <Head title="לידים">
        <a className="btn btn-sm" href={board ? '#/leads' : '#/leads/board'}><Icon name={board ? 'leads' : 'board'} size={20} />{board ? 'רשימה' : 'לוח שלבים'}</a>
        {manager && leads.length > 0 && <button type="button" className="btn btn-sm" onClick={exportAll} disabled={busy}><Icon name="excel" size={20} />{busy ? 'מכין…' : 'Excel'}</button>}
        <button type="button" className="btn btn-sm btn-main" onClick={() => setAdding(true)}><Icon name="plus" size={20} />ליד חדש</button>
      </Head>

      {leads.length === 0 ? <Empty title="עוד אין לידים">כל מי שממלא טופס מופיע כאן לבד. אפשר גם להוסיף ידנית מישהו שהתקשר.</Empty> : (
        <>
          <div className="mb-4 flex gap-2">
            <div className="relative grow">
              <Icon name="search" className="pointer-events-none absolute top-4 right-4 text-[#4b5f80] [text-shadow:none] dark:text-[#b3c4de]" />
              <input type="search" aria-label="חיפוש" className="input rounded-full! border-transparent! ps-12!" placeholder="שם, טלפון, מספר או תגית" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} />
            </div>
            <button type="button" className="btn" aria-expanded={more} onClick={() => setMore(!more)}><Icon name="filter" /><span className="hidden sm:inline">סינון</span></button>
          </div>
          {more && (
            <div className="mb-4 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
              {pick('form', 'כל הטפסים', forms.map((x) => [x.id, x.title]))}
              {pick('source', 'כל המקורות', sources.map((s) => [s, sourceName(s === 'direct' ? '' : s)]))}
              {manager && pick('assignee', 'כל הצוות', [['none', 'בלי שיוך'], ...members.map((m) => [m.id, m.name])])}
              {(f.form || f.source || f.assignee) && <button type="button" className="btn btn-sm" onClick={() => setF({ ...f, form: '', source: '', assignee: '' })}>לנקות</button>}
            </div>
          )}
          {board ? <Board leads={shown} desk={desk} /> : (
            <>
              <div className="-mx-4 mb-2 flex gap-1.5 overflow-x-auto px-4 pb-2 sm:mx-0 sm:flex-wrap sm:px-0" role="group" aria-label="סינון לפי שלב">
                {[{ id: '', name: 'הכול' }, ...settings.stages].map((s) => {
                  const n = s.id ? base.filter((l) => l.status === s.id).length : base.length;
                  const on = f.status === s.id;
                  return <button key={s.id} type="button" aria-pressed={on} onClick={() => setF({ ...f, status: s.id })} className={`flex min-h-11 shrink-0 items-center gap-2 rounded-full px-4 font-medium transition-colors ${on ? 'picked' : 'bg-card hover:bg-soft'}`}>{s.name}<span className="num text-sm opacity-65">{n}</span></button>;
                })}
              </div>
              <ul className="rounded-[28px] bg-card p-2">
                {shown.slice(0, limit).map((l) => {
                  const late = l.followUp && l.followUp.at <= now && stageOf(settings, l.status).kind === 'open';
                  return (
                    <li key={l.id}>
                      <a href={`#/lead/${l.id}`} className="grid min-h-[76px] grid-cols-[auto_1fr_auto] items-center gap-x-3 rounded-md px-3 py-2.5 no-underline transition-colors hover:bg-soft lg:grid-cols-[3.4rem_1.3fr_1fr_1fr_9rem_9rem] lg:gap-x-5">
                        <span className="num num-chip">{l.no}</span>
                        <span className="min-w-0"><span className="block truncate font-medium">{l.name || 'בלי שם'}</span><span className="block truncate text-sm text-muted"><bdi dir="ltr">{prettyPhone(l.phone) || l.email}</bdi></span></span>
                        <span className="hidden min-w-0 lg:block"><span className="block truncate">{l.formTitle || 'נוסף ידנית'}</span><span className="block truncate text-sm text-muted">{sourceName(l.source)}</span></span>
                        <span className="hidden min-w-0 truncate lg:block">{members.find((m) => m.id === l.assignee)?.name || <span className="text-muted">בלי שיוך</span>}{l.value > 0 && <span className="block text-sm text-muted">{money(l.value)}</span>}</span>
                        <span className={`hidden text-sm lg:block ${late ? 'font-medium text-late' : 'text-muted'}`}>{l.followUp ? `לחזור ${when(l.followUp.at, now)}` : before(l.createdAt, now)}</span>
                        <span className="text-end"><StageTag settings={settings} stage={stageOf(settings, l.status)} /><span className={`mt-1 block text-sm lg:hidden ${late ? 'font-medium text-late' : 'text-muted'}`}>{late ? 'לחזור עכשיו' : ago(l.createdAt, now)}</span></span>
                      </a>
                    </li>
                  );
                })}
                {!shown.length && <li className="py-8 text-muted">אין לידים שמתאימים לסינון הזה.</li>}
              </ul>
              {shown.length > limit && <button type="button" className="btn mt-4" onClick={() => setLimit(limit + PAGE)}>להציג עוד ({shown.length - limit})</button>}
            </>
          )}
        </>
      )}
      {adding && <ContactSheet onClose={() => setAdding(false)} onSaved={async (l) => { setAdding(false); await refresh(); go(`lead/${l.id}`); }} />}
    </>
  );
}
