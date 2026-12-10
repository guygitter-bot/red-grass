// חלון קופץ משותף: בטלפון עולה מלמטה (גיליון), במחשב באמצע. Escape או לחיצה בחוץ סוגרים.
import { useEffect } from 'react';
import Icon from './Icon';

export default function Modal({ title, label, onClose, children, wide = false }) {
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-30 grid place-items-end bg-black/60 backdrop-blur-sm sm:place-items-center sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-label={label || title}
        onClick={(e) => e.stopPropagation()}
        className={`tile max-h-[94dvh] w-full overflow-auto rounded-b-none p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:rounded-b-[28px] sm:p-6 ${wide ? 'sm:max-w-lg' : 'sm:max-w-md'}`}
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-xl font-extrabold lg:text-2xl">{title}</h2>
          <button type="button" onClick={onClose} aria-label="סגירה" className="iconbtn">
            <Icon name="close" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
