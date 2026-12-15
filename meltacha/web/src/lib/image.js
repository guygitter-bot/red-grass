// תמונות: הקטנה לפני שליחה, תמונה ממוזערת לרשימות, הורדה ושיתוף.
// תמונה בכל האפליקציה = { media_type, data } (base64), כמו שהשרת מקבל ומחזיר.
export const MAX_SIDE = 1600;

// גודל חדש שנכנס ב-max בלי לעוות (ולא מגדיל תמונה קטנה)
export function fitSize(w, h, max) {
  if (!(w > 0) || !(h > 0)) return { w: 0, h: 0 };
  const k = Math.min(1, max / Math.max(w, h));
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
}

export const dataUrl = (im) => (im ? `data:${im.media_type};base64,${im.data}` : '');

export function fromDataUrl(url) {
  const m = /^data:([^;]+);base64,(.*)$/.exec(url || '');
  return m ? { media_type: m[1], data: m[2] } : null;
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('לא הצלחנו לקרוא את התמונה'));
    img.src = src;
  });
}

// מצייר מקור (קובץ או תמונה שמורה) בגודל מוקטן ומחזיר { media_type, data, w, h }
async function shrink(src, max, quality) {
  const img = await loadImage(src);
  const { w, h } = fitSize(img.naturalWidth, img.naturalHeight, max);
  if (!w) throw new Error('לא הצלחנו לקרוא את התמונה');
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  canvas.getContext('2d').drawImage(img, 0, 0, w, h);
  return { ...fromDataUrl(canvas.toDataURL('image/jpeg', quality)), w, h };
}

// קובץ מהמצלמה / מהגלריה -> תמונה מוקטנת לשליחה
export async function fileToImage(file) {
  const url = URL.createObjectURL(file);
  try {
    return await shrink(url, MAX_SIDE, 0.88);
  } finally {
    URL.revokeObjectURL(url);
  }
}

// תמונה (גם PNG גדול שחזר מהמחולל) -> JPEG מוקטן, כדי שיישמר בשרת ויישלח מהר
export const normalize = (im) => shrink(dataUrl(im), MAX_SIDE, 0.88);

// תמונה שכבר מוצגת (כתובת blob: / data:) -> JPEG מוקטן. נטען דרך <img>, כי ה-CSP לא מתיר fetch לכתובות כאלה
export const urlToImage = (url) => shrink(url, MAX_SIDE, 0.88);

// עריכה קצרה: סיבוב ברבעי סיבוב והיפוך (צילום מראה הפוך)
export async function transform(im, { turns = 0, flip = false }) {
  const img = await loadImage(dataUrl(im));
  const t = ((turns % 4) + 4) % 4;
  const w = img.naturalWidth, h = img.naturalHeight;
  const canvas = document.createElement('canvas');
  canvas.width = t % 2 ? h : w;
  canvas.height = t % 2 ? w : h;
  const ctx = canvas.getContext('2d');
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((t * Math.PI) / 2);
  if (flip) ctx.scale(-1, 1);
  ctx.drawImage(img, -w / 2, -h / 2);
  return { ...fromDataUrl(canvas.toDataURL('image/jpeg', 0.9)), w: canvas.width, h: canvas.height };
}

function toFile(im, name) {
  const bytes = Uint8Array.from(atob(im.data), (c) => c.charCodeAt(0));
  const ext = im.media_type === 'image/png' ? 'png' : im.media_type === 'image/webp' ? 'webp' : 'jpg';
  return new File([bytes], `${name}.${ext}`, { type: im.media_type });
}

export function download(im, name) {
  const file = toFile(im, name);
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

// שיתוף (ווטסאפ וכו'); אם המכשיר לא תומך – הורדה
export async function share(im, name) {
  const file = toFile(im, name);
  try {
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: name });
      return;
    }
  } catch (e) {
    if (e?.name === 'AbortError') return;
  }
  download(im, name);
}

// צילום מסך לבקשת שינוי -> JPEG קטן (עד 1280 פיקסלים) ככתובת data, כדי שיישלח מהר
export async function screenshotUrl(file) {
  const url = URL.createObjectURL(file);
  try {
    return dataUrl(await shrink(url, 1280, 0.75));
  } finally {
    URL.revokeObjectURL(url);
  }
}
