// פס גרירה עבה עם שמש קטנה בקצה
export default function Fader({ label, value, onStart, onChange, min = 0, max = 100, show }) {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <label className="fader" style={{ '--p': `${pct}%` }}>
      <span>{label}{show !== undefined && <b>{show}</b>}</span>
      <input type="range" min={min} max={max} value={value} onPointerDown={onStart} onKeyDown={onStart} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );
}
