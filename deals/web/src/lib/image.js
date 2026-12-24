// תמונה מהמכשיר -> { media_type, data } מוקטנת (עד 1000px, WebP ואם אין – JPEG), כדי שהעלייה תהיה מהירה
export async function readImage(file, max = 1000) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  let url = canvas.toDataURL('image/webp', 0.85);
  if (!url.startsWith('data:image/webp')) url = canvas.toDataURL('image/jpeg', 0.85);
  const [head, data] = url.split(',');
  return { media_type: head.slice(5, head.indexOf(';')), data, preview: url };
}
