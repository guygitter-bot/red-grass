import { useState } from 'react';
import { ownerAudioUrl } from '../../lib/api';
import { genreLabel, niceDate } from '../../lib/model';
import { fmtDuration } from '../../lib/stats';
import { Cover } from '../../components/ui';

function Card({ r, run, artist }) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const decide = async (decision) => {
    setBusy(true);
    await run('/admin/review', { id: r.id, decision, note });
    setBusy(false);
  };
  return (
    <article className="card">
      <div className="flex gap-4">
        <Cover k={r.coverKey} size="h-28 w-28 sm:h-36 sm:w-36" />
        <div className="min-w-0 flex-1">
          <h3 className="text-4xl">{r.title}</h3>
          <p className="text-muted">{r.artistName} · {genreLabel(r.genre)}{r.durationSec ? ` · ${fmtDuration(r.durationSec)}` : ''}</p>
          <p className="mt-1 text-sm">הפצה: <b>{niceDate(r.releaseDate)}</b></p>
          {artist && <p className="text-sm text-muted">חשבון: {artist.name} · <span dir="ltr">{artist.email}</span></p>}
          <p className="mt-1 text-sm">{r.rightsOk ? '✅ אישר/ה זכויות' : '⚠️ לא אישר/ה זכויות'}</p>
        </div>
      </div>
      {r.audioKey && <audio controls preload="none" src={ownerAudioUrl(r.id)} className="mt-3" />}
      <details className="mt-3">
        <summary>קרדיטים, מילים והודעה לעיתונות</summary>
        <div className="grid gap-3 pb-2 lg:grid-cols-3">
          <section><h4 className="font-semibold">קרדיטים</h4><p className="whitespace-pre-wrap text-sm">{r.credits || '—'}</p></section>
          <section><h4 className="font-semibold">הודעה לעיתונות</h4><p className="whitespace-pre-wrap text-sm">{r.press || '—'}</p></section>
          <section><h4 className="font-semibold">מילים</h4><p className="whitespace-pre-wrap text-sm">{r.lyrics || '—'}</p></section>
        </div>
        {r.links?.length > 0 && <ul className="flex flex-wrap gap-2">{r.links.map((l) => <li key={l}><a className="chip underline" dir="ltr" target="_blank" rel="noopener noreferrer" href={l}>{l.replace(/^https?:\/\//, '').slice(0, 40)}</a></li>)}</ul>}
      </details>
      <textarea className="field mt-3" placeholder="הערה לאמן (חובה אם מחזירים לתיקון)" value={note} onChange={(e) => setNote(e.target.value)} />
      <div className="mt-3 flex flex-wrap gap-2">
        <button className="btn btn-air" disabled={busy} onClick={() => decide('approve')}>לאשר</button>
        <button className="btn btn-line" disabled={busy || !note.trim()} onClick={() => decide('reject')}>להחזיר לתיקון</button>
      </div>
    </article>
  );
}

export default function Review({ st, run }) {
  const pending = st.releases.filter((r) => r.status === 'pending');
  const approved = st.releases.filter((r) => r.status === 'approved');
  const artistOf = (r) => st.artists.find((a) => a.id === r.artistId);
  return (
    <>
      {pending.length === 0 && <div className="card py-8 text-center text-muted">אין שירים שמחכים לאישור.</div>}
      <div className="grid gap-4 lg:grid-cols-2">{pending.map((r) => <Card key={r.id} r={r} run={run} artist={artistOf(r)} />)}</div>
      {approved.length > 0 && (
        <>
          <h2 className="display mb-3 mt-8 text-4xl">מאושרים – מחכים למייל השבועי</h2>
          <ul className="grid gap-2 lg:grid-cols-2">
            {approved.map((r) => (
              <li key={r.id} className="card flex items-center gap-3">
                <Cover k={r.coverKey} size="h-14 w-14" />
                <div className="min-w-0 flex-1"><b className="block truncate">{r.title}</b><span className="text-sm text-muted">{r.artistName} · {niceDate(r.releaseDate)}</span></div>
                <button className="btn btn-line btn-sm" onClick={() => { const n = window.prompt('הערה לאמן (למה מחזירים):'); if (n) run('/admin/review', { id: r.id, decision: 'reject', note: n }); }}>להחזיר</button>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
