// ההגה והדוושות: ג'ויסטיק בצד שמאל, גז ובלם בצד ימין (כמו במשחק העיר), ובמחשב – מקשים
import { useEffect, useRef } from 'react';
import { isTouch } from './lib/quality.js';

const KEYS = {
  ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'brake', KeyS: 'brake',
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
};

/** רווח = שימוש במתנה (onUse).
    onDrive({ dir: -1..1, gas: 0/1, brake: 0/1 }) בכל שינוי */
export function Controls({ onDrive, onUse }) {
  const stick = useRef(null);
  const knob = useRef(null);
  const held = useRef({ keys: new Set(), x: 0, gas: 0, brake: 0, id: null });
  const send = useRef(null);
  const use = useRef(null);
  use.current = onUse;
  send.current = () => {
    const { keys, x, gas, brake } = held.current;
    const has = (k) => ([...keys].some((c) => KEYS[c] === k) ? 1 : 0);
    // קרוב לאמצע ההיגוי עדין יותר
    const dir = has('right') - has('left') + Math.sign(x) * Math.abs(x) ** 1.4;
    onDrive({ dir: Math.max(-1, Math.min(1, dir)), gas: Math.max(gas, has('gas')), brake: Math.max(brake, has('brake')) });
  };

  useEffect(() => {
    const h = held.current;
    const down = (e) => {
      if (e.code === 'Space') {
        e.preventDefault();
        if (!e.repeat) use.current?.();
        return;
      }
      if (!KEYS[e.code] || /INPUT|TEXTAREA/.test(e.target?.tagName || '')) return;
      e.preventDefault();
      h.keys.add(e.code);
      send.current();
    };
    const up = (e) => {
      if (h.keys.delete(e.code)) send.current();
    };
    const clear = () => {
      h.keys.clear();
      Object.assign(h, { x: 0, gas: 0, brake: 0, id: null });
      if (knob.current) knob.current.style.transform = '';
      send.current();
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', clear);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', clear);
      clear();
    };
  }, []);

  if (!isTouch()) return null;
  const turn = (x) => {
    held.current.x = x;
    knob.current.style.transform = `translateX(${x * 40}px)`;
    send.current();
  };
  const move = (e) => {
    const r = stick.current.getBoundingClientRect();
    turn(Math.max(-1, Math.min(1, (e.clientX - r.left - r.width / 2) / (r.width * 0.36))));
  };
  const release = (e) => {
    if (held.current.id !== e.pointerId) return;
    held.current.id = null;
    turn(0);
  };
  const pedal = (name) => {
    const set = (v) => (e) => {
      if (v) e.currentTarget.setPointerCapture?.(e.pointerId);
      e.currentTarget.classList.toggle('on', Boolean(v));
      held.current[name] = v;
      send.current();
    };
    return { onPointerDown: set(1), onPointerUp: set(0), onPointerCancel: set(0), onLostPointerCapture: set(0) };
  };
  const noMenu = (e) => e.preventDefault();
  return (
    <div className="controls" onContextMenu={noMenu}>
      <div
        className="stick" ref={stick} role="group" aria-label="הגה: שמאלה וימינה"
        onPointerDown={(e) => {
          held.current.id = e.pointerId;
          e.currentTarget.setPointerCapture?.(e.pointerId);
          move(e);
        }}
        onPointerMove={(e) => {
          if (held.current.id === e.pointerId) move(e);
        }}
        onPointerUp={release} onPointerCancel={release}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 8l-3 4 3 4M19 8l3 4-3 4" /></svg>
        <i ref={knob} />
      </div>
      <div className="pedals">
        <button type="button" className="pedal brake" {...pedal('brake')}>בלם</button>
        <button type="button" className="pedal gas" {...pedal('gas')}>גז</button>
      </div>
    </div>
  );
}
