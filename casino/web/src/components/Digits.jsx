import { useEffect, useState } from 'react';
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

// סופר מ-0 עד הסכום
export function useCount(target, ms) {
  const [value, setValue] = useState(0);
  useEffect(() => {
    let frame;
    const start = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - start) / ms);
      setValue(Math.round(target * (1 - (1 - t) ** 2)));
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target, ms]);
  return value;
}
