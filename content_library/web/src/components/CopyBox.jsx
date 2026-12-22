// תיבה אחת = דבר אחד להעתקה (כותרת / תיאור / תגובה ראשונה), עם כפתור "העתקה" משלה
import { useState } from 'react';

export default function CopyBox({ label, text, compact = false }) {
  const [done, setDone] = useState('');
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setDone('הועתק ✓');
    } catch {
      setDone('לסמן ולהעתיק ידנית');
    }
    setTimeout(() => setDone(''), 2000);
  };
  return (
    <div className={`bg-card border border-line p-3 ${compact ? 'rounded-xl' : 'rounded-2xl'}`}>
      <div className="flex items-center justify-between gap-2">
        <b>{label}</b>
        <button onClick={copy} aria-label={`העתקה: ${label}`} className="min-h-11 px-4 rounded-xl bg-line font-semibold shrink-0">
          <span role="status">{done || 'העתקה'}</span>
        </button>
      </div>
      <pre dir="ltr" className={`whitespace-pre-wrap break-words mt-2 leading-relaxed text-left font-[inherit] ${compact ? 'text-sm max-h-28 overflow-y-auto' : 'text-[15px]'}`} style={{ unicodeBidi: 'plaintext' }}>
        {text}
      </pre>
    </div>
  );
}
