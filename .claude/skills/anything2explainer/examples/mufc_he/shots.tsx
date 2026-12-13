import React from 'react';
import {useCurrentFrame} from 'remotion';
import {SENTENCES, TOTAL_FRAMES, GlitchIn, clamp01, kf, easeInOutPow, easeOutCubic, FONT_HEAVY, FONT_ORB} from '../../common';
import type {ShotDef} from '../../common';
import {SUBS} from '../../common/subs';
import {SoftIn, CText, softOp, exitOp, PURPLE, PURPLE_LIGHT, WHITE, GREY, GREY_LINE, GREEN, CORAL, abs, mix} from '../../ui';
import {BigNumber, HeroGlow, CameraRig, HaloRing} from '../../fx';

// מנצ'סטר יונייטד 1992–2026: 9 שוטים, שוט לכל פסקה. הפריימים נגזרים מ-timeline.ts / subs.ts (לא קשיחים).
const sent = (id: string) => SENTENCES.find((s) => s.id === id)!;
const blk = (id: string, k: number) => {
  const s = sent(id);
  return SUBS.filter((x) => x.from >= s.from && x.from <= s.to)[k].from;
};
const nextFrom = (id: string) => {
  const i = SENTENCES.findIndex((s) => s.id === id);
  return i + 1 < SENTENCES.length ? SENTENCES[i + 1].from - 1 : TOTAL_FRAMES - 60;
};
const RED_GLOW = '6px 6px 0 #9E1A10, 0 0 30px rgba(218,41,28,.55)';

// ---- גביע (SVG פשוט, צויר בקוד) ----
const Trophy: React.FC<{cx: number; cy: number; h: number; lit?: number; opacity?: number}> = ({cx, cy, h, lit = 1, opacity = 1}) => {
  const w = h * 0.8;
  const col = mixHexRed(lit);
  return (
    <svg style={{...abs(cx - w / 2, cy - h / 2, w, h), overflow: 'visible', opacity, filter: lit > 0.5 ? `drop-shadow(0 0 ${10 * lit}px rgba(218,41,28,.8))` : undefined}} viewBox="0 0 80 100">
      <path d="M18 8 H62 V30 C62 48 52 58 40 60 C28 58 18 48 18 30 Z" fill="#000" stroke={col} strokeWidth={3.5} strokeLinejoin="round" />
      <path d="M18 14 C6 14 4 34 20 40 M62 14 C74 14 76 34 60 40" fill="none" stroke={col} strokeWidth={3.5} strokeLinecap="round" />
      <path d="M40 60 V76 M28 92 H52 L48 76 H32 Z" fill="#000" stroke={col} strokeWidth={3.5} strokeLinejoin="round" />
      <path d="M30 20 V30 C30 38 34 44 40 46" fill="none" stroke={col} strokeWidth={2} opacity={0.6} />
    </svg>
  );
};
const mixHexRed = (k: number) => (k >= 0.5 ? WHITE : '#5a5a5a');

// מסגרת שוט: יציאה מסודרת (8 פריימים לאפס) + מצלמה
const Frame: React.FC<{N: number; to: number; children: React.ReactNode}> = ({N, to, children}) => (
  <div style={{position: 'absolute', inset: 0, opacity: exitOp(N, to)}}>{children}</div>
);

