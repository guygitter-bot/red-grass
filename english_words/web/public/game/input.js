// שליטה: מקלדת ועכבר במחשב, מגע בטלפון
const KEYS = {
  KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  Space: 'hand', ShiftLeft: 'run', ShiftRight: 'run',
};
const TAPS = { KeyE: 'enter', KeyF: 'enter', KeyH: 'horn', KeyR: 'reset', KeyQ: 'hear', KeyC: 'camera', Escape: 'pause', KeyP: 'pause' };

export function createInput(canvas, ui, onTap) {
  const down = new Set();
  const touch = { x: 0, y: 0, gas: 0, brake: 0 };
  const look = { yaw: 0, pitch: 0, idle: 9 };
  const typing = (e) => /INPUT|TEXTAREA|SELECT/.test(e.target?.tagName || '');
  addEventListener('keydown', (e) => {
    if (typing(e)) return;
    if (KEYS[e.code]) { down.add(KEYS[e.code]); if (document.body.dataset.state === 'play') e.preventDefault(); }
    if (TAPS[e.code] && !e.repeat) onTap(TAPS[e.code]);
  });
  addEventListener('keyup', (e) => { if (KEYS[e.code]) down.delete(KEYS[e.code]); });
  const clear = () => { down.clear(); touch.x = touch.y = touch.gas = touch.brake = 0; knob(0, 0); };
  addEventListener('blur', clear);

  // גרירה על המסך = סיבוב המצלמה
  let drag = null;
  canvas.addEventListener('pointerdown', (e) => { if (drag) return; drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; try { canvas.setPointerCapture(e.pointerId); } catch { /* */ } });
  canvas.addEventListener('pointermove', (e) => {
    if (drag?.id !== e.pointerId) return;
    const k = e.pointerType === 'touch' ? 0.0075 : 0.0045;
    look.yaw -= (e.clientX - drag.x) * k;
    look.pitch = Math.max(-0.35, Math.min(0.75, look.pitch + (e.clientY - drag.y) * k * 0.7));
    look.idle = 0; drag.x = e.clientX; drag.y = e.clientY;
  });
  const end = (e) => { if (drag?.id === e.pointerId) drag = null; };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);

  // ג'ויסטיק
  function knob(x, y) { ui.knob.style.transform = `translate(${x * 42}px, ${y * 42}px)`; }
  let stick = null;
  const move = (e) => {
    const r = ui.stick.getBoundingClientRect(), R = r.width / 2;
    let x = (e.clientX - r.left - R) / (R * 0.75), y = (e.clientY - r.top - R) / (R * 0.75);
    const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    touch.x = x; touch.y = y; knob(x, y);
  };
  ui.stick.addEventListener('pointerdown', (e) => { stick = e.pointerId; try { ui.stick.setPointerCapture(e.pointerId); } catch { /* */ } move(e); e.preventDefault(); });
  ui.stick.addEventListener('pointermove', (e) => { if (stick === e.pointerId) move(e); });
  for (const n of ['pointerup', 'pointercancel']) ui.stick.addEventListener(n, (e) => { if (stick === e.pointerId) { stick = null; touch.x = touch.y = 0; knob(0, 0); } });
  for (const [el, k] of [[ui.gas, 'gas'], [ui.brake, 'brake']]) {
    el.addEventListener('pointerdown', (e) => { touch[k] = 1; el.classList.add('on'); try { el.setPointerCapture(e.pointerId); } catch { /* */ } e.preventDefault(); });
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(n, () => { touch[k] = 0; el.classList.remove('on'); });
  }
  for (const el of [ui.stick, ui.gas, ui.brake, canvas]) el.addEventListener('contextmenu', (e) => e.preventDefault());

  const has = (k) => (down.has(k) ? 1 : 0);
  return {
    look, clear, get dragging() { return Boolean(drag); },
    drive() {
      const s = has('right') - has('left') + Math.sign(touch.x) * Math.abs(touch.x) ** 1.4;
      return { gas: Math.max(has('up'), touch.gas), brake: Math.max(has('down'), touch.brake), steer: Math.max(-1, Math.min(1, s)), hand: Boolean(has('hand')) };
    },
    walk() {
      const x = has('right') - has('left') + touch.x, y = has('up') - has('down') - touch.y, l = Math.hypot(x, y);
      return { x: l > 1 ? x / l : x, y: l > 1 ? y / l : y, run: Boolean(has('run')) || Math.hypot(touch.x, touch.y) > 0.92 };
    },
  };
}
