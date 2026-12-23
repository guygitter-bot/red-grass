// הטופס כמו שהלקוח רואה אותו – משותף לדף הציבורי ולתצוגה המקדימה בעורך
import { useId } from 'react';
import { visibleFields } from '../lib/model';

const INPUT = {
  name: { autoComplete: 'name' },
  phone: { type: 'tel', autoComplete: 'tel', inputMode: 'tel', dir: 'ltr', placeholder: '050-0000000' },
  email: { type: 'email', autoComplete: 'email', inputMode: 'email', dir: 'ltr', placeholder: 'name@example.com' },
  number: { inputMode: 'decimal', dir: 'ltr' },
  date: { type: 'date' },
  text: {},
};

function Question({ f, value, set, error }) {
  const id = useId();
  const described = [f.help && `${id}-h`, error && `${id}-e`].filter(Boolean).join(' ') || undefined;
  const common = { id, 'aria-invalid': !!error, 'aria-describedby': described, 'aria-required': f.required };
  const group = ['radio', 'checks', 'rating'].includes(f.type);
  const Label = group ? 'legend' : 'label';
  const Box = group ? 'fieldset' : 'div';

  if (f.type === 'heading') {
    return (
      <div className="border-t border-line pt-7">
        <h2 className="text-xl">{f.label}</h2>
        {f.help && <p className="mt-1 text-muted">{f.help}</p>}
      </div>
    );
  }
  const notes = (
    <>
      {error && <p id={`${id}-e`} className="mt-1.5 text-[15px] font-medium text-late">{error}</p>}
    </>
  );
  if (f.type === 'consent') {
    return (
      <div data-field={f.id}>
        <label className="flex cursor-pointer items-start gap-3 py-1">
          <input type="checkbox" className="mark mt-0.5" {...common} checked={value === true} onChange={(e) => set(e.target.checked)} />
          <span>{f.label || 'נוסח האישור'}{!f.required && <span className="text-muted"> (לא חובה)</span>}{f.help && <span id={`${id}-h`} className="block text-[15px] text-muted">{f.help}</span>}</span>
        </label>
        {notes}
      </div>
    );
  }
  return (
    <Box data-field={f.id} aria-describedby={group ? described : undefined}>
      <Label htmlFor={group ? undefined : id} className="mb-2 block text-[17px] font-medium">
        {f.label || 'שאלה בלי נוסח'}
        {!f.required && <span className="text-[15px] font-normal text-muted"> (לא חובה)</span>}
      </Label>
      {f.help && <p id={`${id}-h`} className="-mt-1 mb-2 text-[15px] text-muted">{f.help}</p>}
      {INPUT[f.type] && <input className="input text-start" {...INPUT[f.type]} {...common} value={value ?? ''} onChange={(e) => set(e.target.value)} />}
      {f.type === 'textarea' && <textarea className="input" {...common} value={value ?? ''} onChange={(e) => set(e.target.value)} />}
      {f.type === 'select' && (
        <select className="input" {...common} value={value ?? ''} onChange={(e) => set(e.target.value)}>
          <option value="">בחירה מהרשימה</option>
          {f.options.map((o) => <option key={o}>{o}</option>)}
        </select>
      )}
      {f.type === 'radio' && (
        <div className="grid gap-2">
          {f.options.map((o) => (
            <label key={o} className="choice"><input type="radio" className="mark" name={id} checked={value === o} onChange={() => set(o)} />{o}</label>
          ))}
        </div>
      )}
      {f.type === 'checks' && (
        <div className="grid gap-2">
          {f.options.map((o) => {
            const list = Array.isArray(value) ? value : [];
            return <label key={o} className="choice"><input type="checkbox" className="mark" checked={list.includes(o)} onChange={(e) => set(e.target.checked ? [...list, o] : list.filter((x) => x !== o))} />{o}</label>;
          })}
        </div>
      )}
      {f.type === 'rating' && (
        <div className="grid grid-cols-5 gap-2" dir="ltr">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className="choice justify-center has-checked:bg-ink! has-checked:text-card!">
              <input type="radio" className="sr-only" name={id} checked={Number(value) === n} onChange={() => set(n)} /><span className="num text-xl">{n}</span>
            </label>
          ))}
        </div>
      )}
      {notes}
    </Box>
  );
}

export default function FormView({ form, business, values, setValues, errors = {}, busy, onSubmit, problem }) {
  return (
    <div className="mx-auto w-full max-w-[600px]">
      <header className="px-6 pt-10 pb-8 sm:px-9 sm:pt-14">
        {business && <p className="mb-3 font-medium">{business}</p>}
        <h1 className="text-[clamp(2.2rem,10cqw,3.4rem)] leading-[1.02] tracking-[-0.03em]">{form.title || 'כותרת הטופס'}</h1>
        {form.intro && <p className="mt-3 max-w-[52ch] text-[17px] whitespace-pre-line">{form.intro}</p>}
      </header>
      <form noValidate onSubmit={(e) => { e.preventDefault(); onSubmit?.(); }} className="ticket ticket-form relative mx-3 grid gap-8 px-5! pt-8! pb-5! sm:mb-6 sm:px-8! sm:pt-10! sm:pb-8!">
        {visibleFields(form, values).map((f) => (
          <Question key={f.id} f={f} value={values[f.id]} error={errors[f.id]} set={(v) => setValues({ ...values, [f.id]: v })} />
        ))}
        {/* שדה נסתר שרק רובוטים ממלאים */}
        <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="sr-only" value={values.website || ''} onChange={(e) => setValues({ ...values, website: e.target.value })} />
        <div>
          {problem && <p role="alert" className="mb-3 font-medium text-late">{problem}</p>}
          <button type="submit" className="btn btn-main min-h-16! w-full text-lg" disabled={busy}>{busy ? 'שולח…' : form.button}</button>
        </div>
      </form>
    </div>
  );
}
