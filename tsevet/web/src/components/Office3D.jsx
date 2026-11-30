// המשרד התלת־ממדי (three/office3d.js נטען בנפרד – three.js כבד). מעל כל דמות כרטיס HTML עם התמונה, השם והמצב,
// שהוא גם כפתור שפותח שיחה. קווים מקווקווים: מי שהעביר עבודה → מי שעובד עליה, וכל בוט שעובד → המנהל במרכז.
// הסצנה נבנית פעם אחת; הסטטוס מהשרת (team.agents) נדחף אליה בכל רענון.
import { useEffect, useRef, useState } from 'react';
import { Home, Minus, Plus } from 'lucide-react';
import { hueOf, photoOf } from '../lib/agents';
import { newConversation } from '../lib/convs';

export default function Office3D({ agents, onFail }) {
  const canvasRef = useRef(null);
  const labelsRef = useRef({});
  const linesRef = useRef({});
  const agentsRef = useRef(agents);
  agentsRef.current = agents;
  const engine = useRef(null);
  const [ready, setReady] = useState(false);
  const keys = agents.map((a) => a.key).join(',');

  // בונים את הסצנה פעם אחת (או כשרשימת הבוטים משתנה)
  useEffect(() => {
    let dead = false;
    let eng = null;
    import('../three/office3d.js')
      .then(({ createOffice }) => {
        if (dead || !canvasRef.current) return;
        const list = keys.split(',');
        const hues = Object.fromEntries(list.map((k) => [k, hueOf(k, list.map((key) => ({ key })))]));
        eng = createOffice(canvasRef.current, {
          keys: list,
          hues,
          onPick: (key) => newConversation(key),
          onFrame: () => {
            const now = agentsRef.current;
            for (const k of list) {
              const el = labelsRef.current[k];
              const pt = eng?.project(k);
              if (el && pt) el.style.transform = `translate(${pt.x}px, ${pt.y}px) translate(-50%, -100%)`;
              // קווים: מהבוט שהעביר עבודה אל מי שעובד, ומכל מי שעובד אל המנהל
              const me = now.find((a) => a.key === k);
              const hand = linesRef.current[`h-${k}`];
              const toHub = linesRef.current[`m-${k}`];
              const p = eng?.podPoint(k, 0.05);
              const from = me?.busy && me.from ? eng?.podPoint(me.from, 0.05) : null;
              if (hand) {
                hand.style.display = from && p ? '' : 'none';
                if (from && p) setLine(hand, from, p);
              }
              const hub = list.includes('manager') && k !== 'manager' ? eng?.podPoint('manager', 0.05) : null;
              if (toHub) {
                toHub.style.display = me?.busy && hub && p ? '' : 'none';
                if (me?.busy && hub && p) setLine(toHub, p, hub);
              }
            }
          },
        });
        engine.current = eng;
        // לבדיקות: ?debug חושף את המנוע
        if (window.location.search.includes('debug')) window.__office = eng;
        setReady(true);
      })
      .catch(() => onFail?.());
    return () => {
      dead = true;
      eng?.dispose();
      engine.current = null;
    };
  }, [keys, onFail]);

  // סטטוס חדש מהשרת
  useEffect(() => {
    engine.current?.setAgents(agents);
  }, [agents, ready]);

  const btn = 'flex h-9 w-9 items-center justify-center rounded-full border border-line bg-card text-ink shadow-md hover:bg-soft';
  return (
    <div className="relative h-[72dvh] min-h-[420px] w-full overflow-hidden bg-page lg:h-[calc(100dvh-3rem)]">
      <canvas ref={canvasRef} className="block h-full w-full" aria-label="המשרד של הצוות" />
      {!ready && <div className="absolute inset-0 flex items-center justify-center text-sm text-muted">בונה את המשרד…</div>}
      {/* קווים מקווקווים בין בוטים שעובדים יחד */}
      <svg className="pointer-events-none absolute inset-0 h-full w-full" style={{ visibility: ready ? 'visible' : 'hidden' }} aria-hidden="true">
        {agents.map((a) => {
          const hue = hueOf(a.key, agents);
          return (
            <g key={a.key}>
              <line ref={(el) => { linesRef.current[`m-${a.key}`] = el; }} className="office-dash" stroke={`hsl(${hue} 70% 55%)`} strokeWidth="1.5" strokeDasharray="3 5" opacity="0.55" style={{ display: 'none' }} />
              <line ref={(el) => { linesRef.current[`h-${a.key}`] = el; }} className="office-dash" stroke={`hsl(${hue} 85% 55%)`} strokeWidth="2.5" strokeDasharray="6 6" style={{ display: 'none' }} />
            </g>
          );
        })}
      </svg>
      {/* כרטיסים מעל הדמויות – גם כפתורים לשיחה */}
      <div className="pointer-events-none absolute inset-0" style={{ visibility: ready ? 'visible' : 'hidden' }}>
        {agents.map((a, i) => {
          const hue = hueOf(a.key, agents);
          return (
            <button
              key={a.key}
              ref={(el) => {
                labelsRef.current[a.key] = el;
              }}
              onClick={() => newConversation(a.key)}
              aria-label={`שיחה עם ${a.name}`}
              className="pointer-events-auto absolute left-0 top-0 flex max-w-[11rem] flex-col items-center gap-0.5 text-ink will-change-transform lg:flex-row lg:gap-1.5 lg:rounded-xl lg:border lg:border-line lg:bg-card/95 lg:py-1 lg:pe-2 lg:ps-1 lg:text-start lg:shadow-lg"
              style={{ zIndex: 10 + i }}
            >
              <span className="relative block h-7 w-7 shrink-0 overflow-hidden rounded-full shadow-md lg:h-8 lg:w-8" style={{ boxShadow: `0 0 0 2px hsl(${hue} 70% 58%)` }}>
                {photoOf(a.key) ? <img src={photoOf(a.key)} alt="" className="h-full w-full object-cover" /> : <span className="text-xs">{a.emoji}</span>}
              </span>
              <span className="min-w-0">
                <span className="flex items-center gap-1 whitespace-nowrap rounded-full bg-card/90 px-1.5 text-[10px] font-bold leading-tight shadow-sm lg:bg-transparent lg:px-0 lg:text-xs lg:shadow-none">
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: a.busy ? `hsl(${hue} 85% 52%)` : 'var(--color-muted)' }} />
                  {a.name}
                </span>
                <span className="hidden truncate text-[10px] leading-tight text-muted lg:block">{a.busy ? 'עובד עכשיו…' : a.short}</span>
              </span>
            </button>
          );
        })}
      </div>
      {/* זום ובית */}
      <div className="absolute bottom-3 left-3 flex flex-col gap-2" style={{ visibility: ready ? 'visible' : 'hidden' }}>
        <button className={btn} onClick={() => engine.current?.zoomBy(1.25)} aria-label="להתקרב">
          <Plus size={16} />
        </button>
        <button className={btn} onClick={() => engine.current?.zoomBy(0.8)} aria-label="להתרחק">
          <Minus size={16} />
        </button>
        <button className={btn} onClick={() => engine.current?.home()} aria-label="כל המשרד">
          <Home size={16} />
        </button>
      </div>
    </div>
  );
}

function setLine(el, a, b) {
  el.setAttribute('x1', a.x);
  el.setAttribute('y1', a.y);
  el.setAttribute('x2', b.x);
  el.setAttribute('y2', b.y);
}
