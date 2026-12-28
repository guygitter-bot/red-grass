// ההגה, ידית המנוע ושעון הרוח. הכיוונים פיזיים: הגה משמאל, מנוע מימין
import { useRef } from 'react';
import { clamp } from '../lib/geo.js';

/** הגה שמסובבים באצבע. כשעוזבים הוא חוזר לאמצע */
export function Wheel({ refs, onTurn }) {
  const at = useRef(null);
  const ang = (e, b) => Math.atan2(e.clientX - (b.left + b.width / 2), -(e.clientY - (b.top + b.height / 2)));
  const up = (e) => {
    if (at.current?.id !== e.pointerId) return;
    at.current = null;
    onTurn(null);
  };
  return (
    <div
      data-pad="wheel" role="slider" tabIndex={-1} aria-label="הגה" aria-valuemin={-100} aria-valuemax={100} aria-valuenow={0} className="sea-wheel"
      onPointerDown={(e) => {
        e.stopPropagation();
        const b = e.currentTarget.getBoundingClientRect();
        at.current = { id: e.pointerId, b, a: ang(e, b), v: 0 };
        e.currentTarget.setPointerCapture(e.pointerId);
        onTurn(0);
      }}
      onPointerMove={(e) => {
        const q = at.current;
        if (q?.id !== e.pointerId) return;
        const n = ang(e, q.b);
        let d = n - q.a;
        if (d > Math.PI) d -= Math.PI * 2;
        if (d < -Math.PI) d += Math.PI * 2;
        q.a = n;
        q.v = clamp(q.v + d / 1.9, -1, 1);
        onTurn(q.v);
      }}
      onPointerUp={up} onPointerCancel={up}
    >
      <svg viewBox="-70 -70 140 140" ref={refs} aria-hidden="true">
        <g fill="none" stroke="#fff" strokeLinecap="round">
          {[0, 60, 120, 180, 240, 300].map((a) => <path key={a} strokeWidth="5" d="M0-13V-52" transform={`rotate(${a})`} />)}
          {[0, 60, 120, 180, 240, 300].map((a) => <path key={a} strokeWidth="7" d="M0-58V-66" transform={`rotate(${a})`} />)}
          <circle r="54" strokeWidth="9" /><circle r="11" strokeWidth="5" />
        </g>
        <path d="M-8-54H8" stroke="#0b63b4" strokeWidth="9" />
      </svg>
    </div>
  );
}

/** ידית מנוע: למעלה קדימה, באמצע סרק, למטה אחורה */
export function Lever({ value, rpm, onChange }) {
  const box = useRef(null);
  const set = (e) => {
    const b = box.current.getBoundingClientRect();
    const v = clamp(((b.top + b.bottom) / 2 - e.clientY) / (b.height / 2 - 24), -1, 1);
    onChange(Math.abs(v) < 0.13 ? 0 : v);
  };
  return (
    <div
      ref={box} data-pad="lever" role="slider" tabIndex={-1} aria-label="מנוע" aria-valuenow={Math.round(value * 100)} aria-valuemin={-100} aria-valuemax={100} className="sea-lever"
      onPointerDown={(e) => {
        e.stopPropagation();
        e.currentTarget.setPointerCapture(e.pointerId);
        set(e);
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) set(e);
      }}
    >
      <span className="top-1.5">קדימה</span><span className="bottom-1.5">אחורה</span>
      <i style={{ top: '50%', height: 1, opacity: 0.6 }} />
      <b style={{ top: `calc(50% - ${value} * (50% - 24px))` }} data-n={value === 0 || undefined}>{value === 0 ? 'סרק' : <small ref={rpm} dir="ltr" />}</b>
    </div>
  );
}

/** שעון הרוח: היאכטה מלמעלה, החץ מראה מאיפה הרוח באה. המספרים נכתבים ישר מהלולאה */
export function WindDial({ refs }) {
  const put = (k) => (e) => {
    refs.current[k] = e;
  };
  return (
    <svg viewBox="-60 -60 120 120" className="sea-dial" role="img" aria-label="רוח">
      <circle r="56" fill="rgb(9 48 82 / .62)" stroke="rgb(255 255 255 / .4)" strokeWidth="1.5" />
      {Array.from({ length: 12 }, (_, i) => <path key={i} d="M0-55v6" stroke="#fff" strokeWidth="1.6" opacity=".7" transform={`rotate(${i * 30})`} />)}
      <path d="M0-31C8-20 10-8 10 4 10 14 8 21 7 26H-7C-8 21-10 14-10 4-10-8-8-20 0-31Z" fill="rgb(255 255 255 / .92)" />
      <path ref={put('boom')} d="M0-8V17" stroke="#0b63b4" strokeWidth="3" strokeLinecap="round" />
      <g ref={put('wind')}><path d="M0-34-8-55H8Z" fill="#8fd0ff" stroke="#0b2f50" strokeWidth="1.5" /></g>
      <g ref={put('fl')} opacity="0"><path d="M-14-10v7M-14 6v7" stroke="#8fd0ff" strokeWidth="4" strokeLinecap="round" /></g>
      <g ref={put('fr')} opacity="0"><path d="M14-10v7M14 6v7" stroke="#8fd0ff" strokeWidth="4" strokeLinecap="round" /></g>
      <path ref={put('fb')} opacity="0" d="M-4 31H4" stroke="#8fd0ff" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}
