import { useEffect, useRef } from 'react';

// חלון שעולה מלמטה. dialog של הדפדפן: Esc, מיקוד ונעילת הרקע מגיעים איתו
export default function Sheet({ title, onClose, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const d = ref.current;
    if (!d.open) d.showModal();
  }, []);
  return (
    <dialog ref={ref} className="sheet" onClose={onClose} onClick={(e) => { if (e.target === ref.current) ref.current.close(); }} aria-label={title}>
      <div className="sheet-in">
        <header>
          <h2>{title}</h2>
          <button type="button" className="key close" onClick={() => ref.current.close()}>Done</button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
