import { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from 'react';
import Icon from './Icon';

// ---------- הודעה קצרה (בטלפון למעלה, כדי לא לכסות את כפתורי הכרטיס) ----------
const ToastCtx = createContext(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }) {
  const [toast, setToast] = useState(null);
  const show = useCallback((text, more = {}) => setToast({ text, ...more, key: Date.now() }), []);
  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), toast.action ? 6000 : 3500);
    return () => clearTimeout(t);
  }, [toast]);
  return (
    <ToastCtx.Provider value={show}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 top-[calc(12px+var(--bar,0px)+env(safe-area-inset-top))] lg:top-auto z-50 flex justify-center px-4 lg:bottom-6">
        {toast && (
          <div key={toast.key} className={`pointer-events-auto flex max-w-md items-center gap-4 rounded-full px-5 py-3 font-medium shadow-(--lift) ${toast.bad ? 'bg-[#cf1f3c] text-[#fff]' : 'bg-[#06142e] text-[#fff] ring-1 ring-[#fff]/25'}`}>
            <span>{toast.text}</span>
            {toast.action && <button type="button" className="min-h-9 font-bold underline" onClick={() => { setToast(null); toast.action.run(); }}>{toast.action.label}</button>}
          </div>
        )}
      </div>
    </ToastCtx.Provider>
  );
}

// ---------- חלון ----------
export function Sheet({ title, onClose, children, wide }) {
  const ref = useRef(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog ref={ref} className="sheet" style={wide ? { maxWidth: 760 } : undefined} aria-label={title} onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      <div className="p-6 pb-[calc(20px+env(safe-area-inset-bottom))]">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-xl">{title}</h2>
          <button type="button" className="btn-icon -me-2" onClick={onClose} aria-label="סגירה"><Icon name="close" /></button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

// ---------- שדה עם תווית ----------
export function Field({ label, hint, error, children, className = '' }) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block font-medium">{label}</label>
      {children(id)}
      {hint && !error && <p className="mt-1 text-sm text-muted">{hint}</p>}
      {error && <p className="mt-1 text-sm font-medium text-late">{error}</p>}
    </div>
  );
}

export function TextField({ label, value, onChange, hint, error, className, area, ...rest }) {
  const Tag = area ? 'textarea' : 'input';
  return (
    <Field label={label} hint={hint} error={error} className={className}>
      {(id) => <Tag id={id} className="input" value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={!!error} {...rest} />}
    </Field>
  );
}

export function SelectField({ label, value, onChange, options, hint, className }) {
  return (
    <Field label={label} hint={hint} className={className}>
      {(id) => (
        <select id={id} className="input" value={value} onChange={(e) => onChange(e.target.value)}>
          {options.map(([v, name]) => <option key={v} value={v}>{name}</option>)}
        </select>
      )}
    </Field>
  );
}

export function Check({ checked, onChange, children }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3">
      <input type="checkbox" className="mark" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{children}</span>
    </label>
  );
}

// לחצן שמראה שהפעולה רצה, ומציג שגיאה אם נכשלה
export function useBusy() {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const run = async (fn) => {
    if (busy) return undefined;
    setBusy(true);
    try {
      return await fn();
    } catch (e) {
      toast(e.message, { bad: true });
      return undefined;
    } finally {
      setBusy(false);
    }
  };
  return [busy, run];
}

// ---------- שלב: תווית בצבע ----------
const TINT = { won: 'tint bg-copy-green', lost: 'tint bg-copy-grey' };
const OPEN_TINTS = ['bg-ticket text-on-ticket', 'tint bg-copy-blue', 'tint bg-copy-pink', 'tint bg-copy-peach'];
export function stageTint(settings, stage) {
  if (TINT[stage.kind]) return TINT[stage.kind];
  const i = settings.stages.filter((s) => s.kind === 'open').findIndex((s) => s.id === stage.id);
  return i <= 0 ? OPEN_TINTS[0] : OPEN_TINTS[1 + ((i - 1) % 3)];
}
export function StageTag({ settings, stage }) {
  return <span className={`inline-block rounded-full px-3 py-1 text-sm font-medium whitespace-nowrap ${stageTint(settings, stage)}`}>{stage.name}</span>;
}

export function Empty({ title, children, action }) {
  return (
    <div className="max-w-md py-10">
      <h2 className="text-2xl">{title}</h2>
      <p className="mt-2 text-muted">{children}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Head({ title, children }) {
  return (
    <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-[2.1rem] sm:text-[2.5rem]">{title}</h1>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </header>
  );
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const t = Object.assign(document.createElement('textarea'), { value: text });
    document.body.append(t);
    t.select();
    document.execCommand('copy');
    t.remove();
  }
}
