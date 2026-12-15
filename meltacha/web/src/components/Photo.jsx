// תמונה של לוק מהשרת (או תמונה מקומית ב-src), עם אפשרות למקד על פריט אחד (box) במסגרת 3:4
import { useEffect, useState } from 'react';
import { photoUrl } from '../lib/api';
import { focusStyle } from '../lib/closet';

export function usePhoto(outfitId) {
  const [url, setUrl] = useState('');
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    setUrl('');
    setFailed(false);
    if (outfitId) {
      photoUrl(outfitId).then((u) => { if (alive) setUrl(u); }, () => { if (alive) setFailed(true); });
    }
    return () => { alive = false; };
  }, [outfitId]);
  return { url, failed };
}

export default function Photo({ outfitId, src, box, alt = '', className = '', frame = 3 / 4, eager = false }) {
  const remote = usePhoto(src ? '' : outfitId);
  const url = src || remote.url;
  const [ratio, setRatio] = useState(0);
  const focus = box ? focusStyle(box, ratio, frame) : null;
  const missing = !src && (remote.failed || !outfitId);

  return (
    <div className={`relative overflow-hidden bg-stone ${url || missing ? '' : 'loading-sheen'} ${className}`} style={{ aspectRatio: `${frame}` }}>
      {url && (
        <img
          src={url}
          alt={alt}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          onLoad={(e) => setRatio(e.currentTarget.naturalWidth / e.currentTarget.naturalHeight)}
          className={focus ? 'absolute max-w-none' : 'absolute inset-0 h-full w-full object-cover'}
          style={focus ? { width: `${focus.width}%`, left: `${focus.left}%`, top: `${focus.top}%`, height: 'auto' } : undefined}
        />
      )}
      {missing && (
        <div className="absolute inset-0 grid place-items-center text-muted">
          <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1" aria-hidden="true">
            <path d="M12 7.2a2.2 2.2 0 1 1 2.2 2.2c-1.2 0-2.2.7-2.2 1.9v.5m0 0-8.3 5.6c-.8.6-.4 1.8.6 1.8h15.4c1 0 1.4-1.2.6-1.8z" />
          </svg>
        </div>
      )}
    </div>
  );
}
