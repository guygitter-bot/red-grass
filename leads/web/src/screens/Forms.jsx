import { useEffect, useRef, useState } from 'react';
import qrcode from 'qrcode-generator';
import Icon from '../components/Icon';
import { Empty, Head, Sheet, TextField, copyText, useBusy, useToast } from '../components/ui';
import { api, isDemo } from '../lib/api';
import { SOURCES, formLink, sourceName } from '../lib/desk';
import { cleanSource } from '../lib/model';
import { STARTERS } from '../lib/starters';

const SHEET = { blue: 'bg-[#b5ccff]', pink: 'bg-[#ffc2d9]', yellow: 'bg-[#ffd52e]', green: 'bg-[#a9e6c3]', white: 'bg-[#e4e7ee]' };

function Qr({ url, name }) {
  const ref = useRef(null);
  useEffect(() => {
    const qr = qrcode(0, 'M');
    qr.addData(url);
    qr.make();
    const n = qr.getModuleCount();
    const px = 12;
    const c = ref.current;
    c.width = c.height = (n + 8) * px;
    const g = c.getContext('2d');
    g.fillStyle = '#fff';
    g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#14161b';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) g.fillRect((x + 4) * px, (y + 4) * px, px, px);
  }, [url]);
  const save = () => Object.assign(document.createElement('a'), { href: ref.current.toDataURL('image/png'), download: `ברקוד ${name}.png` }).click();
  return <div className="flex items-center gap-4"><canvas ref={ref} role="img" aria-label="ברקוד לטופס" className="w-36 rounded-sm" /><div><p>הברקוד מוביל לטופס. מתאים לשלט, לפלייר או לכרטיס ביקור.</p><button type="button" className="btn btn-sm mt-3" onClick={save}>להוריד תמונה</button></div></div>;
}

function Share({ form, onClose }) {
  const toast = useToast();
  const [custom, setCustom] = useState('');
  const copy = async (src) => {
    await copyText(formLink(form.id, src));
    toast(src ? `הועתק קישור ל${sourceName(src)}` : 'הקישור הועתק');
  };
  const wa = `https://wa.me/?text=${encodeURIComponent(`${form.title}\n${formLink(form.id, 'wa')}`)}`;
  return (
    <Sheet title={`לשתף את "${form.title}"`} onClose={onClose}>
      {isDemo() && <p className="mb-4 text-muted">זו מערכת לדוגמה: הקישור פותח את הטופס, אבל מה שממלאים במכשיר אחר לא מגיע לכאן. כדי לראות ליד נכנס, ממלאים את הטופס בדפדפן הזה.</p>}
      {!form.active && <p className="mb-4 font-medium text-late">הטופס סגור כרגע. מי שיפתח את הקישור לא יוכל למלא.</p>}
      <a className="btn btn-main w-full" href={wa} target="_blank" rel="noreferrer"><Icon name="chat" />לשלוח בוואטסאפ</a>
      <h3 className="mt-6 text-lg">קישור נפרד לכל מקום</h3>
      <p className="text-muted">כך רואים בסיכום מאיפה הגיע כל ליד.</p>
      <ul className="mt-2">
        {SOURCES.filter((s) => s.id !== 'qr').map((s) => <li key={s.id} className="flex items-center justify-between border-b border-line py-1"><span>{s.name}</span><button type="button" className="btn-icon w-auto! gap-2 px-3 font-medium" style={{ display: 'inline-flex', alignItems: 'center' }} onClick={() => copy(s.id)}><Icon name="copy" size={20} />להעתיק</button></li>)}
      </ul>
      <form className="mt-4 flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); copy(cleanSource(custom)); }}>
        <TextField className="grow" label="מקום אחר" placeholder="עלון השכונה" value={custom} onChange={setCustom} />
        <button type="submit" className="btn" disabled={!cleanSource(custom)}>להעתיק</button>
      </form>
      <div className="mt-6"><Qr url={formLink(form.id, 'qr')} name={form.title} /></div>
    </Sheet>
  );
}

