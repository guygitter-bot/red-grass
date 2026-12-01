import { useState } from 'react';
import { authCall } from '../lib/api';
import { go } from '../lib/route';
import { ErrorBox, Field, Header, Page } from '../components/ui';

function AuthForm({ mode }) {
  const signup = mode === 'signup';
  const [f, setF] = useState({ name: '', email: '', password: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      await authCall(signup ? '/signup' : '/login', signup ? f : { email: f.email, password: f.password });
      go('/me');
    } catch (x) {
      setErr(x.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-page">
      <Header />
      <Page narrow>
        <h1 className="display mb-1 text-4xl">{signup ? 'נעים להכיר' : 'ברוכים השבים'}</h1>
        <p className="mb-6 text-muted">{signup ? 'פותחים חשבון אמן/ית – בחינם.' : 'כניסה לאזור האמנים.'}</p>
        <form onSubmit={submit} className="card">
          <ErrorBox error={err} />
          {signup && (
            <Field label="שם (כמו שיופיע לשדרנים)">
              <input className="field" value={f.name} onChange={set('name')} autoComplete="name" required />
            </Field>
          )}
          <Field label="מייל">
            <input className="field" type="email" dir="ltr" value={f.email} onChange={set('email')} autoComplete="email" required />
          </Field>
          <Field label="סיסמה" hint={signup ? 'לפחות 8 תווים' : ''}>
            <input className="field" type="password" dir="ltr" value={f.password} onChange={set('password')} autoComplete={signup ? 'new-password' : 'current-password'} minLength={signup ? 8 : undefined} required />
          </Field>
          <button className="btn btn-air btn-lg w-full" disabled={busy}>{busy ? 'רגע…' : signup ? 'להירשם' : 'להיכנס'}</button>
        </form>
        <p className="mt-4 text-center">
          {signup ? (
            <>כבר יש חשבון? <a className="font-semibold underline" href="#/login">כניסה</a></>
          ) : (
            <>אין עדיין חשבון? <a className="font-semibold underline" href="#/signup">הרשמה</a></>
          )}
        </p>
      </Page>
    </div>
  );
}

export const Login = () => <AuthForm mode="login" />;
export const Signup = () => <AuthForm mode="signup" />;