// ===== S01 – הבצורת נגמרת =====
const S01: React.FC = () => {
  const F0 = sent('S01').from, to = nextFrom('S01');
  const N = useCurrentFrame() + F0;
  const b1 = blk('S01', 1), b2 = blk('S01', 2), b3 = blk('S01', 3);
  // מונה שנים 1967 → 1993 בזמן הכתובית השנייה
  const year = Math.round(kf(N, [[b1 + 20, 1967], [b2 - 6, 1993]], easeInOutPow(2)));
  const heroOut = 1 - clamp01((N - (b3 - 8)) / 8);
  return (
    <Frame N={N} to={to}>
      <CameraRig N={N} keys={[{f: F0, x: 640, y: 360, s: 1}, {f: b3, x: 640, y: 360, s: 1}, {f: b3 + 40, x: 640, y: 350, s: 1.05}]}>
        <SoftIn N={N} f0={F0 + 2}><CText cx={640} cy={175} size={40} weight={800} color={GREY}>תחילת שנות ה-90</CText></SoftIn>
        {N < b3 ? (
          <div style={{position: 'absolute', inset: 0, opacity: heroOut}}>
            <SoftIn N={N} f0={b1 - 4}>
              <BigNumber cx={640} cy={330} size={150} value={N < b1 + 20 ? '1967' : String(year)} shadow={RED_GLOW} />
              <CText cx={640} cy={445} size={34} weight={700} color={GREY}>{N < b1 + 20 ? 'האליפות האחרונה' : `${year - 1967} שנים בלי אליפות`}</CText>
            </SoftIn>
            <SoftIn N={N} f0={b2 - 2}>
              <div style={{...abs(440, 500, 400, 64), borderRadius: 32, border: `2px solid ${WHITE}`, background: '#000'}} />
              <CText cx={640} cy={532} size={32} weight={800}>אלכס פרגוסון · 1992–93</CText>
            </SoftIn>
          </div>
        ) : null}
        {N >= b3 - 2 ? (
          <>
            <HaloRing cx={640} cy={470} rxo={260} ryo={56} rxi={190} ryi={34} p={clamp01((N - b3) / 24)} opacity={0.9} />
            <GlitchIn N={N} f0={b3}>
              <Trophy cx={640} cy={350} h={230} />
            </GlitchIn>
            <SoftIn N={N} f0={b3 + 14}><CText cx={640} cy={560} size={42} weight={900} shadow={RED_GLOW}>אליפות ראשונה בפרמייר ליג</CText></SoftIn>
          </>
        ) : null}
      </CameraRig>
    </Frame>
  );
};

// ===== S02 – 13 אליפויות =====
const S02: React.FC = () => {
  const F0 = sent('S02').from, to = nextFrom('S02');
  const N = useCurrentFrame() + F0;
  const b1 = blk('S02', 1), b2 = blk('S02', 2);
  // 13 גביעים נדלקים אחד-אחד לאורך הכתובית השלישית
  const litCount = Math.floor(kf(N, [[b2, 0], [b2 + 90, 13]]));
  return (
    <Frame N={N} to={to}>
      <CameraRig N={N} keys={[{f: F0, x: 640, y: 360, s: 1.05}, {f: F0 + 36, x: 640, y: 360, s: 1}]}>
        <SoftIn N={N} f0={F0}><CText cx={640} cy={170} size={40} weight={800} color={GREY}>1993 → 2013</CText></SoftIn>
        {Array.from({length: 13}, (_, i) => {
          const row = i < 7 ? 0 : 1, col = row ? i - 7 : i, nInRow = row ? 6 : 7;
          const cx = 640 + (col - (nInRow - 1) / 2) * 120 * (row ? 1 : 1);
          const cy = row ? 440 : 300;
          const on = i < litCount ? 1 : 0;
          return <SoftIn key={i} N={N} f0={b1 + i}><Trophy cx={cx} cy={cy} h={110} lit={on} opacity={on ? 1 : 0.55} /></SoftIn>;
        })}
        <SoftIn N={N} f0={b2 + 92}>
          <BigNumber cx={640} cy={565} size={84} value="13" shadow={RED_GLOW} />
        </SoftIn>
      </CameraRig>
    </Frame>
  );
};

