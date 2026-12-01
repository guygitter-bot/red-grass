import { useState } from 'react';
import { call, logout, setToken } from '../../lib/api';
import { genreLabel, niceDate } from '../../lib/model';
import { fmtStamp } from '../../lib/stats';
import { Cover, Field, StatusChip } from '../../components/ui';

export function Releases({ st }) {
  const [open, setOpen] = useState('');
  const list = st.releases;
  return (
    <>
      {list.length === 0 && <p className="text-muted">אין שירים.</p>}
      <ul className="grid gap-3 lg:grid-cols-2">
        {list.map((r) => {
          const s = r.stats;
          return (
            <li key={r.id} className="card">
              <div className="flex gap-3">
                <Cover k={r.coverKey} size="h-16 w-16" />
                <div className="min-w-0 flex-1">
                  <b className="block truncate text-lg">{r.title || 'ללא שם'}</b>
                  <span className="text-sm text-muted">{r.artistName} · {genreLabel(r.genre)} · {niceDate(r.releaseDate)}</span>
                  <div className="mt-1"><StatusChip status={r.status} /></div>
                </div>
              </div>
              {s && (
                <>
                  <p className="mt-2 text-sm">קיבלו {s.recipients} · פתחו {s.opened} · נכנסו {s.visited} · האזינו {s.played} · הורידו {s.downloaded} · תגובות {s.reactions.length}</p>
                  <button className="btn btn-line btn-sm mt-2" onClick={() => setOpen(open === r.id ? '' : r.id)}>{open === r.id ? 'להסתיר' : 'מי הגיב'}</button>
                  {open === r.id && <ul className="mt-2 grid gap-1 text-sm">{s.reactions.map((x, i) => <li key={i}>{x.name} ({x.outlet}) – {x.verdict} {x.rating ? `★${x.rating}` : ''} {x.note && `"${x.note}"`} <span className="text-muted">{fmtStamp(x.at)}</span></li>)}</ul>}
                </>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}

export function Artists({ st, run }) {
  return (
    <ul className="grid gap-3 lg:grid-cols-2">
      {st.artists.length === 0 && <li className="text-muted">עדיין אין אמנים.</li>}
      {st.artists.map((a) => (
        <li key={a.id} className="card flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <b>{a.name}</b> {a.blocked && <span className="chip chip-bad">חסום</span>}
            <div className="text-sm text-muted" dir="ltr" style={{ textAlign: 'right' }}>{a.email}</div>
            <div className="text-xs text-muted">{st.releases.filter((r) => r.artistId === a.id).length} שירים</div>
          </div>
          <button className="btn btn-line btn-sm" onClick={() => run('/admin/artist-block', { id: a.id, blocked: !a.blocked })}>{a.blocked ? 'לבטל חסימה' : 'לחסום'}</button>
        </li>
      ))}
    </ul>
  );
}

export function Settings({ st, run, setMsg, setErr }) {
  const [pw, setPw] = useState('');
  const s = st.settings;
  const toggle = (k) => run('/admin/settings', { [k]: !s[k] });
  async function changePw(e) {
    e.preventDefault();
    try {
      const d = await call('/admin/password', { password: pw });
      if (d.token) setToken(d.token);
      setPw('');
      setMsg('הסיסמה הוחלפה');
    } catch (x) {
      setErr(x.message);
    }
  }
  const Toggle = ({ k, label }) => (
    <label className="card mb-3 flex cursor-pointer items-center justify-between gap-3">
      <span className="font-medium">{label}</span>
      <input type="checkbox" role="switch" className="h-6 w-6 accent-[#2bb3a3]" checked={!!s[k]} onChange={() => toggle(k)} />
    </label>
  );
  return (
    <div className="max-w-xl">
      <Toggle k="signupOpen" label="הרשמה של אמנים פתוחה" />
      <Toggle k="mediaJoinOpen" label="הרשמה של אנשי מדיה פתוחה" />
      <div className="card mb-3">
        <b>שליחת המייל השבועי: {st.mailMode === 'auto' ? 'אוטומטית' : 'ידנית'}</b>
        <p className="text-sm text-muted">{st.mailMode === 'auto' ? 'המייל יוצא לבד בימי ראשון.' : 'עד שיהיה דומיין למערכת שולחים מהמייל שלכם, בלחיצה לכל איש מדיה (בלשונית "המייל השבועי"). המייל נבנה לבד ביום ראשון בבוקר.'}</p>
      </div>
      <form onSubmit={changePw} className="card mb-3">
        <Field label="החלפת סיסמת מנהל" hint="לפחות 8 תווים. מנתק את שאר המכשירים."><input className="field" type="password" dir="ltr" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" minLength={8} required /></Field>
        <button className="btn btn-ink">להחליף</button>
      </form>
      <button className="btn btn-line" onClick={async () => { await logout(); window.location.reload(); }}>יציאה</button>
    </div>
  );
}
