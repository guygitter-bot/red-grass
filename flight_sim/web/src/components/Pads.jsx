// ידית גז ומקל למגע. הכיוונים פיזיים (לא מימין לשמאל): גז משמאל, מקל מימין, כמו בתא טייס
import { useRef } from 'react';
import { stick } from '../lib/controls.js';
import { clamp } from '../lib/geo.js';

const R = 58;

export function StickPad({ onMove, invert }) {
  const knob = useRef(null);
  const at = useRef(null);
  const move = (e) => {
    if (at.current?.id !== e.pointerId) return;
    const dx = e.clientX - at.current.x;
    const dy = e.clientY - at.current.y;
    const l = Math.max(1, Math.hypot(dx, dy) / R);
    if (knob.current) knob.current.style.transform = `translate(${dx / l}px, ${dy / l}px)`;
    onMove(stick(dx, dy, R, invert));
  };
  const up = (e) => {
    if (at.current?.id !== e.pointerId) return;
    at.current = null;
    if (knob.current) knob.current.style.transform = '';
    onMove({ roll: 0, pitch: 0 });
  };
  return (
    <div
      data-pad="stick" role="presentation" className="grid shrink-0 h-[148px] w-[148px] place-items-center rounded-full border border-white/35 bg-glass" style={{ touchAction: 'none' }}
      onPointerDown={(e) => {
        e.stopPropagation();
        const b = e.currentTarget.getBoundingClientRect();
        at.current = { id: e.pointerId, x: b.left + b.width / 2, y: b.top + b.height / 2 };
        e.currentTarget.setPointerCapture(e.pointerId);
        move(e);
      }}
      onPointerMove={move} onPointerUp={up} onPointerCancel={up}
    >
      <span ref={knob} className="h-16 w-16 rounded-full border-2 border-white bg-white/35" />
    </div>
  );
}

/** spring = במסוק: הידית חוזרת לאמצע כשעוזבים */
export function ThrottlePad({ value, onChange, name = 'גז', spring = false }) {
  const box = useRef(null);
  const set = (e) => {
    const b = box.current.getBoundingClientRect();
    onChange(clamp((b.bottom - 14 - e.clientY) / (b.height - 28), 0, 1));
  };
  return (
    <div
      ref={box} data-pad="throttle" role="slider" tabIndex={0} aria-label={name} aria-valuenow={Math.round(value * 100)} aria-valuemin={0} aria-valuemax={100}
      className="relative shrink-0 h-[168px] w-[62px] overflow-hidden rounded-2xl border border-white/35 bg-glass" style={{ touchAction: 'none' }}
      onPointerDown={(e) => {
        e.stopPropagation();
        e.currentTarget.setPointerCapture(e.pointerId);
        set(e);
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) set(e);
      }}
      onPointerUp={() => spring && onChange(0.5)} onPointerCancel={() => spring && onChange(0.5)}
    >
      <span className="absolute inset-x-0 bottom-0 bg-white/35" style={{ height: `${14 + value * 140}px` }} />
      <span className="absolute inset-x-1.5 h-2 rounded bg-white" style={{ bottom: `${10 + value * 140}px` }} />
      <span className="hud absolute inset-x-0 top-2 text-center text-[13px] font-semibold">{name}</span>
      {spring && <span className="absolute inset-x-0 top-1/2 h-px bg-white/60" />}
    </div>
  );
}
