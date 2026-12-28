import { GAMES } from '../games';
import { START_MONEY, isBroke, money } from '../lib/store';
import { Sym } from '../components/Symbols';

export default function Lobby({ wallet, refill }) {
  return (
    <main className="mx-auto w-full max-w-5xl px-4 pb-12 pt-6 lg:pt-12">
      <h1 className="font-display text-4xl leading-tight lg:text-6xl">מהמרים בכאילו</h1>
      <p className="mt-2 max-w-prose text-lg text-muted">
        כל המטבעות כאן וירטואליים. אי אפשר לקנות אותם ואי אפשר להמיר אותם לכסף.
      </p>
      {isBroke(wallet.balance) && (
        <button type="button" className="btn-main mt-5" onClick={refill}>לקבל {money(START_MONEY)} מטבעות חדשים</button>
      )}
      {GAMES.map((g) => (
        <a key={g.id} href={`#/${g.id}`} className="game">
          <div className="game-art" aria-hidden="true">{g.art.map((s) => <Sym key={s} id={s} />)}</div>
          <div className="game-text">
            <h2 className="font-display text-3xl lg:text-4xl">{g.name}</h2>
            <p>{g.kind}. {g.text}</p>
            {wallet[g.id].free && <p><b>סיבובי חינם שמחכים לך: {wallet[g.id].free.left}</b></p>}
            {wallet[g.id].best > 0 && <p>הזכייה הגדולה שלך: <b>{money(wallet[g.id].best)}</b></p>}
            <span className="btn-main mt-4 inline-block">לשחק</span>
          </div>
        </a>
      ))}
    </main>
  );
}
