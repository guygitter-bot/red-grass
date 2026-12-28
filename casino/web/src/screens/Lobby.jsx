import { GAMES } from '../games';
import { START_MONEY, isBroke, money } from '../lib/store';
import { art } from '../lib/art';

export default function Lobby({ wallet, refill }) {
  return (
    <main className="lobby">
      <div className="wall" aria-hidden="true" />
      <h1><img src={art('casino')} alt="Play Money Palace" /></h1>
      <p>Every coin here is virtual. You can't buy them or cash them out.</p>
      {isBroke(wallet.balance) && <button type="button" className="btn-gold" onClick={refill}>Take {money(START_MONEY)} new coins</button>}
      {GAMES.map((g) => (
        <a key={g.id} href={`#/${g.id}`} className="game">
          <div className="game-art" aria-hidden="true">
            <div className="burst" />
            {g.symbols.map((s) => <img key={s} className="sym" src={art(s)} alt="" />)}
            <img className="hero" src={art(g.hero)} alt="" />
          </div>
          <div className="game-text">
            <h2><img src={art(g.logo)} alt={g.name} /></h2>
            <p>{g.kind}. {g.text}</p>
            {wallet[g.id].free && <p><b>Free spins waiting: {wallet[g.id].free.left}</b></p>}
            {wallet[g.id].best > 0 && <p>Your biggest win: <b>{money(wallet[g.id].best)}</b></p>}
            <span className="btn-gold">Play</span>
          </div>
        </a>
      ))}
    </main>
  );
}
