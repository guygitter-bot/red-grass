import { useEffect, useRef, useState } from 'react';
import FormView from '../components/FormView';
import Icon from '../components/Icon';
import { Check, SelectField, Sheet, TextField, useBusy, useToast } from '../components/ui';
import { api } from '../lib/api';
import { COLORS, FIELD_TYPES, formProblem, hasOptions, safeForm } from '../lib/model';
import { go } from '../lib/route';
import { newFieldId, startForm } from '../lib/starters';

const COLOR_NAME = { blue: 'כחול', pink: 'ורוד', yellow: 'צהוב', green: 'ירוק', white: 'לבן' };
const DOT = { blue: '#cddcff', pink: '#f9d3de', yellow: '#ffe788', green: '#c6ebd2', white: '#eeedf6' };
const LABELS = { name: 'שם מלא', phone: 'טלפון', email: 'מייל', consent: 'אפשר לחזור אליי בנוגע לפנייה הזאת' };

function Editor({ f, i, all, set, open, onOpen, move, remove, copy }) {
  const type = FIELD_TYPES.find((t) => t.id === f.type);
  const sources = all.slice(0, i).filter((x) => hasOptions(x.type) && x.options.some(Boolean));
  const on = sources.find((x) => x.id === f.showIf?.field);
  const up = (patch) => set({ ...f, ...patch });
  return (
    <li className={`rounded-md bg-card ${open ? 'outline-2 outline-ink' : ''}`}>
      <div className="flex items-center">
        <button type="button" className="min-h-14 min-w-0 grow px-4 py-2 text-start" aria-expanded={open} onClick={onOpen}>
          <span className="block truncate font-medium">{f.label || 'שאלה בלי נוסח'}</span>
          <span className="block truncate text-sm text-muted">{type.name}{f.required ? ', חובה' : ''}{on ? `, מוצגת אם נבחר "${f.showIf.value}"` : ''}</span>
        </button>
        <button type="button" className="btn-icon" disabled={i === 0} onClick={() => move(-1)} aria-label={`להעלות את "${f.label}"`}><Icon name="up" size={19} /></button>
        <button type="button" className="btn-icon me-1" disabled={i === all.length - 1} onClick={() => move(1)} aria-label={`להוריד את "${f.label}"`}><Icon name="down" size={19} /></button>
      </div>
      {open && (
        <div className="grid gap-4 border-t border-line p-4">
          <TextField label={f.type === 'heading' ? 'הכותרת' : f.type === 'consent' ? 'נוסח האישור' : 'השאלה'} value={f.label} onChange={(label) => up({ label })} autoFocus={!f.label} />
          <TextField label="הסבר קטן מתחת (לא חובה)" value={f.help} onChange={(help) => up({ help })} />
          {hasOptions(f.type) && (
            <TextField area label="אפשרויות" hint="כל אפשרות בשורה נפרדת" value={f.options.join('\n')} onChange={(v) => up({ options: v.split('\n') })} />
          )}
          {f.type !== 'heading' && <Check checked={f.required} onChange={(required) => up({ required })}>חובה לענות</Check>}
          {sources.length > 0 && (
            <div className="grid gap-3 sm:grid-cols-2">
              <SelectField label="מתי להציג" value={on ? f.showIf.field : ''} onChange={(id) => up({ showIf: id ? { field: id, value: all.find((x) => x.id === id).options.find(Boolean) } : null })} options={[['', 'תמיד'], ...sources.map((x) => [x.id, `לפי "${x.label.slice(0, 40)}"`])]} />
              {on && <SelectField label="רק אם נבחר" value={f.showIf.value} onChange={(value) => up({ showIf: { ...f.showIf, value } })} options={on.options.filter(Boolean).map((o) => [o.trim(), o])} />}
            </div>
          )}
          <div className="flex flex-wrap gap-2"><button type="button" className="btn btn-sm" onClick={copy}>לשכפל</button><button type="button" className="btn btn-sm btn-danger" onClick={remove}><Icon name="trash" size={18} />למחוק את השאלה</button></div>
        </div>
      )}
    </li>
  );
}

