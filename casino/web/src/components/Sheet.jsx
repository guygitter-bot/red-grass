import { useEffect, useRef } from 'react';

// חלון שנפתח מעל המסך (הודעות וטבלת תשלומים)
export default function Sheet({ title, onClose, children, action }) {
  const box = useRef(null);
  const button = useRef(null);
  useEffect(() => {
    const el = box.current;
    el.showModal();
    button.current.focus({ preventScroll: true });
    return () => el.close();
  }, []);
  return (
    <dialog ref={box} className="sheet" aria-label={title} onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <h2 className="font-display text-2xl">{title}</h2>
      <div className="sheet-body">{children}</div>
      <button ref={button} type="button" className="btn-main w-full" onClick={onClose}>{action || 'סגירה'}</button>
    </dialog>
  );
}