// ===== S03 – 1999, הטרבל =====
const S03: React.FC = () => {
  const F0 = sent('S03').from, to = nextFrom('S03');
  const N = useCurrentFrame() + F0;
  const b1 = blk('S03', 1), b3 = blk('S03', 3), b4 = blk('S03', 4), b5 = blk('S03', 5), b6 = blk('S03', 6);
  const g1 = b3 + 20, g2 = b4 + 4; // השער של שרינגהאם (90+1) והשער של סולשר (90+3)
  const us = N >= g2 ? 2 : N >= g1 ? 1 : 0;
  const clock = N < b3 ? '90:00' : N < g2 ? '90+1' : '90+3';
  const flash = (f: number) => Math.max(0, 1 - Math.abs(N - f - 4) / 8);
  const boardOut = 1 - clamp01((N - (b6 - 8)) / 8);
  return (
    <Frame N={N} to={to}>
      <SoftIn N={N} f0={F0}>
        <BigNumber cx={640} cy={190} size={72} value="1999" shadow={RED_GLOW} />
        <CText cx={640} cy={250} size={26} weight={600} color={GREY}>גמר ליגת האלופות · קאמפ נואו, ברצלונה</CText>
      </SoftIn>
      {N < b6 ? (
        <div style={{position: 'absolute', inset: 0, opacity: boardOut}}>
          <SoftIn N={N} f0={b1 - 2}>
            <HeroGlow x={290} y={310} w={700} h={170} r={20} color="#DA291C" k={0.4 + flash(g1) + flash(g2)} />
            <div style={{...abs(290, 310, 700, 170), borderRadius: 20, border: `3px solid ${WHITE}`, background: '#000'}} />
            <CText cx={845} cy={360} size={36} weight={900}>מנצ'סטר יונייטד</CText>
            <CText cx={435} cy={360} size={36} weight={900}>באיירן מינכן</CText>
            <CText cx={845} cy={430} size={72} weight={700} family={FONT_ORB} color={us ? '#FF7A6B' : WHITE} shadow={us ? RED_GLOW : undefined}>{us}</CText>
            <CText cx={640} cy={430} size={56} weight={700} family={FONT_ORB}>–</CText>
            <CText cx={435} cy={430} size={72} weight={700} family={FONT_ORB}>1</CText>
            <div style={{...abs(560, 500, 160, 56), borderRadius: 28, background: N >= b3 ? PURPLE : '#222', border: `2px solid ${WHITE}`}} />
            <CText cx={640} cy={528} size={32} weight={700} family={FONT_ORB}>{clock}</CText>
          </SoftIn>
        </div>
      ) : (
        <>
          <GlitchIn N={N} f0={b6}><CText cx={640} cy={330} size={110} weight={900} shadow={RED_GLOW}>טרבל</CText></GlitchIn>
          {['אליפות', 'גביע אנגלי', 'ליגת האלופות'].map((t, i) => (
            <SoftIn key={t} N={N} f0={b6 + 12 + i * 14}>
              <Trophy cx={1000 - i * 360 + 0} cy={480} h={90} />
              <CText cx={1000 - i * 360} cy={560} size={30} weight={800}>{t}</CText>
            </SoftIn>
          ))}
        </>
      )}
    </Frame>
  );
};

// ===== S04 – מוסקבה 2008 =====
const S04: React.FC = () => {
  const F0 = sent('S04').from, to = nextFrom('S04');
  const N = useCurrentFrame() + F0;
  const b2 = blk('S04', 2);
  // דו-קרב: יונייטד 6, צ'לסי 5 (14 בעיטות), נחשף בעיטה-בעיטה
  const UTD = [1, 1, 0, 1, 1, 1, 1], CHE = [1, 1, 1, 1, 0, 1, 0];
  const shown = Math.floor(kf(N, [[b2, 0], [b2 + 56, 7]]));
  const Row: React.FC<{y: number; label: string; seq: number[]}> = ({y, label, seq}) => (
    <>
      <CText cx={970} cy={y} size={34} weight={800}>{label}</CText>
      {seq.map((v, i) => {
        const vis = i < shown;
        const cx = 820 - i * 82;
        return (
          <div key={i} style={{...abs(cx - 26, y - 26, 52, 52), borderRadius: 26, border: `3px solid ${vis ? (v ? GREEN : CORAL) : GREY_LINE}`, background: vis && v ? 'rgba(143,247,64,.18)' : '#000'}}>
            {vis && !v ? <CText cx={26} cy={26} size={30} weight={900} color={CORAL}>✕</CText> : null}
          </div>
        );
      })}
    </>
  );
  return (
    <Frame N={N} to={to}>
      <CameraRig N={N} keys={[{f: F0, x: 640, y: 360, s: 1}, {f: b2 + 60, x: 640, y: 360, s: 1}, {f: b2 + 90, x: 640, y: 365, s: 1.05}]}>
        <SoftIn N={N} f0={F0}><BigNumber cx={640} cy={180} size={72} value="2008" shadow={RED_GLOW} /></SoftIn>
        <SoftIn N={N} f0={F0 + 6}><CText cx={640} cy={245} size={30} weight={700} color={GREY}>מוסקבה · גמר ליגת האלופות</CText></SoftIn>
        <SoftIn N={N} f0={b2 - 4}>
          <Row y={350} label="יונייטד" seq={UTD} />
          <Row y={440} label="צ'לסי" seq={CHE} />
        </SoftIn>
        <SoftIn N={N} f0={b2 + 60}><CText cx={640} cy={545} size={46} weight={900} shadow={RED_GLOW}>6–5 בפנדלים</CText></SoftIn>
      </CameraRig>
    </Frame>
  );
};

