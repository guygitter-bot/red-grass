// לוח המשימה בזמן טיסה: מה עושים עכשיו, הודעות בקשר, מצב המטוס, וכפתורי הנשק
export function MissionHud({ game, say, touch, heli, onSkip }) {
  return (
    <>
      <div className="flex max-w-full items-center gap-2">
        <span className="rounded-lg bg-glass px-3.5 py-1.5 text-center text-[16px] font-semibold leading-snug">{game.text}</span>
        {game.skip && <button type="button" className="key pointer-events-auto min-h-11 shrink-0 px-3 text-[15px]" onPointerDown={(e) => e.stopPropagation()} onClick={onSkip}>לדלג</button>}
      </div>
      {game.hp !== null && (
        <div className="flex items-center gap-2 text-[13px] font-semibold">
          <span>{heli ? 'מצב המסוק' : 'מצב המטוס'}</span>
          <span className="h-2 w-28 overflow-hidden rounded bg-white/25"><span className={`block h-full ${game.hp > 50 ? 'bg-lime' : game.hp > 25 ? 'bg-[#ffd24a]' : 'bg-[#ff5a4d]'}`} style={{ width: `${game.hp}%` }} /></span>
        </div>
      )}
      {game.warn && <span className="rounded-lg bg-[#c4161c] px-4 py-1.5 text-lg font-bold">טיל מתקרב! נורים ופנייה חדה{touch ? '' : ' (N)'}</span>}
      {say && <span className="max-w-md rounded-lg border-s-4 border-lime bg-glass px-3 py-1.5 text-[15px] leading-snug"><b>{say.who}:</b> {say.text}</span>}
    </>
  );
}

export function WeaponKeys({ kind, game, act, onGun }) {
  const stop = (e) => e.stopPropagation();
  const one = (a, name, n, off) => (
    <button type="button" disabled={!n} aria-label={`${name}, נשארו ${n}`} className={`key min-h-[60px] text-[15px] disabled:opacity-40 ${off ? 'opacity-60' : ''}`} onPointerDown={(e) => { stop(e); act(a); }} onClick={(e) => { if (e.detail === 0) act(a); }}>
      <span>{name}<br /><b className="text-lime">{n}</b></span>
    </button>
  );
  if (kind === 'fire') return <div dir="rtl" className="grid w-[104px] shrink-0">{one('bomb', 'להטיל מים', game.left > 25 ? `${game.left}%` : 0)}</div>;
  if (kind === 'drop') return <div dir="rtl" className="grid w-[104px] shrink-0">{one('bomb', 'להטיל', game.left)}</div>;
  const hold = (v) => (e) => {
    stop(e);
    if (v) e.currentTarget.setPointerCapture(e.pointerId);
    onGun(v);
  };
  if (kind === 'spray') return (
    <div dir="rtl" className="grid w-[104px] shrink-0" style={{ touchAction: 'none' }}>
      <button type="button" aria-label={`לרסס, נשאר ${game.left}%`} className="key min-h-[76px] text-[16px]" onPointerDown={hold(true)} onPointerUp={hold(false)} onPointerCancel={hold(false)}><span>לרסס<br /><b className="text-lime">{game.left}%</b></span></button>
    </div>
  );
  return (
    <div dir="rtl" className="grid w-[132px] shrink-0 grid-cols-2 gap-1.5" style={{ touchAction: 'none' }}>
      <button type="button" disabled={!game.shells} aria-label="תותח" className="key min-h-[60px] text-[15px] disabled:opacity-40" onPointerDown={hold(true)} onPointerUp={hold(false)} onPointerCancel={hold(false)}><span>תותח<br /><b className="text-lime">{game.shells}</b></span></button>
      {one('missile', 'טיל', game.missiles, !game.lock)}
      {kind === 'air' ? <span /> : one('bomb', kind === 'strike' ? 'פצצה' : 'רקטות', game.bombs)}
      {one('flare', 'נורים', game.flares)}
    </div>
  );
}
