import { useEffect, useRef, useState } from 'react';
import { art } from '../lib/art';
import { money } from '../lib/store';

// מספר בספרות זהב
export function GoldNumber({ value, className = '' }) {
  return (
    <span className={`gold-number ${className}`} role="img" aria-label={money(value)}>
      {[...money(value)].map((c, i) => <img key={i} src={art(`n-${c === ',' ? 'c' : c}`)} alt="" />)}
    </span>
  );
}

// סופר עד הסכום: מ-0, או מהמספר הקודם אם הסכום גדל (בסיבובי חינם)
export function useCount(target, ms) {
  const [value, setValue] = useState(0);
  const last = useRef(0);
  useEffect(() => {
    let frame;
    const from = target > last.current ? last.current : 0;
    const start = performance.now();
    const step = (now) => {
      const t = Math.min(1, Math.max(0, (now - start) / ms));
      last.current = Math.round(from + (target - from) * (1 - (1 - t) ** 2));
      setValue(last.current);
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target, ms]);
  return value;
}
