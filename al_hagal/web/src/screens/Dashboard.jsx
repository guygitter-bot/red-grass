import { useEffect, useState } from 'react';
import { call, logout } from '../lib/api';
import { go } from '../lib/route';
import { niceDate, genreLabel, verdictOf } from '../lib/model';
import { fmtStamp, pct, starsText, statCards } from '../lib/stats';
import { Cover, ErrorBox, Header, Page, Spinner, StatusChip } from '../components/ui';

function StatsCard({ s }) {
  const cards = statCards(s);
  const reacts = s.reactions || [];
  const listeners = (s.listeners || []).filter((l) => l.played || l.downloaded);
  return (
    <div className="mt-4 rounded-2xl bg-soft p-4">
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
        {cards.map((c) => (
          <div key={c.id} className="rounded-xl bg-card p-3 text-center">
            <div className="display text-3xl leading-none">{c.n}</div>
            <div className="mt-1 text-xs text-muted">{c.label}</div>
            {c.p !== null && c.n > 0 && <div className="mt-0.5 text-xs font-semibold text-mint">{c.p}%</div>}
          </div>
        ))}
      </div>
      <h4 className="mb-2 mt-5 font-semibold">תגובות ({reacts.length})</h4>
      {reacts.length === 0 && <p className="text-sm text-muted">עדיין אין תגובות. זה לוקח כמה ימים.</p>}
      <ul className="grid gap-2 lg:grid-cols-2">
        {reacts.map((r, i) => {
          const v = verdictOf(r.verdict);
          return (
            <li key={i} className="rounded-xl bg-card p-3">
              <div className="flex flex-wrap items-center gap-2">
                <b>{r.name}</b>
                {r.outlet && r.outlet !== r.name && <span className="text-sm text-muted">· {r.outlet}</span>}
                {v && <span className="chip chip-mint">{v.emoji} {v.label}</span>}
                {r.rating > 0 && <span className="text-sm tracking-wide text-[#e8a317]" dir="ltr">{starsText(r.rating)}</span>}
              </div>
              {r.note && <p className="mt-1 text-[0.95rem]">"{r.note}"</p>}
              <div className="mt-1 text-xs text-muted">{fmtStamp(r.at)}</div>
            </li>
          );
        })}
      </ul>
      <h4 className="mb-2 mt-5 font-semibold">מי האזין / הוריד</h4>
      {listeners.length === 0 ? (
        <p className="text-sm text-muted">עדיין אף אחד.</p>
      ) : (
        <ul className="flex flex-wrap gap-2">
          {listeners.map((l, i) => (
            <li key={i} className="chip bg-card">
              {l.name}{l.outlet && l.outlet !== l.name ? ` · ${l.outlet}` : ''} {l.played ? '🎧' : ''}{l.downloaded ? '⬇️' : ''}
            </li>
          ))}
        </ul>
      )}
      {s.recipients > 0 && <p className="mt-3 text-xs text-muted">{pct(s.played, s.recipients)}% מהמקבלים האזינו.</p>}
    </div>
  );
}

function SongCard({ r }) {
  const editable = r.status === 'draft' || r.status === 'rejected' || r.status === 'pending';
  return (
    <article className="card">
      <div className="flex gap-4">
        <Cover k={r.coverKey} size="h-20 w-20 sm:h-24 sm:w-24" />
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-2xl">{r.title || 'שיר בלי שם'}</h3>
          <p className="truncate text-muted">{r.artistName} · {genreLabel(r.genre)}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <StatusChip status={r.status} />
            {r.releaseDate && <span className="text-sm text-muted">הפצה: {niceDate(r.releaseDate)}</span>}
          </div>
        </div>
      </div>
      {r.status === 'rejected' && r.adminNote && (
        <div className="mt-3 rounded-xl bg-bad-soft p-3"><b>הערה מהצוות:</b> {r.adminNote}</div>
      )}
      {r.status === 'sent' && r.stats && r.stats.recipients > 0 && <StatsCard s={r.stats} />}
      {r.status === 'sent' && r.stats && !r.stats.recipients && (
        <p className="mt-3 rounded-xl bg-page p-3 text-sm text-muted">השיר נכנס למייל של השבוע ובדרך לאנשי המדיה. הנתונים יופיעו כאן אחרי השליחה.</p>
      )}
      <div className="mt-3">
        <a href={`#/song/${r.id}`} className="btn btn-line btn-sm">{editable ? 'לעריכה' : 'לצפייה בפרטים'}</a>
      </div>
    </article>
  );
}

export default function Dashboard() {
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    call('/me')
      .then(setData)
      .catch((e) => {
        if (e.status === 401) go('/login');
        else setErr(e.message);
      });
  }, []);

  const out = async () => {
    await logout();
    go('/');
  };

  return (
    <div className="min-h-screen bg-page">
      <Header right={<button className="btn btn-line btn-sm" onClick={out}>יציאה</button>} />
      <Page>
        <ErrorBox error={err} />
        {!data && !err && <Spinner />}
        {data && (
          <>
            <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
              <div>
                <h1 className="display text-4xl">שלום {data.artist.name}</h1>
                <p className="text-muted">השירים שלך ומה קורה איתם.</p>
              </div>
              <a href="#/song/new" className="btn btn-air btn-lg hidden lg:inline-flex">＋ שיר חדש</a>
            </div>
            {data.releases.length === 0 ? (
              <div className="card py-10 text-center">
                <p className="display mb-1 text-2xl">עוד אין שירים</p>
                <p className="mb-5 text-muted">מעלים שיר ראשון, ואנחנו נדאג להמשך.</p>
                <a href="#/song/new" className="btn btn-air btn-lg">להעלות שיר</a>
              </div>
            ) : (
              <div className="grid gap-4 lg:grid-cols-2">
                {data.releases.map((r) => <SongCard key={r.id} r={r} />)}
              </div>
            )}
            <div className="sticky-act lg:hidden">
              <a href="#/song/new" className="btn btn-air btn-lg w-full">＋ שיר חדש</a>
            </div>
          </>
        )}
      </Page>
    </div>
  );
}
