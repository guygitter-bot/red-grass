import { useEffect, useRef } from 'react';

// חלון מידע שנפתח מעל המסך
export default function Sheet({ title, onClose, children }) {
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
      <h2>{title}</h2>
      <div className="sheet-body">{children}</div>
      <button ref={button} type="button" className="btn-gold" onClick={onClose}>Close</button>
    </dialog>
  );
}
