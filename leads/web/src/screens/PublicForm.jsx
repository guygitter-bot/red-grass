// הדף שהלקוח פותח מהקישור. בלי כניסה, בלי מעקב, ובמכשיר לא נשמר כלום
import { useEffect, useRef, useState } from 'react';
import FormView from '../components/FormView';
import { api } from '../lib/api';
import { checkAnswers } from '../lib/model';

export default function PublicForm({ id, src }) {
  const [state, setState] = useState({ loading: true });
  const [values, setValues] = useState({});
  const [errors, setErrors] = useState({});
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  const sid = useRef(crypto.randomUUID());
  const seen = useRef(false);

  const load = () => {
    setState({ loading: true });
    api('/form', { id, src, view: !seen.current }).then(setState, (e) => setState({ error: e.message, gone: e.status === 404 }));
    seen.current = true;
  };
  useEffect(() => {
    if (!seen.current) load();
  }, [id]);
  useEffect(() => {
    if (state.form) document.title = state.form.title;
  }, [state.form]);

  const showErrors = (e) => {
    setErrors(e);
    setProblem('יש שדות שצריך להשלים');
    const first = state.form.fields.find((f) => e[f.id]);
    requestAnimationFrame(() => {
      const box = document.querySelector(`[data-field="${first?.id}"]`);
      box?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      box?.querySelector('input,select,textarea')?.focus({ preventScroll: true });
    });
  };

  const submit = async () => {
    const { errors: bad } = checkAnswers(state.form, values);
    if (Object.keys(bad).length) return showErrors(bad);
    setBusy(true);
    setProblem('');
    try {
      const { website, ...answers } = values;
      setDone(await api('/submit', { id, src, sid: sid.current, answers, website }));
      window.scrollTo(0, 0);
    } catch (e) {
      if (e.errors) showErrors(e.errors);
      else setProblem(e.message);
    } finally {
      setBusy(false);
    }
    return undefined;
  };

  const change = (next) => {
    setValues(next);
    if (Object.keys(errors).length) {
      const still = checkAnswers(state.form, next).errors;
      const left = Object.fromEntries(Object.entries(errors).filter(([k]) => still[k]));
      setErrors(left);
      if (!Object.keys(left).length) setProblem('');
    }
  };

  const color = state.form?.color || 'blue';
  return (
    <main className={`paper paper-${color} @container min-h-dvh pb-[calc(12px+env(safe-area-inset-bottom))]`}>
      {state.loading && <div className="mx-auto max-w-[600px] px-5 pt-10" aria-label="טוען"><div className="h-9 w-2/3 rounded-sm bg-card/60" /><div className="mt-10 h-[60vh] rounded-sm bg-card/60" /></div>}
      {(state.error || state.closed) && (
        <div className="mx-auto max-w-[600px] px-5 pt-20">
          <h1 className="text-3xl">{state.closed ? 'הטופס כבר נסגר' : state.gone ? 'לא מצאנו את הטופס הזה' : 'הטופס לא נטען'}</h1>
          <p className="mt-3 text-lg">{state.closed ? 'אפשר לפנות ישירות למי ששלח לך את הקישור.' : state.gone ? 'כדאי לבדוק שהקישור הועתק במלואו.' : state.error}</p>
          {!state.closed && !state.gone && <button type="button" className="btn btn-main mt-6" onClick={load}>לנסות שוב</button>}
        </div>
      )}
      {state.form && !done && <FormView form={state.form} business={state.business} values={values} setValues={change} errors={errors} busy={busy} problem={problem} onSubmit={submit} />}
      {done && (
        <div className="mx-auto max-w-[460px] px-5 pt-14" role="status">
          <div className="pass printed text-center"><div className="pass-a pt-10! pb-11!">
            {state.business && <p className="font-medium">{state.business}</p>}
            {done.no > 0 && <><p className="mt-6 text-muted">הפנייה שלך היא מספר</p><p className="num num-big mt-5 text-[9rem]">{done.no}</p></>}
            </div>
          <div className="pass-b pt-9! pb-11!">
            <h1 className="text-2xl">הפרטים התקבלו</h1>
            <p className="mt-2 text-lg whitespace-pre-line">{done.thanks}</p>
          </div></div>
        </div>
      )}
    </main>
  );
}
