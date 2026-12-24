// מסכי המרוץ: תפריט, חדר המתנה, ותוצאות
import { useEffect, useState } from 'react';
import { CODE_RE, CUPS, MAX_NAME, MAX_PLAYERS, standings } from '../../api/model.js';
import { Icon, Star } from './Icons.jsx';
import { clockText, COLORS } from './lib/progress.js';
import { WORLDS, worldById } from './lib/worlds.js';

export const hexOf = (id) => COLORS.find((c) => c.id === id)?.hex || '#1b93b4';
const HARD = [[0, 'קל'], [2, 'בינוני'], [4, 'קשה']];
const cupName = (n) => (n ? `אליפות: ${n} מרוצים` : 'מרוץ אחד');
export const raceLink = (code) => `${window.location.origin}${window.location.pathname}#/r/${code}`;

export function RaceMenu({ name, onName, onQuick, onFriends, onCode, onClose, busy, error }) {
  const [code, setCode] = useState('');
  const clean = code.trim().toUpperCase();
  return (
    <div className="shade" role="dialog" aria-modal="true" aria-label="מרוץ מול אחרים">
      <div className="panel race">
        <h2>מרוץ מול אחרים</h2>
        <p>עד {MAX_PLAYERS} מכוניות יוצאות יחד על אותו מסלול</p>
        {error && <p className="oops" role="alert">{error}</p>}
        <button type="button" className="key go" disabled={busy} onClick={onQuick}>מרוץ מהיר<small>נגד מי שמחובר עכשיו</small></button>
        <label>השם שלך במרוץ עם חברים
          <input value={name} maxLength={MAX_NAME} placeholder="איך קוראים לך?" autoComplete="off" onChange={(e) => onName(e.target.value)} />
        </label>
        <button type="button" className="key" disabled={busy} onClick={onFriends}>לפתוח מרוץ לחברים</button>
        <form onSubmit={(e) => {
          e.preventDefault();
          if (CODE_RE.test(clean)) onCode(clean);
        }}
        >
          <input value={code} maxLength={5} dir="ltr" placeholder="קוד מחבר" aria-label="קוד מרוץ מחבר" autoCapitalize="characters" autoComplete="off" onChange={(e) => setCode(e.target.value)} />
          <button type="submit" className="key" disabled={busy || !CODE_RE.test(clean)}>להצטרף</button>
        </form>
        <button type="button" className="plain" onClick={onClose}>חזרה</button>
      </div>
    </div>
  );
}

export function Lobby({ room, now, linked, onSet, onStart, onLeave, onName }) {
  const [, tick] = useState(0);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 500);
    return () => clearInterval(t);
  }, []);
  const host = room.hostId === room.you;
  const here = room.players.filter((p) => p.on);
  const left = room.autoAt ? Math.max(0, Math.ceil((room.autoAt - now()) / 1000)) : null;
  const mine = room.players.find((p) => p.id === room.you);
  const share = async () => {
    const url = raceLink(room.code);
    const text = `בואו למרוץ מולי במכונית קטנה! הקוד: ${room.code}`;
    try {
      if (navigator.share) await navigator.share({ text, url });
      else {
        await navigator.clipboard.writeText(`${text}\n${url}`);
        setCopied(true);
      }
    } catch {
      // המשתמש סגר את חלון השיתוף
    }
  };
  return (
    <div className="shade" role="dialog" aria-modal="true" aria-label="חדר המתנה למרוץ">
      <div className="panel race lobby">
        <h2>{room.open ? 'מרוץ מהיר' : 'מרוץ חברים'}</h2>
        {!linked && <p className="oops" role="status">החיבור נפל, מתחברים שוב</p>}
        <ul className="grid">
          {Array.from({ length: MAX_PLAYERS }, (_, i) => {
            const p = room.players[i];
            return (
              <li key={i} data-empty={!p || !p.on || undefined}>
                <i style={{ background: p ? hexOf(p.color) : undefined }} />
                <span>{p ? p.name : 'מקום פנוי'}{p && p.id === room.you && <em> (אני)</em>}</span>
              </li>
            );
          })}
        </ul>
        {!room.open && mine && (
          <label>השם שלי
            <input defaultValue={mine.name} maxLength={MAX_NAME} autoComplete="off" onBlur={(e) => e.target.value.trim() && e.target.value !== mine.name && onName(e.target.value)} />
          </label>
        )}
        {!room.open && host ? (
          <>
            <div className="picks worldpick" role="group" aria-label="באיזה עולם">
              {WORLDS.map((w) => (
                <button type="button" key={w.id} aria-pressed={room.world === w.id} aria-label={w.name} onClick={() => onSet({ world: w.id })}>
                  <img src={`${import.meta.env.BASE_URL}assets/th_${w.id}.webp`} alt="" draggable="false" />
                </button>
              ))}
            </div>
            <div className="picks" role="group" aria-label="כמה מרוצים">
              {CUPS.map((n) => <button type="button" key={n} aria-pressed={room.cup === n} onClick={() => onSet({ cup: n })}>{n ? <>אליפות<small>{n === WORLDS.length ? `כל ${n} העולמות` : `${n} מרוצים`}</small></> : 'מרוץ אחד'}</button>)}
            </div>
            <div className="picks" role="group" aria-label="רמת קושי">
              {HARD.map(([l, n]) => <button type="button" key={l} aria-pressed={room.level === l} onClick={() => onSet({ level: l })}>{n}</button>)}
            </div>
          </>
        ) : <p>{room.cup > 0 && <><b>{cupName(room.cup)}</b>. מתחילים ב</>}{!room.cup && 'המרוץ הבא: '}<b>{worldById(room.world).name}</b></p>}
        <button type="button" className="key" onClick={share}>{copied ? 'הקישור הועתק' : 'להזמין חברים'}<small>קוד המרוץ: <bdi dir="ltr">{room.code}</bdi></small></button>
        {room.open
          ? <p className="wait" role="status">{left === null ? 'מחפשים יריבים. אפשר גם להזמין חבר בקישור' : `יוצאים לדרך בעוד ${left}`}</p>
          : host
            ? <button type="button" className="key go" disabled={here.length < 2} onClick={onStart}>{here.length < 2 ? 'מחכים לעוד שחקן' : room.cup ? 'מתחילים אליפות!' : 'מתחילים!'}</button>
            : <p className="wait" role="status">מחכים שמי שפתח את המרוץ יתחיל</p>}
        <button type="button" className="plain" onClick={onLeave}>לצאת מהמרוץ</button>
      </div>
    </div>
  );
}

