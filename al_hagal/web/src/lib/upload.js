// העלאת קבצים: בדיקה בצד הלקוח (לפני שמתחילים) והעלאה עם התקדמות
import { API, getToken } from './api.js';

export const LIMITS = {
  audio: { max: 60 * 1024 * 1024, exts: ['mp3', 'wav', 'm4a', 'flac'], tooBig: 'הקובץ גדול מ-60MB', bad: 'צריך קובץ MP3, WAV, M4A או FLAC' },
  cover: { max: 6 * 1024 * 1024, exts: ['jpg', 'jpeg', 'png', 'webp'], tooBig: 'התמונה גדולה מ-6MB', bad: 'צריך תמונה JPG, PNG או WEBP' },
};

// מחזיר הודעת שגיאה, או '' אם הקובץ מתאים
export function checkFile(kind, file) {
  const L = LIMITS[kind];
  if (!L || !file) return 'קובץ לא נתמך';
  const ext = String(file.name || '').split('.').pop().toLowerCase();
  if (!L.exts.includes(ext)) return L.bad;
  if (file.size > L.max) return L.tooBig;
  if (!file.size) return 'הקובץ ריק';
  return '';
}

export const fmtSize = (bytes) => (bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)}MB` : `${Math.max(1, Math.round(bytes / 1024))}KB`);

// POST /upload?kind= עם הקובץ עצמו בגוף; onProgress(0..1)
export function uploadFile(kind, file, onProgress) {
  return new Promise((resolve, reject) => {
    const bad = checkFile(kind, file);
    if (bad) return reject(new Error(bad));
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${API}/upload?kind=${kind}`);
    xhr.setRequestHeader('authorization', `Bearer ${getToken()}`);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && onProgress) onProgress(e.loaded / e.total);
    };
    xhr.onerror = () => reject(new Error('ההעלאה נכשלה. בדקו את החיבור ונסו שוב'));
    xhr.onload = () => {
      let data = {};
      try {
        data = JSON.parse(xhr.responseText);
      } catch {
        // תשובה לא תקינה
      }
      if (xhr.status === 200 && data.key) resolve(data.key);
      else reject(new Error(data.error || 'ההעלאה נכשלה. נסו שוב'));
    };
    xhr.send(file);
  });
}

// אורך השיר בשניות מתוך הקובץ (בדפדפן). אם לא מצליח – 0
export function readDuration(file) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const a = new Audio();
    const done = (v) => {
      URL.revokeObjectURL(url);
      resolve(v);
    };
    a.preload = 'metadata';
    a.onloadedmetadata = () => done(Number.isFinite(a.duration) ? Math.round(a.duration) : 0);
    a.onerror = () => done(0);
    a.src = url;
  });
}
