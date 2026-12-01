import { Header, Wave } from '../components/ui';

const STEPS = [
  ['מעלים שיר', 'קובץ, עטיפה וכמה פרטים. לוקח כמה דקות.'],
  ['הצוות שלנו בודק', 'מוודאים שהכול מסודר ושהזכויות אצלך.'],
  ['פעם בשבוע – מייל אחד', 'כל שירי השבוע מגיעים לשדרנים ולעורכים המוזיקליים במייל מסודר אחד.'],
  ['לחיצה אחת – ותגובה', 'הם מקשיבים, מורידים באיכות שידור ומגיבים. אתם רואים מי האזין ומי הוריד.'],
];

export default function Landing() {
  return (
    <div className="min-h-screen bg-page">
      <Header />
      <section className="bg-deep text-white">
        <div className="mx-auto grid max-w-6xl items-center gap-8 px-4 py-12 lg:grid-cols-2 lg:py-20">
          <div>
            <div className="mb-4 flex items-center gap-2 text-sm font-semibold text-white/80">
              <span className="onair-dot" /> באוויר – פעם בשבוע
            </div>
            <h1 className="display mb-4 text-5xl leading-[1.1] sm:text-6xl">השיר שלך, ישר לאנשים שמשדרים.</h1>
            <p className="mb-7 max-w-lg text-lg leading-relaxed text-white/85">
              מעלים שיר פעם אחת. אנחנו שולחים אותו, יחד עם שירי השבוע, לשדרני רדיו ולעורכים מוזיקליים – ומראים לך מי הקשיב.
            </p>
            <div className="flex flex-wrap gap-3">
              <a href="#/signup" className="btn btn-air btn-lg">אני אמן/ית – להירשם</a>
              <a href="#/login" className="btn btn-lg border-white/40 text-white hover:bg-white/10">כניסה</a>
            </div>
            <a href="#/join" className="mt-5 inline-flex min-h-11 items-center gap-2 font-semibold text-white underline decoration-mint decoration-2 underline-offset-4">
              אני איש רדיו – להצטרף לקבל שירים
            </a>
          </div>
          <div className="hidden lg:block">
            <Wave bars={48} className="h-56 text-mint" />
          </div>
        </div>
        <Wave bars={40} className="h-10 text-mint/60 lg:hidden" />
      </section>

      <main className="mx-auto max-w-6xl px-4 py-12">
        <h2 className="display mb-6 text-3xl">איך זה עובד</h2>
        <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map(([t, d], i) => (
            <li key={t} className="card">
              <span className="display mb-2 flex h-9 w-9 items-center justify-center rounded-full bg-ink text-lg text-page">{i + 1}</span>
              <h3 className="mb-1 text-xl">{t}</h3>
              <p className="text-muted">{d}</p>
            </li>
          ))}
        </ol>

        <div className="mt-8 grid gap-4 lg:grid-cols-2">
          <div className="card">
            <h3 className="mb-2 text-xl">מה אמן מקבל</h3>
            <p className="text-muted">רשימה של מי קיבל, מי פתח, מי האזין, מי הוריד – ותגובות בלחיצה אחת: "אשמיע", "אולי" או "לא מתאים לי", עם דירוג והערה.</p>
          </div>
          <div className="card border-mint">
            <h3 className="mb-2 text-xl">בלי הבטחות מזויפות</h3>
            <p className="font-semibold">אנחנו לא מבטיחים השמעה – ההחלטה של התחנות.</p>
            <p className="mt-1 text-muted">אנחנו דואגים שהשיר יגיע לאנשים הנכונים, בצורה מסודרת ובאיכות שידור.</p>
          </div>
        </div>
      </main>

      <footer className="border-t-[1.5px] border-line px-4 py-6 text-center text-sm text-muted">
        על הגל · <a href="#/admin" className="underline">כניסת מנהל</a>
      </footer>
    </div>
  );
}