// ===== S05 – פרגוסון פורש, אליפות 20 =====
const S05: React.FC = () => {
  const F0 = sent('S05').from, to = nextFrom('S05');
  const N = useCurrentFrame() + F0;
  const b1 = blk('S05', 1), b2 = blk('S05', 2);
  const p = clamp01((N - F0) / 40);
  const count = Math.round(kf(N, [[b1, 1], [b1 + 50, 20]], easeOutCubic));
  return (
    <Frame N={N} to={to}>
      {/* קו הזמן של פרגוסון 1986–2013 */}
      <SoftIn N={N} f0={F0}>
        <div style={{...abs(240, 200, 800 * p, 4), background: WHITE}} />
        <CText cx={1040} cy={170} size={30} weight={700} family={FONT_ORB} color={GREY}>1986</CText>
        <CText cx={240} cy={170} size={30} weight={700} family={FONT_ORB}>2013</CText>
        <CText cx={640} cy={240} size={30} weight={800}>סר אלכס פרגוסון פורש</CText>
      </SoftIn>
      <SoftIn N={N} f0={b1 - 4}>
        <HaloRing cx={640} cy={470} rxo={240} ryo={50} rxi={170} ryi={30} p={clamp01((N - b1) / 24)} opacity={0.85} />
        <BigNumber cx={640} cy={380} size={170} value={String(count)} shadow={RED_GLOW} />
        <CText cx={640} cy={540} size={34} weight={800} color={GREY}>אליפויות למועדון</CText>
      </SoftIn>
      <SoftIn N={N} f0={b2 + 4}><CText cx={640} cy={595} size={30} weight={700} color="#FF7A6B">ומכאן – עידן אחר</CText></SoftIn>
    </Frame>
  );
};

// ===== S06 – מאמן אחרי מאמן, גביעים אבל לא אליפות =====
const MANAGERS = ['דייוויד מויס', 'לואי ואן חאל', 'ז׳וזה מוריניו', 'אולה גונאר סולשר', 'ראלף ראנגניק', 'אריק טן האג', 'רובן אמורים'];
const CUPS = [['הגביע האנגלי', '2016 · 2024'], ['הליגה האירופית', '2017'], ['גביע הליגה', '2017 · 2023']];
const S06: React.FC = () => {
  const F0 = sent('S06').from, to = nextFrom('S06');
  const N = useCurrentFrame() + F0;
  const b1 = blk('S06', 1), b3 = blk('S06', 3), b4 = blk('S06', 4);
  // שמות המאמנים רצים ברצף (כל 14 פריימים), כל שם מחליף את הקודם
  const mi = Math.min(MANAGERS.length - 1, Math.floor((N - F0) / 16));
  const cupsOut = 1 - clamp01((N - (b3 - 6)) / 6);
  return (
    <Frame N={N} to={to}>
      <SoftIn N={N} f0={F0}>
        <CText cx={640} cy={160} size={28} weight={700} color={GREY}>המאמנים אחרי פרגוסון</CText>
        <CText cx={640} cy={225} size={50} weight={900} shadow={RED_GLOW}>{MANAGERS[mi]}</CText>
      </SoftIn>
      {N < b3 ? (
        <div style={{position: 'absolute', inset: 0, opacity: cupsOut}}>
          {CUPS.map(([t, y], i) => (
            <SoftIn key={t} N={N} f0={b1 + 14 + i * 12}>
              <Trophy cx={1000 - i * 360} cy={380} h={130} />
              <CText cx={1000 - i * 360} cy={490} size={32} weight={800}>{t}</CText>
              <CText cx={1000 - i * 360} cy={535} size={26} weight={700} family={FONT_ORB} color={GREY}>{y}</CText>
            </SoftIn>
          ))}
        </div>
      ) : (
        <>
          <SoftIn N={N} f0={b3}>
            <HeroGlow x={470} y={300} w={340} h={200} r={24} color="#DA291C" k={0.5} />
            <div style={{...abs(470, 300, 340, 200), borderRadius: 24, border: `3px solid ${WHITE}`, background: '#000'}} />
            <Trophy cx={640} cy={400} h={150} lit={0} />
            <CText cx={640} cy={560} size={44} weight={900}>אליפות?</CText>
          </SoftIn>
          <GlitchIn N={N} f0={b4}><CText cx={640} cy={400} size={190} weight={900} color={CORAL} shadow="0 0 30px rgba(241,96,67,.6)">✕</CText></GlitchIn>
        </>
      )}
    </Frame>
  );
};

