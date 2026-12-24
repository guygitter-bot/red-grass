// מערכת הניהול (#/admin): סיסמה שנקבעת בכניסה הראשונה, ואז דילים, קופונים, קטגוריות, באנרים והגדרות.
// כל פעולה נבדקת שוב בשרת – המסך רק שולח.
import { useEffect, useState } from 'react';
import Icon from '../components/Icon.jsx';
import { Price } from '../components/DealCard.jsx';
import { call, getToken, setToken, imageUrl } from '../lib/api.js';
import { readImage } from '../lib/image.js';
import { dateToMs, msToDate } from '../lib/format.js';
import { discountOf } from '../lib/model.js';

const TABS = [
  ['deals', 'דילים'],
  ['coupons', 'קופונים'],
  ['categories', 'קטגוריות'],
  ['banners', 'באנרים'],
  ['settings', 'הגדרות'],
];

function Label({ title, hint, children }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-semibold">{title}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
}

function Toggle({ checked, onChange, children }) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-semibold">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="size-5 accent-[var(--color-forest)]" />
      {children}
    </label>
  );
}

function Notice({ msg }) {
  if (!msg) return null;
  return <p role="status" className={`rounded-xl px-3 py-2 text-sm ${msg.bad ? 'bg-bad/10 text-bad' : 'bg-marker text-marker-ink'}`}>{msg.text}</p>;
}

// ---------- כניסה ----------

function Gate({ onIn }) {
  const [has, setHas] = useState(null);
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    call('auth/status').then((r) => setHas(r.hasPassword)).catch((e) => setMsg({ bad: true, text: e.message }));
  }, []);
  const submit = async (e) => {
    e.preventDefault();
    if (!has && pw !== pw2) return setMsg({ bad: true, text: 'הסיסמאות לא זהות' });
    setBusy(true);
    setMsg(null);
    try {
      const r = await call(has ? 'auth/login' : 'auth/setup', { password: pw });
      setToken(r.token);
      onIn();
    } catch (err) {
      setMsg({ bad: true, text: err.message });
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="mx-auto mt-6 max-w-sm space-y-4 rounded-2xl bg-card p-6 ring-1 ring-line">
      <div className="flex items-center gap-2"><Icon name="lock" /><h1 className="font-display text-2xl">ניהול האתר</h1></div>
      {has === false && <p className="text-sm text-muted">כניסה ראשונה: בוחרים סיסמה (8 תווים לפחות). רק מי שיודע אותה יוכל לערוך את האתר.</p>}
      <Label title="סיסמה"><input className="field" type="password" autoComplete={has ? 'current-password' : 'new-password'} value={pw} onChange={(e) => setPw(e.target.value)} required /></Label>
      {has === false && <Label title="שוב, לאימות"><input className="field" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} required /></Label>}
      <Notice msg={msg} />
      <button className="btn btn-main w-full" disabled={busy || has === null}>{has === false ? 'לקבוע סיסמה ולהיכנס' : 'כניסה'}</button>
    </form>
  );
}

// ---------- דילים ----------

const EMPTY_DEAL = { title: '', text: '', store: 'AliExpress', url: '', affiliate: '', price: '', was: '', category: '', coupon: '', hot: false, active: true, expires: 0 };

