// הקלטת קול קצרה. נשארת רק בטלפון: לא נשמרת ולא נשלחת לשום מקום
export async function openMic() {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true } });
  return stream;
}

export async function recordMic(ctx, stream, seconds) {
  const rec = new MediaRecorder(stream);
  const chunks = [];
  rec.ondataavailable = (e) => chunks.push(e.data);
  const done = new Promise((r) => { rec.onstop = r; });
  rec.start();
  await new Promise((r) => { setTimeout(r, seconds * 1000 + 250); });
  rec.stop();
  await done;
  stream.getTracks().forEach((t) => t.stop());
  const raw = await ctx.decodeAudioData(await new Blob(chunks, { type: rec.mimeType }).arrayBuffer());
  return tidy(ctx, raw, seconds);
}

// חותך שקט בהתחלה ומשווה עוצמה. מחזיר null אם לא נשמע כלום
export function tidy(ctx, raw, seconds) {
  const src = raw.getChannelData(0);
  let peak = 0;
  for (let i = 0; i < src.length; i++) peak = Math.max(peak, Math.abs(src[i]));
  if (peak < 0.01) return null;
  let from = 0;
  while (from < src.length && Math.abs(src[from]) < peak * 0.12) from++;
  from = Math.max(0, from - Math.floor(raw.sampleRate * 0.02));
  const out = ctx.createBuffer(1, Math.floor(seconds * raw.sampleRate), raw.sampleRate);
  const d = out.getChannelData(0);
  for (let i = 0; i < d.length && from + i < src.length; i++) d[i] = (src[from + i] / peak) * 0.9;
  return out;
}
