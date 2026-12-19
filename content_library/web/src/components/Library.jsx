// המסך הראשי: נושאים, כרטיסי סרטונים, ו"מה עובד"
import { useState } from 'react';
import Header from './Header';
import { fileUrl } from '../lib/api';
import { fmt, heDate } from '../lib/format';
import { CATEGORIES, categoryAverages, isPosted, topicAverages, totalViews } from '../lib/model';

const ALL = 'הכול';

export default function Library({ lib, page, loading, error, onRetry }) {
  const [cat, setCat] = useState('all');
  const [topic, setTopic] = useState(ALL);
  // קודם קטגוריה (עכשיו / סיפורים והיסטוריה), ובתוכה נושאים
  const inCat = lib.items.filter((i) => cat === 'all' || i.category === cat);
  const topics = [ALL, ...new Set(inCat.map((i) => i.topic))];
  const current = topics.includes(topic) ? topic : ALL;
  const shown = inCat.filter((i) => current === ALL || i.topic === current);
  const bars = topicAverages(inCat, lib.stats);
  const max = Math.max(1, ...bars.map((b) => b.avg));
  const cats = categoryAverages(lib.items, lib.stats);
  const catMax = Math.max(1, ...cats.map((b) => b.avg));
  const tabs = [['all', 'הכול'], ...CATEGORIES];

  return (
    <>
      <Header lib={lib} page={page} />
      <main className="max-w-5xl mx-auto p-4 pb-16">
        {error && (
          <p className="bg-card border border-line rounded-xl p-3 mb-3 text-sm">
            {error} ·{' '}
            <button onClick={onRetry} className="text-red2 font-semibold min-h-11">
              לנסות שוב
            </button>
          </p>
        )}
        <div role="tablist" className="grid grid-cols-3 gap-1 bg-card border border-line rounded-2xl p-1 mt-2">
          {tabs.map(([c, label]) => (
            <button
              key={c}
              role="tab"
              aria-selected={c === cat}
              onClick={() => {
                setCat(c);
                setTopic(ALL);
              }}
              className={`min-h-11 rounded-xl px-2 text-sm sm:text-base font-semibold ${c === cat ? 'bg-red text-white' : ''}`}
            >
              {label} <span className={c === cat ? 'opacity-80' : 'text-muted'}>({c === 'all' ? lib.items.length : lib.items.filter((i) => i.category === c).length})</span>
            </button>
          ))}
        </div>

        <h2 className="text-xl font-bold mt-5 mb-2.5">נושאים</h2>
        <div className="flex gap-2 overflow-x-auto pb-1.5">
          {topics.map((t) => (
            <button key={t} aria-pressed={t === current} onClick={() => setTopic(t)} className={`shrink-0 min-h-11 px-4 rounded-full border ${t === current ? 'bg-ink text-page border-ink' : 'bg-card border-line'}`}>
              {t}
            </button>
          ))}
        </div>

        <h2 className="text-xl font-bold mt-6 mb-2.5">סרטונים</h2>
        {!shown.length && <p className="text-muted py-4">{loading ? 'טוען…' : (lib.items.length ? 'אין סרטונים בקטגוריה הזאת.' : 'עוד אין סרטונים בעמוד הזה – Claude יוסיף אותם כאן')}</p>}
        <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-4">
          {shown.map((i) => {
            const s = lib.stats[i.id];
            const v = totalViews(s);
            return (
              <a key={i.id} href={`#/v/${encodeURIComponent(i.id)}`} className="bg-card border border-line rounded-2xl overflow-hidden flex flex-col">
                {i.thumb ? <img src={fileUrl(i.thumb)} alt="" loading="lazy" className="w-full aspect-[4/5] object-cover bg-black" /> : <div className="w-full aspect-[4/5] bg-black/80" />}
                <div className="p-3">
                  <h3 className="font-bold leading-snug">{i.title}</h3>
                  <div className="flex flex-wrap gap-1.5 mt-1.5 text-xs">
                    <span className="px-2 py-0.5 rounded-full bg-line">{i.topic}</span>
                    {isPosted(s) ? <span className="px-2 py-0.5 rounded-full bg-red text-white">עלה</span> : <span className="px-2 py-0.5 rounded-full bg-line">עוד לא עלה</span>}
                  </div>
                  <p className="text-xs text-muted mt-1.5">
                    {heDate(i.created)}
                    {v ? ` · ${fmt(v)} צפיות` : ''}
                  </p>
                </div>
              </a>
            );
          })}
        </div>

        {cats.length > 1 && (
          <>
            <h2 className="text-xl font-bold mt-8 mb-2.5">מה עובד – עכשיו מול סיפורים</h2>
            <div className="bg-card border border-line rounded-2xl p-4">
              {cats.map((b) => (
                <div key={b.category} className="grid grid-cols-[9em_1fr_4.5em] gap-2.5 items-center py-1.5 text-sm">
                  <span>
                    {b.label} <span className="text-muted">({b.count})</span>
                  </span>
                  <i className="block h-3 rounded-md bg-red" style={{ width: `${Math.max(2, (b.avg / catMax) * 100)}%` }} />
                  <b className="text-end">{fmt(Math.round(b.avg))}</b>
                </div>
              ))}
            </div>
          </>
        )}

        <h2 className="text-xl font-bold mt-8 mb-2.5">מה עובד – ממוצע צפיות לסרטון, לפי נושא</h2>
        <div className="bg-card border border-line rounded-2xl p-4">
          {bars.length ? (
            bars.map((b) => (
              <div key={b.topic} className="grid grid-cols-[7.5em_1fr_4.5em] gap-2.5 items-center py-1.5 text-sm">
                <span>
                  {b.topic} <span className="text-muted">({b.count})</span>
                </span>
                <i className="block h-3 rounded-md bg-red" style={{ width: `${Math.max(2, (b.avg / max) * 100)}%` }} />
                <b className="text-end">{fmt(Math.round(b.avg))}</b>
              </div>
            ))
          ) : (
            <p className="text-muted text-sm">יופיע אחרי שתרשום צפיות בסרטונים שעלו.</p>
          )}
        </div>
      </main>
    </>
  );
}