// ===== סולם מיקומים בטבלה (S07–S08) =====
const Ladder: React.FC<{N: number; pos: number; zone?: number; label: string}> = ({N, pos, zone = 0, label}) => {
  const y0 = 140, step = 23;
  const y = y0 + (pos - 1) * step;
  return (
    <>
      {Array.from({length: 20}, (_, i) => (
        <div key={i} style={{...abs(420, y0 + i * step - 1, 440, 2), background: i >= 17 ? `rgba(218,41,28,${0.35 + 0.5 * zone})` : GREY_LINE}} />
      ))}
      {[1, 5, 10, 15, 20].map((k) => <CText key={k} cx={890} cy={y0 + (k - 1) * step} size={20} weight={700} family={FONT_ORB} color={GREY}>{k}</CText>)}
      <div style={{...abs(400, y0 + 17 * step - 8, 480, 3 * step - 7), background: `rgba(218,41,28,${0.18 * zone})`, borderRadius: 6}} />
      {zone > 0 ? <CText cx={330} cy={y0 + 18 * step} size={24} weight={800} color="#FF7A6B" opacity={zone}>אזור הירידה</CText> : null}
      <HeroGlow x={580} y={y - 22} w={120} h={44} r={22} color="#DA291C" k={1} N={N} />
      <div style={{...abs(580, y - 22, 120, 44), borderRadius: 22, background: PURPLE, border: `2px solid ${WHITE}`}} />
      <CText cx={640} cy={y} size={28} weight={700} family={FONT_ORB}>{String(Math.round(pos))}</CText>
      <CText cx={330} cy={y} size={26} weight={800}>{label}</CText>
    </>
  );
};
const S07: React.FC = () => {
  const F0 = sent('S07').from, to = nextFrom('S07');
  const N = useCurrentFrame() + F0;
  const b1 = blk('S07', 1), b2 = blk('S07', 2), b3 = blk('S07', 3);
  const pos = kf(N, [[F0 + 4, 8], [F0 + 50, 15], [b3 + 4, 15], [b3 + 40, 3]], easeInOutPow(2.5));
  const label = N < b3 + 20 ? '2024–25' : '2025–26';
  return (
    <Frame N={N} to={to}>
      <SoftIn N={N} f0={F0}><Ladder N={N} pos={pos} label={label} /></SoftIn>
      <SoftIn N={N} f0={b1}><CText cx={1080} cy={300} size={30} weight={800} color={GREY}>הגרוע ביותר</CText><CText cx={1080} cy={340} size={30} weight={800} color={GREY}>בפרמייר ליג</CText></SoftIn>
      <SoftIn N={N} f0={b2 + 2}><CText cx={1080} cy={440} size={30} weight={800}>מייקל קאריק</CText></SoftIn>
      <SoftIn N={N} f0={b3 + 40}><CText cx={1080} cy={500} size={36} weight={900} color="#FF7A6B" shadow={RED_GLOW}>מקום 3</CText></SoftIn>
    </Frame>
  );
};
const S08: React.FC = () => {
  const F0 = sent('S08').from, to = nextFrom('S08');
  const N = useCurrentFrame() + F0;
  const b1 = blk('S08', 1), b2 = blk('S08', 2), b3 = blk('S08', 3);
  const pos = kf(N, [[F0 + 4, 3], [b1 + 30, 18]], easeInOutPow(2.5));
  const zone = clamp01((N - b1) / 20);
  const swap = clamp01((N - b3) / 14);
  return (
    <Frame N={N} to={to}>
      <SoftIn N={N} f0={F0}><Ladder N={N} pos={pos} zone={zone} label="2026–27" /></SoftIn>
      <SoftIn N={N} f0={F0 + 4}><CText cx={1080} cy={250} size={28} weight={700} color={GREY}>נובמבר 2026</CText></SoftIn>
      <SoftIn N={N} f0={b2}>
        <CText cx={1080} cy={360} size={34} weight={800} color={GREY} opacity={1 - swap} style={{textDecoration: 'line-through'}}>קאריק</CText>
      </SoftIn>
      {N >= b3 ? (
        <GlitchIn N={N} f0={b3}>
          <CText cx={1080} cy={430} size={26} weight={700} color={GREY}>המאמן החדש</CText>
          <CText cx={1080} cy={475} size={44} weight={900} shadow={RED_GLOW}>פוצ׳טינו</CText>
        </GlitchIn>
      ) : null}
    </Frame>
  );
};

