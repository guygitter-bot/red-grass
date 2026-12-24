// המתנות: הכפתור בזמן נסיעה, הדיו על המסך, והמתנות שנפתחות במסך הבית
import { useState } from 'react';
import { GIFT_STARS, ITEMS } from './lib/items.js';
import { PRESENT_STARS, presentsLeft, TRAILS_LIST, waitingPresents, withPresent } from './lib/progress.js';
import { Icon, Star } from './Icons.jsx';

const ART = {
  chili: <><path d="M20 6c3 5 1 14-13 15 6-4 5-10 6-14z" fill="#e3170d" /><path d="M12.500 7c2-3 6-3 8-.5-2 2-6 2.500-8 .5z" fill="#3f9b2f" /><path d="M17 5c0-2 1-3 3-3" fill="none" stroke="#3f9b2f" strokeWidth="2" strokeLinecap="round" /></>,
  donut: <><circle cx="12" cy="12" r="10" fill="#d99a4e" /><circle cx="12" cy="11.500" r="8.600" fill="#ff6fae" /><circle cx="12" cy="12" r="3.400" fill="var(--card)" /><path d="M7 8l1.500 1M16 7l-1 1.500M18 13l-1.800-.3M8 16l1-1.300M14 17.500l-.5-1.600" stroke="#fff" strokeWidth="1.700" strokeLinecap="round" /></>,
  bubble: <><circle cx="12" cy="12" r="10" fill="#aee6ff" stroke="#2ba3e0" strokeWidth="2" /><path d="M7 9c1-2 2.500-3 4.500-3.200" fill="none" stroke="#fff" strokeWidth="2.500" strokeLinecap="round" /></>,
  magnet: <><path d="M4 14V11a8 8 0 0 1 16 0v3h-5v-3a3 3 0 0 0-6 0v3z" fill="#e2231a" /><path d="M4 15h5v5H4zM15 15h5v5h-5z" fill="#8c98a3" /></>,
  peel: <><path d="M11 3h3l.5 6C20 11 22 16 21.500 20 18 18 15.500 16 14 13c-.3 4-1.500 7-4 9-1-4-1-6-.5-9C8 15.500 5 17.500 2 18c0-4 3-8 8.500-9z" fill="#ffd52e" stroke="#a87c00" strokeWidth="1.200" strokeLinejoin="round" /></>,
  heart: <path d="M12 20.500C5 15.800 2.800 12.300 2.800 8.900 2.800 6 5 4 7.500 4 9.400 4 11 5 12 6.700 13 5 14.600 4 16.500 4 19 4 21.200 6 21.200 8.900c0 3.400-2.200 6.900-9.200 11.600z" fill="#e0281c" />,
  zap: <path d="M14 1L4 14h6l-2 9L19 9h-6.500z" fill="#ffd21f" stroke="#a86a00" strokeWidth="1.400" strokeLinejoin="round" />,
  ink: <path d="M12 2c4.500 0 7 3 6.500 7 2.500.5 4 2 3 4s-3 1.500-4 1c.5 3-.5 6-2.500 6s-1.500-3-3-3-1 5-3.500 4.500S7 17 6.500 15C4 17 1.500 15.500 2 13s2.500-2.500 3.500-3C4.500 5 8 2 12 2z" fill="#3b2a6b" />,
};
export const ItemArt = ({ kind }) => <svg className="art" viewBox="0 0 24 24" aria-hidden="true">{ART[kind]}</svg>;

/** כפתור המתנה: סביבו מד הכוכבים למתנה הבאה */
export function GiftButton({ gifts, meter, onUse }) {
  const [now, next] = gifts;
  const turn = 2 * Math.PI * 34;
  return (
    <button
      type="button" className="gift" data-full={now ? '' : undefined} aria-label={now ? `להשתמש ב${ITEMS[now].name}` : `עוד ${GIFT_STARS - meter} כוכבים למתנה`}
      onPointerDown={(e) => {
        e.preventDefault();
        onUse();
      }}
    >
      <svg className="ring" viewBox="0 0 76 76" aria-hidden="true">
        <circle cx="38" cy="38" r="34" /><circle className="fill" cx="38" cy="38" r="34" strokeDasharray={turn} strokeDashoffset={turn * (1 - meter / GIFT_STARS)} />
      </svg>
      {now ? <ItemArt key={now} kind={now} /> : <span className="more"><Star on />{GIFT_STARS - meter}</span>}
      {next && <span className="next"><ItemArt kind={next} /></span>}
    </button>
  );
}

export function Ink() {
  return (
    <svg className="ink" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      {[[30, 30, 19], [68, 24, 14], [55, 52, 17], [18, 58, 11], [84, 50, 11], [42, 12, 9]].map(([x, y, r], i) => (
        <g key={i}><ellipse cx={x} cy={y} rx={r} ry={r * 0.62} /><ellipse cx={x + r * 0.8} cy={y + r * 0.5} rx={r * 0.3} ry={r * 0.24} /><rect x={x - r * 0.3} y={y} width={r * 0.22} height={r * 1.3} rx="1" /></g>
      ))}
    </svg>
  );
}

/** מסך הבית: מתנות על כוכבים שנאספו, והשובלים שנפתחו */
export function Presents({ saved, keep, tap }) {
  const [opened, setOpened] = useState(null);
  const wait = waitingPresents(saved);
  const open = () => {
    tap();
    const next = withPresent(saved);
    setOpened(TRAILS_LIST.find((t) => t.id === next.trail));
    keep(withPresent);
  };
  return (
    <div className="panel colors presents">
      <h2>מתנות</h2>
      {wait > 0
        ? <button type="button" className="key go" onClick={open}><Icon name="gift" />לפתוח מתנה{wait > 1 && ` (${wait})`}</button>
        : presentsLeft(saved) > 0
          ? <p>עוד <b>{PRESENT_STARS - (saved.coins % PRESENT_STARS)}</b> כוכבי זהב למתנה הבאה. אוספים אותם בכל נסיעה</p>
          : <p>פתחתם את כל המתנות!</p>}
      {opened && <p className="won" role="status">קיבלתם <b>{opened.name}</b>!</p>}
      <div>
        {TRAILS_LIST.map((t, i) => {
          const got = i <= saved.presents;
          return (
            <button type="button" key={t.id} disabled={!got} aria-pressed={saved.trail === t.id} onClick={() => { tap(); keep((p) => ({ ...p, trail: t.id })); }}>
              <i style={{ background: got ? t.look : undefined }} />{got ? t.name : <Icon name="lock" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}
