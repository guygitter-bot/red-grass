import { LINES, MAX_MULT, PAYS, ROWS, SCATTER, SCATTER_PAYS, SCATTER_SPINS, WILD } from '../lib/slot';
import { money } from '../lib/store';
import { NAMES, art } from '../lib/art';
import Sheet from './Sheet';

// הסכומים מוצגים לפי ההימור הנוכחי
export default function Paytable({ lineBet, onClose }) {
  const rows = [...Object.entries(PAYS), [SCATTER, [3, 4, 5].map((n) => SCATTER_PAYS[n] * LINES.length)]];
  return (
    <Sheet title="Paytable" onClose={onClose}>
      <p>Match 3 or more on one of the 20 lines, starting from the left reel. Prizes are shown for your current bet.</p>
      <div className="pays">
        {rows.map(([id, pays]) => (
          <div key={id} className={id === WILD || id === SCATTER ? 'special' : ''}>
            <img src={art(id)} alt="" />
            <div>
              <h3>{NAMES[id]}</h3>
              <dl>{pays.map((p, i) => <div key={i}><dt>{i + 3}</dt><dd>{money(p * lineBet)}</dd></div>).reverse()}</dl>
            </div>
          </div>
        ))}
      </div>
      <h3>Wild</h3>
      <p>The golden mask stands in for every symbol except the scarab.</p>
      <h3>Free spins</h3>
      <p>
        3, 4 or 5 scarabs anywhere award {SCATTER_SPINS[3]}, {SCATTER_SPINS[4]} or {SCATTER_SPINS[5]} free spins.
        Each winning free spin raises the multiplier by one, up to ×{MAX_MULT}. Scarabs can add more spins during the bonus.
      </p>
      <h3>The 20 lines</h3>
      <div className="lines">
        {LINES.map((line, i) => (
          <svg key={i} viewBox="0 0 50 30" aria-label={`Line ${i + 1}`} role="img">
            {line.flatMap((row, r) => Array.from({ length: ROWS }, (_, k) => (
              <rect key={`${r}-${k}`} x={r * 10 + 1} y={k * 10 + 1} width="8" height="8" rx="1.5" className={k === row ? 'on' : 'off'} />
            )))}
          </svg>
        ))}
      </div>
      <h3>The odds</h3>
      <p>On average the game pays back about 94 of every 100 coins bet. Over time the house always wins, just like a real casino.</p>
      <h3>Credits</h3>
      <p>Photographs of real objects: The Metropolitan Museum of Art, Open Access (CC0). Sounds: Freesound recordings from the FSD50K collection (CC0).</p>
    </Sheet>
  );
}