// ===== S09 – 34 שנים, מתי ה-21? =====
const S09: React.FC = () => {
  const F0 = sent('S09').from, to = nextFrom('S09');
  const N = useCurrentFrame() + F0;
  const b1 = blk('S09', 1), b3 = blk('S09', 3);
  // קשת: 1992 (בצורת) ← 1999–2013 (פסגה) ← 2026 (חזרה למטה); נמתחת מימין לשמאל
  const p = clamp01((N - b1) / 70);
  const X = (yr: number) => 1080 - ((yr - 1992) / 34) * 880;
  const Y = (yr: number) => 470 - 230 * Math.sin(Math.PI * clamp01((yr - 1992) / 34)) ** 0.8;
  const yrs = Array.from({length: 35}, (_, i) => 1992 + i).filter((yr) => (yr - 1992) / 34 <= p);
  const d = yrs.map((yr, i) => `${i ? 'L' : 'M'}${X(yr).toFixed(1)},${Y(yr).toFixed(1)}`).join(' ');
  const outArc = 1 - clamp01((N - (b3 - 6)) / 8) * 0.75;
  return (
    <Frame N={N} to={to}>
      <div style={{position: 'absolute', inset: 0, opacity: outArc}}>
        <SoftIn N={N} f0={F0}><BigNumber cx={640} cy={170} size={80} value="34" unit="שנים" shadow={RED_GLOW} /></SoftIn>
        <svg style={{...abs(0, 0, 1280, 720), overflow: 'visible'}}>
          <line x1={X(1992)} y1={490} x2={X(2026)} y2={490} stroke={GREY_LINE} strokeWidth={2} />
          {d ? <path d={d} fill="none" stroke={WHITE} strokeWidth={4} strokeLinecap="round" style={{filter: 'drop-shadow(0 0 6px rgba(218,41,28,.9))'}} /> : null}
        </svg>
        {[1992, 2013, 2026].map((yr) => (
          <SoftIn key={yr} N={N} f0={b1 + Math.round(((yr - 1992) / 34) * 70)}>
            <CText cx={X(yr)} cy={525} size={26} weight={700} family={FONT_ORB} color={GREY}>{String(yr)}</CText>
          </SoftIn>
        ))}
      </div>
      {N >= b3 ? (
        <>
          <HaloRing cx={640} cy={500} rxo={230} ryo={48} rxi={165} ryi={28} p={clamp01((N - b3) / 24)} opacity={0.9} />
          <GlitchIn N={N} f0={b3 + 4}><BigNumber cx={640} cy={390} size={180} value="21?" shadow={RED_GLOW} /></GlitchIn>
        </>
      ) : null}
    </Frame>
  );
};

const mk = (id: string, Comp: React.FC): ShotDef => ({id, from: sent(id).from, to: nextFrom(id), Comp});
export const MUFC_SHOTS: ShotDef[] = [mk('S01', S01), mk('S02', S02), mk('S03', S03), mk('S04', S04), mk('S05', S05), mk('S06', S06), mk('S07', S07), mk('S08', S08), mk('S09', S09)];
// לא בשימוש כרגע (שומר על ה-import של mix/softOp/PURPLE_LIGHT/FONT_HEAVY אם נרצה בהמשך)
void mix; void softOp; void PURPLE_LIGHT; void FONT_HEAVY;