export default function FormEditor({ route, forms, members, settings, refresh }) {
  const toast = useToast();
  const isNew = route.id.startsWith('new-');
  const [form, setForm] = useState(() => (isNew ? startForm(route.id.slice(4)) : forms.find((f) => f.id === route.id)));
  const [dirty, setDirty] = useState(isNew);
  const [tab, setTab] = useState('questions');
  const [openId, setOpenId] = useState('');
  const [adding, setAdding] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [values, setValues] = useState({});
  const [problem, setProblem] = useState('');
  const [busy, run] = useBusy();
  const saved = useRef(false);

  useEffect(() => {
    const warn = (e) => {
      if (dirty && !saved.current) e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  if (!form) return <div className="py-10"><h1 className="text-2xl">הטופס לא נמצא</h1><a className="btn mt-5" href="#/forms">לכל הטפסים</a></div>;
  const change = (patch) => {
    setForm({ ...form, ...patch });
    setDirty(true);
    setProblem('');
  };
  const setFields = (fields) => change({ fields });
  const clean = safeForm({ ...form, id: form.id || 'draft' });
  const add = (type) => {
    const f = { id: newFieldId(), type, label: LABELS[type] || '', help: '', required: ['name', 'phone', 'consent'].includes(type), options: hasOptions(type) ? ['אפשרות ראשונה', 'אפשרות שנייה'] : [], showIf: null };
    setFields([...form.fields, f]);
    setOpenId(f.id);
    setAdding(false);
  };
  const save = () => {
    const bad = formProblem(clean);
    if (bad) return setProblem(bad);
    return run(async () => {
      await api('/form/save', { ...clean, id: form.id });
      saved.current = true;
      await refresh();
      toast('הטופס נשמר');
      go('forms');
    });
  };

  const preview = (
    <div className={`paper paper-${clean.color} @container relative overflow-hidden rounded-md pb-8`}>
      <FormView form={clean} business={settings.business} values={values} setValues={setValues} onSubmit={() => toast('זו רק תצוגה. שום דבר לא נשלח')} />
    </div>
  );
  return (
    <>
      <button type="button" className="-ms-2 mb-3 inline-flex min-h-11 items-center gap-1 px-2 hover:underline" onClick={() => (dirty ? setLeaving(true) : go('forms'))}><Icon name="back" size={20} />לכל הטפסים</button>
      <div className="sticky top-0 z-30 -mx-4 mb-5 flex items-center gap-2 bg-page px-4 py-2 sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0">
        <div className="flex rounded-md bg-card p-1" role="group" aria-label="חלקי העורך">
          {[['questions', 'שאלות'], ['settings', 'עיצוב ונוסח'], ['preview', 'תצוגה']].map(([id, name]) => <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)} className={`min-h-10 rounded-sm px-2.5 font-medium whitespace-nowrap sm:px-3 ${tab === id ? 'bg-ink text-page' : ''} ${id === 'preview' ? 'lg:hidden' : ''}`}>{name}</button>)}
        </div>
        <button type="button" className="btn btn-sm btn-main ms-auto" onClick={save} disabled={busy || !dirty}>{busy ? 'שומר…' : 'לשמור'}</button>
      </div>
      {problem && <p role="alert" className="mb-4 font-medium text-late">{problem}</p>}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className={tab === 'preview' ? 'hidden lg:block' : ''}>
          {tab !== 'settings' && (
            <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
              <TextField label="שם הטופס" value={form.title} onChange={(title) => change({ title })} placeholder="בדיקת ביטוח בלי עלות" />
              <ol className="grid grid-cols-[minmax(0,1fr)] gap-2">
                {form.fields.map((f, i) => (
                  <Editor key={f.id} f={f} i={i} all={form.fields} open={openId === f.id} onOpen={() => setOpenId(openId === f.id ? '' : f.id)}
                    set={(next) => setFields(form.fields.map((x) => (x.id === f.id ? next : x)))}
                    move={(d) => { const a = [...form.fields]; [a[i], a[i + d]] = [a[i + d], a[i]]; setFields(a); }}
                    copy={() => { const c = { ...f, id: newFieldId() }; setFields(form.fields.toSpliced(i + 1, 0, c)); setOpenId(c.id); }}
                    remove={() => setFields(form.fields.filter((x) => x.id !== f.id))} />
                ))}
              </ol>
              <button type="button" className="btn border-dashed!" onClick={() => setAdding(true)}><Icon name="plus" />להוסיף שאלה</button>
            </div>
          )}
          {tab === 'settings' && (
            <div className="grid gap-5">
              <TextField area label="פתיחה" hint="מופיע מתחת לשם הטופס" value={form.intro || ''} onChange={(intro) => change({ intro })} />
              <TextField label="הכיתוב על הכפתור" value={form.button || ''} onChange={(button) => change({ button })} />
              <TextField area label="מה כותבים אחרי השליחה" value={form.thanks || ''} placeholder="תודה! קיבלנו את הפרטים ונחזור אליך בהקדם." onChange={(thanks) => change({ thanks })} />
              <fieldset><legend className="mb-2 font-medium">צבע הדף</legend><div className="flex flex-wrap gap-2">
                {COLORS.map((c) => <label key={c} className="choice pe-5"><input type="radio" name="color" className="sr-only" checked={clean.color === c} onChange={() => change({ color: c })} /><span className="h-7 w-7 rounded-sm border border-[#221f7a]" style={{ background: DOT[c] }} />{COLOR_NAME[c]}</label>)}
              </div></fieldset>
              <SelectField label="מי מטפל בלידים מהטופס" value={form.assign || ''} onChange={(assign) => change({ assign })} hint="לפי תור: כל ליד עובר לסוכן הבא"
                options={[['', 'בלי שיוך, אני אחלק'], ['round', 'לפי תור בין הסוכנים'], ...members.map((m) => [m.id, m.name])]} />
            </div>
          )}
        </div>
        <div className={`${tab === 'preview' ? '' : 'hidden'} lg:sticky lg:top-20 lg:block lg:max-h-[calc(100dvh-110px)] lg:overflow-y-auto`}>{preview}</div>
      </div>
      {adding && (
        <Sheet title="איזו שאלה להוסיף?" onClose={() => setAdding(false)}>
          <ul className="grid grid-cols-2 gap-2">{FIELD_TYPES.map((t) => <li key={t.id}><button type="button" className="choice w-full font-medium" onClick={() => add(t.id)}>{t.name}</button></li>)}</ul>
        </Sheet>
      )}
      {leaving && (
        <Sheet title="לצאת בלי לשמור?" onClose={() => setLeaving(false)}>
          <p>השינויים בטופס עוד לא נשמרו.</p>
          <div className="mt-5 flex gap-2"><button type="button" className="btn btn-main" onClick={() => { setLeaving(false); save(); }}>לשמור</button><button type="button" className="btn" onClick={() => go('forms')}>לצאת בלי לשמור</button></div>
        </Sheet>
      )}
    </>
  );
}
