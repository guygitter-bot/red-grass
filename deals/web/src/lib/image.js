// תמונה מהמכשיר -> { media_type, data } מוקטנת (עד 1000px) ב-JPEG – כך גם וואטסאפ / טלגרם מציגים אותה בשיתוף
export async function readImage(file, max = 1000) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d');
  // רקע לבן – תמונה שקופה (PNG) לא תהפוך לשחורה ב-JPEG
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const url = canvas.toDataURL('image/jpeg', 0.85);
  const [head, data] = url.split(',');
  return { media_type: head.slice(5, head.indexOf(';')), data, preview: url };
}
