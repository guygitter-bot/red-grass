import { LINES, MAX_MULT, MOON_PAYS, MOON_SPINS, PAYS, ROWS } from '../lib/slot';
import { money } from '../lib/store';
import { NAMES, Sym } from './Symbols';
import Sheet from './Sheet';

// הסכומים מוצגים לפי ההימור הנוכחי
export default function Paytable({ lineBet, onClose }) {
  return (
    <Sheet title="מה שווה כל סמל" onClose={onClose}>
      <p>זוכים כשאותו סמל מופיע ברצף על אחד מ־20 הקווים, מהגלגל השמאלי ימינה. הסכומים כאן לפי ההימור שבחרת עכשיו.</p>
      <table className="pays">
        <thead><tr><th>סמל</th><th>3</th><th>4</th><th>5</th></tr></thead>
        <tbody>
          {Object.entries(PAYS).map(([id, pays]) => (
            <tr key={id}>
              <th scope="row"><div><Sym id={id} />{NAMES[id]}</div></th>
              {pays.map((p, i) => <td key={i}>{money(p * lineBet)}</td>)}
            </tr>
          ))}
          <tr>
            <th scope="row"><div><Sym id="moon" />{NAMES.moon}</div></th>
            {[3, 4, 5].map((n) => <td key={n}>{money(MOON_PAYS[n] * lineBet * LINES.length)}</td>)}
          </tr>
        </tbody>
      </table>
      <h3>נפר המלכה</h3>
      <p>ג׳וקר: מחליפה כל סמל חוץ מהירח.</p>
      <h3>הירח המתמלא</h3>
      <p>
        3 ירחים בכל מקום על הלוח פותחים {MOON_SPINS[3]} סיבובי חינם, 4 פותחים {MOON_SPINS[4]} ו־5 פותחים {MOON_SPINS[5]}.
        אחרי כל סיבוב חינם שזוכה, הירח מתמלא עוד קצת והזכיות הבאות גדלות, עד פי {MAX_MULT}.
      </p>
      <h3>20 הקווים</h3>
      <div className="lines" dir="ltr">
        {LINES.map((rows, i) => (
          <svg key={i} viewBox="0 0 50 30" aria-label={`קו ${i + 1}`} role="img">
            {rows.flatMap((row, r) => Array.from({ length: ROWS }, (_, k) => (
              <rect key={`${r}-${k}`} x={r * 10 + 1} y={k * 10 + 1} width="8" height="8" rx="2" className={k === row ? 'on' : 'off'} />
            )))}
          </svg>
        ))}
      </div>
      <h3>הסיכויים</h3>
      <p>בממוצע חוזרים בערך 94 מכל 100 מטבעות שמהמרים. לאורך זמן המכונה תמיד מרוויחה, בדיוק כמו בקזינו אמיתי.</p>
    </Sheet>
  );
}