function DealEditor({ deal, categories, onSaved, onClose }) {
  const [d, setD] = useState({ ...EMPTY_DEAL, ...deal });
  const [img, setImg] = useState(null);
  const [source, setSource] = useState('');
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState(null);
  const set = (k) => (v) => setD((x) => ({ ...x, [k]: v?.target ? v.target.value : v }));
  const pct = discountOf(Number(d.price) || 0, Number(d.was) || 0);

  const pick = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    try {
      setImg(await readImage(f));
    } catch {
      setMsg({ bad: true, text: 'לא הצלחתי לקרוא את התמונה. נסו קובץ אחר.' });
    }
  };
  const write = async () => {
    setBusy('write');
    setMsg(null);
    try {
      const r = await call('admin/write', { source, image: img ? { media_type: img.media_type, data: img.data } : undefined });
      setD((x) => ({ ...x, title: r.title, text: r.text, category: r.category || x.category, store: r.store || x.store }));
      setMsg({ text: 'Claude כתב כותרת ותיאור. כדאי לעבור עליהם לפני שמירה.' });
    } catch (err) {
      setMsg({ bad: true, text: err.message });
    } finally {
      setBusy('');
    }
  };
  const save = async (e) => {
    e.preventDefault();
    setBusy('save');
    setMsg(null);
    try {
      const r = await call('admin/deal', { deal: { ...d, price: Number(d.price) || 0, was: Number(d.was) || 0 }, image: img ? { media_type: img.media_type, data: img.data } : undefined });
      onSaved(r.deal);
    } catch (err) {
      setMsg({ bad: true, text: err.message });
      setBusy('');
    }
  };

  return (
    <form onSubmit={save} className="space-y-4 rounded-2xl bg-card p-4 ring-1 ring-line lg:p-6">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-xl">{deal.id ? 'עריכת דיל' : 'דיל חדש'}</h2>
        <button type="button" onClick={onClose} className="rounded-full p-2 hover:bg-stone" aria-label="סגירה"><Icon name="close" /></button>
      </div>

      <div className="grid gap-4 lg:grid-cols-[14rem_1fr]">
        <div className="mx-auto w-full max-w-56 space-y-2 lg:max-w-none">
          <div className="aspect-square overflow-hidden rounded-xl bg-stone ring-1 ring-line">
            {img ? <img src={img.preview} alt="" className="h-full w-full object-cover" /> : d.image ? <img src={imageUrl(d.image)} alt="" className="h-full w-full object-cover" /> : <div className="grid h-full place-items-center text-muted"><Icon name="image" size={36} /></div>}
          </div>
          <label className="btn btn-soft w-full cursor-pointer text-sm"><Icon name="image" size={16} /> {d.image || img ? 'להחליף תמונה' : 'להוסיף תמונה'}<input type="file" accept="image/*" className="sr-only" onChange={pick} /></label>
          <p className="text-xs text-muted">שומרים את התמונה של המוצר מדף החנות, ומעלים אותה כאן.</p>
        </div>

        <div className="space-y-4">
          <div className="space-y-2 rounded-xl bg-stone p-3">
            <Label title="Claude יכתוב בשבילך" hint="מדביקים את שם המוצר / התיאור מדף החנות (גם באנגלית). Claude כותב כותרת קצרה ותיאור בעברית, ובוחר קטגוריה. הוא לא ממציא מחירים.">
              <textarea className="field min-h-20" value={source} onChange={(e) => setSource(e.target.value)} placeholder="למשל: Silicone Kitchen Utensil Set 12 pcs Heat Resistant…" />
            </Label>
            <button type="button" className="btn btn-main text-sm" onClick={write} disabled={busy || (!source.trim() && !img)}><Icon name="wand" size={16} /> {busy === 'write' ? 'כותב…' : 'לכתוב כותרת ותיאור'}</button>
          </div>

          <Label title="כותרת"><input className="field" value={d.title} onChange={set('title')} required maxLength={120} /></Label>
          <Label title="תיאור"><textarea className="field min-h-24" value={d.text} onChange={set('text')} maxLength={1500} /></Label>
          <div className="grid grid-cols-2 gap-3">
            <Label title="מחיר עכשיו (₪)"><input className="field" inputMode="decimal" value={d.price} onChange={set('price')} /></Label>
            <Label title="מחיר לפני (₪)" hint={pct ? `הנחה: ${pct}%` : 'לא חובה'}><input className="field" inputMode="decimal" value={d.was} onChange={set('was')} /></Label>
          </div>
          <Label title="קישור למוצר בחנות" hint="חובה (https). אליו נשלחים הגולשים אם אין קישור שותפים."><input className="field" dir="ltr" type="url" value={d.url} onChange={set('url')} placeholder="https://www.aliexpress.com/item/…" /></Label>
          <Label title="קישור שותפים" hint="לא חובה. כשיהיה לך חשבון שותפים – מדביקים כאן את הקישור שלך, והגולשים יעברו דרכו."><input className="field" dir="ltr" type="url" value={d.affiliate} onChange={set('affiliate')} placeholder="https://s.click.aliexpress.com/…" /></Label>
          <div className="grid grid-cols-2 gap-3">
            <Label title="קטגוריה">
              <select className="field" value={d.category} onChange={set('category')}>
                <option value="">בלי קטגוריה</option>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.emoji} {c.name}</option>)}
              </select>
            </Label>
            <Label title="חנות"><input className="field" value={d.store} onChange={set('store')} /></Label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Label title="קוד קופון לדיל" hint="לא חובה"><input className="field" dir="ltr" value={d.coupon} onChange={set('coupon')} /></Label>
            <Label title="מסתיים בתאריך" hint="ריק = עד שמורידים"><input className="field" type="date" value={msToDate(d.expires)} onChange={(e) => set('expires')(dateToMs(e.target.value))} /></Label>
          </div>
          <div className="flex flex-wrap gap-5">
            <Toggle checked={d.hot} onChange={set('hot')}>דיל חם (מופיע ראשון)</Toggle>
            <Toggle checked={d.active} onChange={set('active')}>מוצג באתר</Toggle>
          </div>
          <Notice msg={msg} />
          <div className="flex gap-2">
            <button className="btn btn-main" disabled={Boolean(busy)}>{busy === 'save' ? 'שומר…' : 'לשמור'}</button>
            <button type="button" className="btn btn-soft" onClick={onClose}>ביטול</button>
          </div>
        </div>
      </div>
    </form>
  );
}