export function Podium({ room, onAgain, onLeave, now }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 500);
    return () => clearInterval(t);
  }, []);
  const place = room.players.findIndex((p) => p.id === room.you);
  const mine = room.players[place];
  const title = !mine?.ms ? 'הזמן נגמר' : ['ניצחת!', 'מקום שני!', 'מקום שלישי', 'מקום רביעי'][place];
  const table = room.cup > 0 && (
    <ol className="grid board cup">
      {standings(room.players).map((p, i) => (
        <li key={p.id} data-me={p.id === room.you || undefined} data-first={(room.over && i === 0) || undefined}>
          <b>{i + 1}</b><i style={{ background: hexOf(p.color) }} /><span>{p.name}</span>
          <span className="score"><Icon name="cup" />{p.wins}</span><span className="score"><Star on />{p.stars}</span>
        </li>
      ))}
    </ol>
  );
  if (room.cup > 0 && room.over) {
    const best = standings(room.players)[0];
    return (
      <div className="shade" role="dialog" aria-modal="true" aria-label="סיום האליפות">
        <div className="panel race champ">
          <Icon name="cup" />
          <h2>{best.id === room.you ? 'האליפות שלך!' : `האליפות של ${best.name}!`}</h2>
          <p>{best.wins === 1 ? 'ניצחון אחד' : `${best.wins} ניצחונות`} מתוך {room.round + 1} מרוצים</p>
          {table}
          <p className="fine">בשוויון בניצחונות, מי שאסף יותר כוכבים מנצח</p>
          <button type="button" className="key go" onClick={onAgain}>עוד אליפות</button>
          <button type="button" className="plain" onClick={onLeave}>למסך הבית</button>
        </div>
      </div>
    );
  }
  const ready = room.players.filter((p) => p.on && p.next).length;
  return (
    <div className="shade" role="dialog" aria-modal="true" aria-label="תוצאות המרוץ">
      <div className="panel race">
        <h2>{title}</h2>
        <ol className="grid board">
          {room.players.map((p, i) => (
            <li key={p.id} data-me={p.id === room.you || undefined}>
              <b>{i + 1}</b><i style={{ background: hexOf(p.color) }} /><span>{p.name}</span>
              <bdi dir="ltr">{p.ms ? clockText(p.ms / 1000) : p.out ? 'יצא' : 'לא סיים'}</bdi>
            </li>
          ))}
        </ol>
        {room.cup > 0 ? (
          <>
            <h3>האליפות אחרי {room.round + 1} מתוך {room.cup}</h3>
            {table}
            <button type="button" className="key go" disabled={mine?.next} onClick={onAgain}>
              {room.players.filter((p) => p.on).length < 2 ? 'מחכים שמישהו יחזור' : mine?.next ? `מחכים לכולם (${ready}/${room.players.filter((p) => p.on).length})` : 'למרוץ הבא'}
              <small>{worldById(room.order[room.round + 1]).name}, מתחיל בעוד {Math.max(0, Math.ceil((room.autoAt - now()) / 1000))}</small>
            </button>
          </>
        ) : <button type="button" className="key go" onClick={onAgain}>עוד מרוץ</button>}
        <button type="button" className="plain" onClick={onLeave}>למסך הבית</button>
      </div>
    </div>
  );
}

/** סרגל המרוץ למעלה: כל מכונית היא נקודה על הדרך, ובצד המקום שלי */
export function RaceBar({ room, dots, rank, onLeave }) {
  return (
    <div className="hud">
      <button type="button" className="round" aria-label="לצאת מהמרוץ" onClick={onLeave}><Icon name="close" /></button>
      <div className="mid">
        <div className="bar lanes">
          {room.players.map((p) => <i key={p.id} data-me={p.id === room.you || undefined} style={{ background: hexOf(p.color) }} ref={(el) => { dots.current[p.id] = el; }} />)}
        </div>
      </div>
      <span className="tally rank" aria-label="המקום שלי"><b ref={rank}>1</b>/{room.players.length}</span>
    </div>
  );
}