export default function Forms({ forms, refresh, leads }) {
  const toast = useToast();
  const [share, setShare] = useState(null);
  const [picking, setPicking] = useState(false);
  const [removing, setRemoving] = useState(null);
  const [busy, run] = useBusy();
  const toggle = (f) => run(async () => { await api('/form/save', { ...f, active: !f.active }); await refresh(); toast(f.active ? 'הטופס נסגר. הלידים נשארו' : 'הטופס פתוח שוב'); });
  const picker = (
    <ul className="grid gap-2 sm:grid-cols-2">
      {STARTERS.map((s) => <li key={s.id}><a href={`#/form/new-${s.id}`} className={`paper flex min-h-28 flex-col justify-end rounded-[24px] p-5 no-underline outline-offset-2 hover:outline-3 hover:outline-ink ${SHEET[s.form.color]}`}><span className="text-lg font-bold">{s.name}</span><span>{s.note}</span></a></li>)}
    </ul>
  );
  return (
    <>
      <Head title="טפסים">{forms.length > 0 && <button type="button" className="btn btn-sm btn-main" onClick={() => setPicking(true)}><Icon name="plus" size={20} />טופס חדש</button>}</Head>
      {!forms.length && <><Empty title="בוחרים נקודת התחלה">כל טופס אפשר לשנות אחר כך: שאלות, צבע ונוסחים.</Empty>{picker}</>}
      <ul className="grid gap-4">
        {forms.map((f) => {
          const s = f.stats;
          const rate = s.views ? Math.min(100, Math.round((s.submits / s.views) * 100)) : 0;
          return (
            <li key={f.id} className="grid overflow-hidden rounded-[28px] bg-card sm:grid-cols-[150px_1fr]">
              <a href={`#/form/${f.id}`} aria-label={`עריכת ${f.title}`} className={`paper m-2 hidden place-items-center rounded-[22px] p-4 sm:grid ${SHEET[f.color]}`}>
                <span aria-hidden="true" className="grid w-20 gap-2 rounded-sm bg-card px-3 py-4">{f.fields.slice(0, 5).map((x) => <span key={x.id} className={`block h-1.5 rounded-full ${x.type === 'heading' ? 'w-1/2 bg-ink' : 'bg-ink/15'}`} />)}<span className="mt-1 block h-3.5 rounded-full bg-ink" /></span>
              </a>
              <div className="min-w-0 p-4 sm:p-5">
                <div className="flex items-start justify-between gap-3"><h2 className="text-xl break-words"><a href={`#/form/${f.id}`} className="no-underline hover:underline">{f.title}</a></h2><span className={`shrink-0 rounded-full px-3 py-1 text-sm font-medium ${f.active ? 'bg-copy-green' : 'bg-soft text-late'}`}>{f.active ? 'פתוח' : 'סגור'}</span></div>
                <p className="mt-1 text-muted">{s.views ? `${s.views} פתחו, ${s.submits} מילאו (${rate}%)` : s.submits ? `${s.submits} מילאו` : 'עוד לא נפתח. שולחים את הקישור ומתחילים'}</p>
                <div className="mt-4 flex flex-wrap gap-1.5 sm:gap-2">
                  <button type="button" className="btn btn-sm btn-main" onClick={() => setShare(f)}><Icon name="share" size={18} />לשתף</button>
                  <a className="btn btn-sm" href={`#/form/${f.id}`}>לערוך</a>
                  {leads.some((l) => l.formId === f.id) && <a className="btn btn-sm" href={`#/leads?form=${f.id}`}>הלידים</a>}
                  <button type="button" className="btn btn-sm" disabled={busy} onClick={() => toggle(f)}>{f.active ? 'לסגור' : 'לפתוח'}</button>
                  {!f.active && <button type="button" className="btn btn-sm btn-danger" onClick={() => setRemoving(f)}>למחוק</button>}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      {picking && <Sheet title="ממה מתחילים?" onClose={() => setPicking(false)}>{picker}</Sheet>}
      {share && <Share form={share} onClose={() => setShare(null)} />}
      {removing && (
        <Sheet title={`למחוק את "${removing.title}"?`} onClose={() => setRemoving(null)}>
          <p>הקישור יפסיק לעבוד לתמיד. הלידים שכבר הגיעו ממנו נשארים.</p>
          <div className="mt-5 flex gap-2"><button type="button" className="btn btn-danger" disabled={busy} onClick={() => run(async () => { await api('/form/delete', { id: removing.id }); setRemoving(null); await refresh(); toast('הטופס נמחק'); })}>למחוק את הטופס</button><button type="button" className="btn" onClick={() => setRemoving(null)}>להשאיר</button></div>
        </Sheet>
      )}
    </>
  );
}
