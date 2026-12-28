import { useEffect, useRef } from 'react';
import { art } from '../lib/art';

// מזרקה של מטבעות זהב אמיתיים (מטבע של קנישקה, המאה ה-2) – קנבס אחד, עד 70 מטבעות
export default function CoinShower({ count = 60 }) {
  const ref = useRef(null);
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined;
    const canvas = ref.current;
    const g = canvas.getContext('2d');
    const scale = Math.min(1.5, window.devicePixelRatio || 1);
    // לפי החלון ולא לפי הקנבס: ברגע הזה החלון החגיגי עוד לא נפתח והגודל שלו 0
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = w * scale;
    canvas.height = h * scale;
    g.scale(scale, scale);
    const img = new Image();
    img.src = art('coin');
    const reset = (c, first) => {
      const side = Math.random() < 0.5 ? -1 : 1;
      return Object.assign(c, {
        x: w / 2 + side * w * (0.15 + Math.random() * 0.3), y: h + 30 + (first ? Math.random() * h * 0.9 : 0),
        vx: -side * Math.random() * w * 0.22, vy: -h * (1 + Math.random() * 0.45),
        size: 26 + Math.random() * 30, spin: Math.random() * 6, rate: 5 + Math.random() * 9, tilt: Math.random() * 3,
      });
    };
    const coins = Array.from({ length: count }, () => reset({}, true));
    let last = performance.now();
    let frame = requestAnimationFrame(function draw(now) {
      const dt = Math.min(0.04, (now - last) / 1000);
      last = now;
      g.clearRect(0, 0, w, h);
      coins.forEach((c) => {
        c.vy += h * 1.25 * dt;
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.spin += c.rate * dt;
        if (c.y > h + 60 && c.vy > 0) reset(c, false);
        const face = Math.cos(c.spin);
        g.save();
        g.translate(c.x, c.y);
        g.rotate(c.tilt);
        // עובי המטבע נראה כשהוא מהצד
        g.fillStyle = '#8a5210';
        g.beginPath();
        g.ellipse(2, 0, Math.max(3, Math.abs(face) * c.size * 0.5) + 1.5, c.size * 0.5, 0, 0, 7);
        g.fill();
        g.scale(Math.max(0.06, Math.abs(face)), 1);
        if (img.complete && img.naturalWidth) g.drawImage(img, -c.size / 2, -c.size / 2, c.size, c.size);
        g.restore();
      });
      frame = requestAnimationFrame(draw);
    });
    return () => cancelAnimationFrame(frame);
  }, [count]);
  return <canvas ref={ref} className="coins" aria-hidden="true" />;
}
