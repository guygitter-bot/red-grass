import { Arrow, Blob, Cta, Header, VRail, Wave } from '../components/ui';

const STEPS = [
  ['מעלים שיר', 'קובץ, עטיפה וכמה פרטים. לוקח כמה דקות.'],
  ['הצוות שלנו בודק', 'מוודאים שהכול מסודר ושהזכויות אצלך.'],
  ['פעם בשבוע – מייל אחד', 'כל שירי השבוע מגיעים לשדרנים ולעורכים המוזיקליים במייל מסודר אחד.'],
  ['לחיצה אחת – ותגובה', 'הם מקשיבים, מורידים באיכות שידור ומגיבים. אתם רואים מי האזין ומי הוריד.'],
];

export default function Landing() {
  return (
    <div className="min-h-screen overflow-x-clip">
      <Header
        nav={
          <>
            <a href="#how" className="topbar-link">איך זה עובד</a>
            <a href="#/join" className="topbar-link">לאנשי רדיו</a>
            <a href="#/login" className="topbar-link">כניסה</a>
          </>
        }
        right={<a href="#/login" className="topbar-link lg:hidden">כניסה</a>}
      />

      {/* הגיבור: הכתם הנוזלי, כותרת גדולה, פס צד אנכי */}
      <section className="relative">
        <Blob id="hero" className="light-blob left-[-34%] top-[16rem] w-[170%] sm:left-[-10%] sm:w-[110%] lg:left-[-6%] lg:top-[1rem] lg:w-[72%]" />
        <VRail />
        <div className="relative z-[3] mx-auto grid max-w-6xl items-start gap-10 px-4 pb-14 pt-8 ps-[3.2rem] lg:grid-cols-[1.1fr_.9fr] lg:gap-6 lg:px-8 lg:pb-24 lg:pt-14 lg:ps-[6.5rem]">
          <div>
            <div className="mb-5 flex items-center gap-2.5 text-sm font-light tracking-[.12em]">
              <span className="onair-dot" /> באוויר – פעם בשבוע
            </div>
            <h1 className="h-xl mb-6">
              <span className="t-peri block">השיר שלך,</span>
              <span className="block">ישר לאנשים</span>
              <span className="block">שמשדרים.</span>
            </h1>
            <p className="mb-8 max-w-md text-[1.02rem] font-light leading-[1.8] lg:text-lg">
              מעלים שיר פעם אחת. אנחנו שולחים אותו, יחד עם שירי השבוע, לשדרני רדיו ולעורכים מוזיקליים – ומראים לך מי הקשיב.
            </p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
              <Cta href="#/signup">אני אמן/ית – להירשם</Cta>
              <a href="#/login" className="btn btn-line btn-lg">כניסה</a>
            </div>
            <a href="#/join" className="mt-6 inline-flex min-h-11 items-center gap-2 font-medium underline decoration-air decoration-2 underline-offset-[6px]">
              אני איש רדיו – להצטרף לקבל שירים
            </a>
          </div>

          {/* לוח כהה (דוגמה למה שאיש מדיה מקבל) */}
          <div className="relative mt-14 lg:mt-24 lg:justify-self-start">
            <div className="absolute -bottom-4 -start-4 h-3/4 w-2/3 bg-peach" aria-hidden="true" />
            <div className="relative flex aspect-[4/5] w-full max-w-[19rem] flex-col justify-between bg-[#151219] p-5 text-white lg:max-w-[21rem]">
              <div className="flex items-center justify-between text-xs font-light tracking-[.14em] text-white/70">
                <span>החדר האישי</span>
                <span className="flex items-center gap-2"><span className="onair-dot" /> ON AIR</span>
              </div>
              <Wave bars={26} className="h-28 text-air" />
              <div>
                <p className="display mb-2 text-4xl tracking-[.1em]">שירי השבוע</p>
                <p className="mb-4 text-sm font-light leading-relaxed text-white/80">מקשיבים, מורידים באיכות שידור ומגיבים בלחיצה אחת.</p>
                <div className="flex items-center gap-3">
                  <a href="#how" className="circ" aria-label="איך זה עובד"><Arrow dir="end" /></a>
                  <a href="#/join" className="circ circ-peri !text-[#9aa8ff] !border-[#9aa8ff]" aria-label="הצטרפות לאנשי רדיו"><Arrow dir="start" /></a>
                </div>
              </div>
            </div>
          </div>
        </div>
        <div className="rail-dots mx-4 text-ink/50 lg:mx-8" aria-hidden="true" />
      </section>

      <main className="mx-auto max-w-6xl px-4 pb-14 pt-16 lg:px-8 lg:pt-24 lg:ps-[6.5rem]">
        <h2 id="how" className="h-lg mb-10 scroll-mt-6 lg:mb-14">איך זה עובד</h2>
        <ol className="grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map(([t, d], i) => (
            <li key={t} className="border-t border-line pt-4">
              <span className="num-outline block text-[5.5rem] lg:text-[7rem]" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
              <h3 className="mb-2 mt-4 text-[1.9rem] tracking-[.07em]">{t}</h3>
              <p className="font-light leading-relaxed text-muted">{d}</p>
            </li>
          ))}
        </ol>

        <div className="mt-16 grid gap-5 lg:grid-cols-2">
          <div className="card">
            <h3 className="mb-3 text-3xl">מה אמן מקבל</h3>
            <p className="font-light leading-relaxed text-muted">רשימה של מי קיבל, מי פתח, מי האזין, מי הוריד – ותגובות בלחיצה אחת: "אשמיע", "אולי" או "לא מתאים לי", עם דירוג והערה.</p>
          </div>
          <div className="card">
            <h3 className="mb-3 text-3xl">בלי הבטחות מזויפות</h3>
            <p className="font-medium">אנחנו לא מבטיחים השמעה – ההחלטה של התחנות.</p>
            <p className="mt-1 font-light leading-relaxed text-muted">אנחנו דואגים שהשיר יגיע לאנשים הנכונים, בצורה מסודרת ובאיכות שידור.</p>
          </div>
        </div>
      </main>

      <div className="rail-dots mx-4 text-ink/50 lg:mx-8" aria-hidden="true" />
      <footer className="px-4 py-6 text-center text-sm font-light tracking-wide text-muted">
        על הגל · <a href="#/admin" className="underline">כניסת מנהל</a>
      </footer>
    </div>
  );
}