function DealsTab({ state, reload }) {
  const [editing, setEditing] = useState(null);
  const [filter, setFilter] = useState('');
  const [msg, setMsg] = useState(null);
  const cat = Object.fromEntries(state.categories.map((c) => [c.id, c.name]));
  const now = Date.now();
  const list = state.deals.filter((d) => !filter || d.title.includes(filter));
  const act = async (fn) => {
    setMsg(null);
    try {
      await fn();
      await reload();
    } catch (err) {
      setMsg({ bad: true, text: err.message });
    }
  };
  if (editing) return <DealEditor deal={editing} categories={state.categories} onClose={() => setEditing(null)} onSaved={async () => { setEditing(null); await reload(); }} />;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <button className="btn btn-main" onClick={() => setEditing({})}><Icon name="plus" size={18} /> דיל חדש</button>
        <input className="field max-w-xs" placeholder="חיפוש ברשימה" value={filter} onChange={(e) => setFilter(e.target.value)} />
        <span className="text-sm text-muted">{state.deals.length} דילים</span>
      </div>
      <Notice msg={msg} />
      {list.length === 0 && <p className="rounded-xl border border-dashed border-line p-6 text-center text-muted">עוד אין דילים. לוחצים "דיל חדש", מדביקים את שם המוצר, ו-Claude כותב את השאר.</p>}
      <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-card ring-1 ring-line">
        {list.map((d) => {
          const expired = d.expires && d.expires < now;
          return (
            <li key={d.id} className="flex items-center gap-3 p-3">
              <div className="size-14 shrink-0 overflow-hidden rounded-lg bg-stone">{d.image && <img src={imageUrl(d.image)} alt="" className="h-full w-full object-cover" loading="lazy" />}</div>
              <div className="min-w-0 flex-1">
                <p className={`truncate font-semibold ${d.active && !expired ? '' : 'text-muted line-through'}`}>{d.title}</p>
                <div className="flex flex-wrap items-center gap-x-3 text-xs text-muted">
                  <Price deal={d} />
                  <span>{cat[d.category] || 'בלי קטגוריה'}</span>
                  <span>{state.clicks[d.id] || 0} לחיצות</span>
                  {!d.affiliate && <span className="text-deal">בלי קישור שותפים</span>}
                  {expired && <span>פג תוקף</span>}
                </div>
              </div>
              <button className="rounded-full p-2 hover:bg-stone" title={d.active ? 'להסתיר' : 'להציג'} aria-label={d.active ? 'להסתיר' : 'להציג'} onClick={() => act(() => call('admin/deal', { deal: { ...d, active: !d.active } }))}><Icon name={d.active ? 'eye' : 'eyeOff'} size={18} /></button>
              <button className="rounded-full p-2 hover:bg-stone" aria-label="עריכה" onClick={() => setEditing(d)}><Icon name="edit" size={18} /></button>
              <button className="rounded-full p-2 text-bad hover:bg-stone" aria-label="מחיקה" onClick={() => confirm(`למחוק את "${d.title}"?`) && act(() => call('admin/deal-delete', { id: d.id }))}><Icon name="trash" size={18} /></button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// ---------- רשימות (קופונים / קטגוריות / באנרים) ----------

function ListTab({ items, path, keyName, blank, render, addLabel, onSaved }) {
  const [list, setList] = useState(items);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const update = (i, patch) => setList((l) => l.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const move = (i, dir) => setList((l) => {
    const j = i + dir;
    if (j < 0 || j >= l.length) return l;
    const c = [...l];
    [c[i], c[j]] = [c[j], c[i]];
    return c;
  });
  const save = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const r = await call(path, { [keyName]: list });
      setList(r[keyName]);
      setMsg({ text: 'נשמר' });
      onSaved();
    } catch (err) {
      setMsg({ bad: true, text: err.message });
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-3">
      {list.map((x, i) => (
        <div key={x.id || `n${i}`} className="flex gap-2 rounded-2xl bg-card p-3 ring-1 ring-line">
          <div className="flex flex-col">
            <button className="rounded-full p-1.5 hover:bg-stone" aria-label="למעלה" onClick={() => move(i, -1)}><Icon name="up" size={16} /></button>
            <button className="rounded-full p-1.5 hover:bg-stone" aria-label="למטה" onClick={() => move(i, 1)}><Icon name="down" size={16} /></button>
          </div>
          <div className="min-w-0 flex-1">{render(x, (p) => update(i, p))}</div>
          <button className="self-start rounded-full p-1.5 text-bad hover:bg-stone" aria-label="מחיקה" onClick={() => setList((l) => l.filter((_, j) => j !== i))}><Icon name="trash" size={16} /></button>
        </div>
      ))}
      <div className="flex flex-wrap gap-2">
        <button className="btn btn-soft" onClick={() => setList((l) => [...l, { ...blank }])}><Icon name="plus" size={16} /> {addLabel}</button>
        <button className="btn btn-main" onClick={save} disabled={busy}>{busy ? 'שומר…' : 'לשמור שינויים'}</button>
      </div>
      <Notice msg={msg} />
    </div>
  );
}

const couponRow = (c, set) => (
  <div className="grid gap-2 sm:grid-cols-2">
    <Label title="הקוד"><input className="field" dir="ltr" value={c.code} onChange={(e) => set({ code: e.target.value })} /></Label>
    <Label title="מה הוא נותן"><input className="field" value={c.title} onChange={(e) => set({ title: e.target.value })} placeholder="למשל: 5$ הנחה בקנייה מעל 40$" /></Label>
    <Label title="חנות"><input className="field" value={c.store} onChange={(e) => set({ store: e.target.value })} /></Label>
    <Label title="מסתיים בתאריך"><input className="field" type="date" value={msToDate(c.expires)} onChange={(e) => set({ expires: dateToMs(e.target.value) })} /></Label>
    <Label title="תנאים (לא חובה)"><input className="field" value={c.terms} onChange={(e) => set({ terms: e.target.value })} /></Label>
    <Label title="קישור לחנות (לא חובה)"><input className="field" dir="ltr" value={c.url} onChange={(e) => set({ url: e.target.value })} /></Label>
    <Toggle checked={c.active} onChange={(v) => set({ active: v })}>מוצג באתר</Toggle>
  </div>
);

const categoryRow = (c, set) => (
  <div className="flex flex-wrap items-end gap-2">
    <Label title="סמל"><input className="field w-16 text-center" value={c.emoji} onChange={(e) => set({ emoji: e.target.value })} /></Label>
    <div className="min-w-40 flex-1"><Label title="שם"><input className="field" value={c.name} onChange={(e) => set({ name: e.target.value })} /></Label></div>
    <Toggle checked={!c.hidden} onChange={(v) => set({ hidden: !v })}>מוצגת</Toggle>
  </div>
);

const bannerRow = (categories) => (b, set) => (
  <div className="grid gap-2 sm:grid-cols-2">
    <Label title="כותרת"><input className="field" value={b.title} onChange={(e) => set({ title: e.target.value })} placeholder="למשל: הכול לחורף" /></Label>
    <Label title="שורה קטנה (לא חובה)"><input className="field" value={b.sub} onChange={(e) => set({ sub: e.target.value })} /></Label>
    <Label title="מוביל לקטגוריה">
      <select className="field" value={b.category} onChange={(e) => set({ category: e.target.value })}>
        <option value="">— לחיפוש במקום —</option>
        {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
    </Label>
    <Label title="או לחיפוש של מילה"><input className="field" value={b.search} onChange={(e) => set({ search: e.target.value })} disabled={Boolean(b.category)} /></Label>
  </div>
);

// ---------- הגדרות ----------

function SettingsTab({ settings, onSaved, onOut }) {
  const [s, setS] = useState(settings);
  const [msg, setMsg] = useState(null);
  const [pw, setPw] = useState({ password: '', newPassword: '' });
  const set = (k) => (e) => setS((x) => ({ ...x, [k]: e.target.value }));
  const save = async (e) => {
    e.preventDefault();
    try {
      const r = await call('admin/settings', { settings: s });
      setS(r.settings);
      setMsg({ text: 'נשמר' });
      onSaved();
    } catch (err) {
      setMsg({ bad: true, text: err.message });
    }
  };
  const change = async (e) => {
    e.preventDefault();
    try {
      const r = await call('auth/password', pw);
      setToken(r.token);
      setPw({ password: '', newPassword: '' });
      setMsg({ text: 'הסיסמה הוחלפה. שאר המכשירים נותקו.' });
    } catch (err) {
      setMsg({ bad: true, text: err.message });
    }
  };
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <form onSubmit={save} className="space-y-3 rounded-2xl bg-card p-4 ring-1 ring-line">
        <h2 className="font-display text-xl">האתר</h2>
        <Label title="שם האתר"><input className="field" value={s.siteName} onChange={set('siteName')} /></Label>
        <Label title="משפט בראש דף הבית"><input className="field" value={s.tagline} onChange={set('tagline')} /></Label>
        <Label title="הודעה בפס העליון (לא חובה)"><input className="field" value={s.notice} onChange={set('notice')} /></Label>
        <Label title="קישור לערוץ טלגרם" hint="https://t.me/…"><input className="field" dir="ltr" value={s.telegram} onChange={set('telegram')} /></Label>
        <Label title="קישור לקבוצת וואטסאפ" hint="https://chat.whatsapp.com/…"><input className="field" dir="ltr" value={s.whatsapp} onChange={set('whatsapp')} /></Label>
        <Label title="טקסט לדף 'עלינו' (לא חובה)"><textarea className="field min-h-28" value={s.about} onChange={set('about')} /></Label>
        <button className="btn btn-main">לשמור</button>
      </form>
      <div className="space-y-4">
        <form onSubmit={change} className="space-y-3 rounded-2xl bg-card p-4 ring-1 ring-line">
          <h2 className="font-display text-xl">החלפת סיסמה</h2>
          <Label title="הסיסמה הנוכחית"><input className="field" type="password" autoComplete="current-password" value={pw.password} onChange={(e) => setPw((x) => ({ ...x, password: e.target.value }))} /></Label>
          <Label title="סיסמה חדשה"><input className="field" type="password" autoComplete="new-password" value={pw.newPassword} onChange={(e) => setPw((x) => ({ ...x, newPassword: e.target.value }))} /></Label>
          <button className="btn btn-soft">להחליף</button>
        </form>
        <Notice msg={msg} />
        <button className="btn btn-soft" onClick={onOut}>יציאה מהניהול</button>
      </div>
    </div>
  );
}

// ---------- המסך ----------

export default function Admin({ onChange }) {
  const [authed, setAuthed] = useState(Boolean(getToken()));
  const [state, setState] = useState(null);
  const [tab, setTab] = useState('deals');
  const [err, setErr] = useState('');
  const load = async () => {
    try {
      setState(await call('admin/state'));
      setErr('');
    } catch (e) {
      if (e.status === 401) {
        setToken('');
        setAuthed(false);
      } else setErr(e.message);
    }
  };
  useEffect(() => {
    if (authed) load();
  }, [authed]);
  const saved = async () => {
    await load();
    onChange();
  };
  const out = async () => {
    try {
      await call('auth/logout');
    } catch {
      /* גם אם השרת לא ענה – מתנתקים במכשיר */
    }
    setToken('');
    setAuthed(false);
    setState(null);
  };
  if (!authed) return <Gate onIn={() => setAuthed(true)} />;
  if (!state) return <p className="p-8 text-center text-muted">{err || 'טוען…'}</p>;
  const totalClicks = Object.values(state.clicks).reduce((a, b) => a + b, 0);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="font-display text-3xl">ניהול</h1>
        <p className="text-sm text-muted">{totalClicks} לחיצות "לקנייה" מאז ההתחלה</p>
      </div>
      <nav className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 lg:mx-0 lg:px-0">
        {TABS.map(([k, he]) => (
          <button key={k} onClick={() => setTab(k)} className={`shrink-0 rounded-full px-4 py-1.5 text-sm font-semibold ${tab === k ? 'bg-forest text-forest-ink' : 'bg-card ring-1 ring-line'}`}>{he}</button>
        ))}
      </nav>
      {err && <Notice msg={{ bad: true, text: err }} />}
      {tab === 'deals' && <DealsTab state={state} reload={saved} />}
      {tab === 'coupons' && <ListTab key="c" items={state.coupons} path="admin/coupons" keyName="coupons" addLabel="קופון חדש" blank={{ code: '', title: '', store: 'AliExpress', terms: '', url: '', active: true, expires: 0 }} render={couponRow} onSaved={saved} />}
      {tab === 'categories' && <ListTab key="k" items={state.categories} path="admin/categories" keyName="categories" addLabel="קטגוריה חדשה" blank={{ name: '', emoji: '', hidden: false }} render={categoryRow} onSaved={saved} />}
      {tab === 'banners' && <ListTab key="b" items={state.banners} path="admin/banners" keyName="banners" addLabel="באנר חדש" blank={{ title: '', sub: '', category: '', search: '' }} render={bannerRow(state.categories)} onSaved={saved} />}
      {tab === 'settings' && <SettingsTab settings={state.settings} onSaved={saved} onOut={out} />}
    </div>
  );
}
