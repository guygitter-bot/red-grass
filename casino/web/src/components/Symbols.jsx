// ציורי הסמלים – כולם מקוריים, SVG. SymbolDefs נטען פעם אחת, ו-Sym רק מצביע עליו.
export const NAMES = {
  queen: 'נפר המלכה', moon: 'ירח מלא', cat: 'חתול שחור', ibis: 'מגלן', boat: 'סירת קנים', lotus: 'לוטוס',
  scarab: 'חיפושית', coral: 'אלמוג', sun: 'שמש', leaf: 'עלה', drop: 'טיפה',
};

function Amulet({ id, fill, edge, children }) {
  return (
    <symbol id={`s-${id}`} viewBox="0 0 100 100">
      <circle cx="50" cy="18" r="7" fill="none" stroke={edge} strokeWidth="4" />
      <circle cx="50" cy="56" r="33" fill={edge} />
      <circle cx="50" cy="54" r="30" fill={fill} />
      {children}
    </symbol>
  );
}

const PETALS = [-64, -32, 0, 32, 64];

export function SymbolDefs() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
      <symbol id="s-queen" viewBox="0 0 100 100">
        {/* הילת ירח, תלתלים, פנים, כתר סהר */}
        <circle cx="50" cy="50" r="46" fill="#ff6f59" />
        <circle cx="50" cy="50" r="41" fill="#ff917c" />
        <g fill="#241645">
          <circle cx="50" cy="38" r="23" /><circle cx="28" cy="46" r="13" /><circle cx="72" cy="46" r="13" />
          <circle cx="25" cy="62" r="12" /><circle cx="75" cy="62" r="12" /><circle cx="30" cy="75" r="10" /><circle cx="70" cy="75" r="10" />
        </g>
        <path d="M43 68h14v14H43z" fill="#8a4a32" />
        <path d="M20 96c3-14 16-18 30-18s27 4 30 18c-9 5-51 5-60 0z" fill="#6fe3c4" />
        <path d="M31 81c6 9 32 9 38 0" fill="none" stroke="#f4ecd0" strokeWidth="4" />
        <path d="M33 47c0-14 8-19 17-19s17 5 17 19c0 15-8 26-17 26S33 62 33 47z" fill="#a55c3e" />
        <path d="M34 42c4-9 10-13 16-13s12 4 16 13c-5-4-10-6-16-6s-11 2-16 6z" fill="#241645" />
        <g fill="none" stroke="#241645" strokeWidth="2" strokeLinecap="round">
          <path d="M37 45c3-2 6-2 9 0M54 45c3-2 6-2 9 0" />
        </g>
        <path d="M37 51c3-4 7-4 10 0-3 3-7 3-10 0zM53 51c3-4 7-4 10 0-3 3-7 3-10 0z" fill="#fffaf0" />
        <circle cx="42" cy="51" r="2.2" fill="#241645" /><circle cx="58" cy="51" r="2.2" fill="#241645" />
        <path d="M46 63c3 3 5 3 8 0-2-2-3-1-4-1s-2-1-4 1z" fill="#ff6f59" />
        <g fill="#6fe3c4"><circle cx="38" cy="58" r="1.4" /><circle cx="62" cy="58" r="1.4" /><circle cx="50" cy="40" r="1.8" /></g>
        <path d="M34 9c0 12 7 19 16 19s16-7 16-19c-3 8-9 12-16 12S37 17 34 9z" fill="#f4ecd0" />
        <circle cx="50" cy="13" r="4" fill="#6fe3c4" />
        <g fill="#f4ecd0"><circle cx="27" cy="68" r="3" /><circle cx="73" cy="68" r="3" /></g>
      </symbol>

      <symbol id="s-moon" viewBox="0 0 100 100">
        <circle cx="50" cy="50" r="46" fill="#f4ecd0" opacity=".22" />
        <circle cx="50" cy="50" r="38" fill="#f4ecd0" />
        <path d="M50 12a38 38 0 0 1 0 76 52 52 0 0 0 0-76z" fill="#dccf9f" />
        <g fill="#cdbd87"><circle cx="38" cy="36" r="7" /><circle cx="60" cy="58" r="9" /><circle cx="35" cy="64" r="4" /><circle cx="60" cy="31" r="4" /></g>
      </symbol>

      <symbol id="s-cat" viewBox="0 0 100 100">
        <path d="M70 90c18-4 20-22 12-30" fill="none" stroke="#4b36a0" strokeWidth="7" strokeLinecap="round" />
        <path d="M30 92c-2-22 4-32 9-40l22 0c7 10 14 22 12 40z" fill="#4b36a0" />
        <path d="M28 10l12 10h20l12-10 1 28c0 12-10 20-23 20S27 50 27 38z" fill="#5d46bd" />
        <path d="M32 18l6 6-5 5zM68 18l-6 6 5 5z" fill="#ff917c" />
        <path d="M34 37c4-5 10-4 12 1-4 4-9 4-12-1zM66 37c-4-5-10-4-12 1 4 4 9 4 12-1z" fill="#6fe3c4" />
        <path d="M40 34v7M60 34v7" stroke="#1b1238" strokeWidth="2.6" />
        <path d="M47 45h6l-3 4z" fill="#ff917c" />
        <path d="M34 58c8 6 24 6 32 0l2 8c-10 7-26 7-36 0z" fill="#ffc861" />
        <circle cx="50" cy="69" r="5" fill="#ff6f59" />
        <path d="M44 92V76M57 92V76" stroke="#38267f" strokeWidth="3" />
      </symbol>

      <symbol id="s-ibis" viewBox="0 0 100 100">
        <path d="M46 70v22M58 70v22M40 93h12M54 93h12" stroke="#ff6f59" strokeWidth="4" strokeLinecap="round" />
        <path d="M34 30c-10 14 0 22 2 28" fill="none" stroke="#1b1238" strokeWidth="9" strokeLinecap="round" />
        <path d="M30 56c14-14 40-12 60 6-12 14-46 20-58 6-3-4-4-8-2-12z" fill="#fff8ea" />
        <path d="M54 56c14-2 26 2 40 8-14 8-28 8-40-8z" fill="#8f7be0" />
        <path d="M62 60c8 0 16 2 24 4" stroke="#fff8ea" strokeWidth="2.5" />
        <circle cx="38" cy="22" r="11" fill="#1b1238" stroke="#8f7be0" strokeWidth="2.5" />
        <path d="M31 24C16 22 9 34 10 50" fill="none" stroke="#ffc861" strokeWidth="6" strokeLinecap="round" />
        <circle cx="37" cy="20" r="3" fill="#6fe3c4" />
      </symbol>

      <symbol id="s-boat" viewBox="0 0 100 100">
        <path d="M50 12v54" stroke="#b5793c" strokeWidth="4" />
        <path d="M54 14c26 10 32 30 28 46H54z" fill="#ff917c" />
        <path d="M55 30c16 3 25 8 28 14l0 8C78 46 68 42 55 41z" fill="#fff8ea" />
        <path d="M46 20v40H20c4-18 14-32 26-40z" fill="#fff8ea" />
        <path d="M6 56c8 0 10 10 16 10h56c6 0 8-10 16-10 0 18-12 28-26 28H32C18 84 6 74 6 56z" fill="#ffc861" />
        <path d="M24 66v17M38 66v18M62 66v18M76 66v17" stroke="#c98a35" strokeWidth="3.5" />
        <path d="M6 91c8-6 14-6 22 0s14 6 22 0 14-6 22 0 14 6 22 0" fill="none" stroke="#6fe3c4" strokeWidth="4" strokeLinecap="round" />
      </symbol>

      <symbol id="s-lotus" viewBox="0 0 100 100">
        <path d="M50 62v30" stroke="#33b28f" strokeWidth="6" strokeLinecap="round" />
        <path d="M50 88c-16 2-26-4-30-14 14-2 25 3 30 14zM50 88c16 2 26-4 30-14-14-2-25 3-30 14z" fill="#33b28f" />
        {PETALS.map((a) => (
          <path key={a} d="M50 68C36 52 38 28 50 14c12 14 14 38 0 54z" transform={`rotate(${a} 50 68)`} fill={a % 64 ? '#ffb3d1' : '#f583b4'} stroke="#c9518a" strokeWidth="1.5" />
        ))}
        <circle cx="50" cy="64" r="8" fill="#ffc861" />
      </symbol>

      <symbol id="s-scarab" viewBox="0 0 100 100">
        <g fill="none" stroke="#1d8f79" strokeWidth="5" strokeLinecap="round">
          <path d="M28 42L12 32M26 58H8M30 72L16 86M72 42l16-10M74 58h18M70 72l14 14" />
        </g>
        <circle cx="50" cy="16" r="9" fill="#ff6f59" />
        <path d="M34 34c0-10 32-10 32 0z" fill="#157a68" />
        <path d="M26 46c0-12 48-12 48 0z" fill="#6fe3c4" />
        <path d="M24 50h52c4 26-10 42-26 42S20 76 24 50z" fill="#2fb99b" />
        <path d="M50 50v42" stroke="#157a68" strokeWidth="3.5" />
        <path d="M33 58c-1 10 2 18 7 24M67 58c1 10-2 18-7 24" fill="none" stroke="#a9f5e0" strokeWidth="3.5" strokeLinecap="round" />
      </symbol>

      <Amulet id="coral" fill="#e5533f" edge="#8f2a24">
        <path d="M50 76V44M50 62L36 50v-8M50 56l14-10v-9M50 46l-7-9" fill="none" stroke="#ffd2c4" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
      </Amulet>
      <Amulet id="sun" fill="#ffc861" edge="#a9661c">
        <circle cx="50" cy="54" r="10" fill="#a9661c" />
        <g stroke="#a9661c" strokeWidth="5" strokeLinecap="round">
          {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => <path key={a} d="M50 37v-5" transform={`rotate(${a} 50 54)`} />)}
        </g>
      </Amulet>
      <Amulet id="leaf" fill="#54b86a" edge="#1f6539">
        <path d="M32 72c-2-24 12-38 36-38 0 24-12 38-36 38z" fill="#d6f5c9" />
        <path d="M33 71l24-25" stroke="#1f6539" strokeWidth="4" strokeLinecap="round" />
      </Amulet>
      <Amulet id="drop" fill="#4aa3e8" edge="#1d4f92">
        <path d="M50 32c12 15 17 22 17 29a17 17 0 0 1-34 0c0-7 5-14 17-29z" fill="#d8f0ff" />
        <path d="M42 62c0 5 3 8 7 9" fill="none" stroke="#4aa3e8" strokeWidth="4" strokeLinecap="round" />
      </Amulet>
    </svg>
  );
}

export function Sym({ id, className = '', label = false }) {
  return (
    <svg viewBox="0 0 100 100" className={className} role={label ? 'img' : undefined} aria-label={label ? NAMES[id] : undefined} aria-hidden={label ? undefined : true}>
      <use href={`#s-${id}`} />
    </svg>
  );
}

// הירח המתמלא: 1 = סהר דק, 5 = ירח מלא
export function MoonPhase({ phase, className = '' }) {
  const bulge = 38 - (phase - 1) * 19; // רוחב הצל: 38 (סהר) עד 38- (מלא)
  const sweep = bulge > 0 ? 0 : 1;
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
      <circle cx="50" cy="50" r="38" fill="#3a2a70" />
      {phase >= 5
        ? <circle cx="50" cy="50" r="38" fill="#f4ecd0" />
        : <path d={`M50 12a38 38 0 0 1 0 76 ${Math.max(1, Math.abs(phase === 1 ? 26 : bulge))} 38 0 0 ${sweep} 0-76z`} fill="#f4ecd0" />}
    </svg>
  );
}
