// סימוני המשימה על המסך: מסגרות למטרות, חץ בשוליים למה שלא נראה, כוונת, ונקודת הפגיעה של הפצצה. נכתב ישר ל-DOM בכל תמונה.
const COLOR = { foe: '#ff5a4d', goal: '#ffd24a', sam: '#ff8a3c', way: '#7dffb0' };

export function Marks({ refs }) {
  const set = (k) => (el) => {
    refs.current[k] = el;
  };
  return (
    <>
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} ref={(el) => { refs.current.pins[i] = el; }} className="absolute left-0 top-0 h-0 w-0 opacity-0">
          <svg width="44" height="44" viewBox="-22 -22 44 44" className="absolute -left-[22px] -top-[22px] overflow-visible" fill="none" stroke="currentColor" strokeWidth="2.4" style={{ filter: 'drop-shadow(0 1px 2px rgb(0 0 0 / .7))' }}>
            <g><path d="M-13-6v-7h7M13-6v-7h-7M-13 6v7h7M13 6v7h-7" /><circle r="19" strokeWidth="2" /></g>
            <path d="M-9-10L12 0L-9 10L-4 0Z" fill="currentColor" stroke="none" />
          </svg>
          <span dir="rtl" className="absolute left-1/2 top-[18px] -translate-x-1/2 whitespace-nowrap text-center text-[13px] font-semibold leading-tight" />
        </div>
      ))}
      <svg ref={set('nose')} width="56" height="56" viewBox="-28 -28 56 56" className="absolute -left-7 -top-7 opacity-0" fill="none" stroke="#b9f56b" strokeWidth="2"><circle r="15" /><path d="M0-25v10M0 25v-10M-25 0h10M25 0h-10" /><circle r="1.6" fill="#b9f56b" stroke="none" /></svg>
      <svg ref={set('pip')} width="60" height="60" viewBox="-30 -30 60 60" className="absolute -left-[30px] -top-[30px] opacity-0" fill="none" stroke="#ffd24a" strokeWidth="2.4"><circle r="20" strokeDasharray="8 5" /><path d="M-6 0h12M0-6v12" /></svg>
    </>
  );
}

const far = (d) => (d < 1000 ? `${Math.round(d / 10) * 10} מ׳` : `${(d / 1000).toFixed(d < 10000 ? 1 : 0)} ק״מ`);

export function drawMarks(r, s) {
  r.pins.forEach((el, i) => {
    if (!el) return;
    const p = s?.pins[i];
    el.style.opacity = p ? '1' : '0';
    if (!p) return;
    el.style.transform = `translate(${p.x}px, ${p.y}px)`;
    el.style.color = COLOR[p.kind];
    const [svg, label] = el.children;
    const [box, arrow] = svg.children;
    box.style.display = p.turn === null ? '' : 'none';
    box.children[1].style.display = p.lock ? '' : 'none';
    arrow.style.display = p.turn === null ? 'none' : '';
    if (p.turn !== null) arrow.setAttribute('transform', `rotate(${(p.turn * 180) / Math.PI})`);
    // בשוליים – רק המרחק, כדי שהשם לא ייחתך
    const t = p.quiet ? '' : p.turn === null ? `${p.name} ${far(p.d)}` : far(p.d);
    if (label.textContent !== t) label.textContent = t;
    label.style.color = '#fff';
  });
  for (const k of ['nose', 'pip']) {
    const el = r[k];
    const p = s?.[k];
    if (!el) continue;
    el.style.opacity = p ? '1' : '0';
    if (p) el.style.transform = `translate(${p[0]}px, ${p[1]}px)`;
  }
}
