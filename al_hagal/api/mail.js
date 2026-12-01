// המייל השבועי לאנשי המדיה: כל השירים של השבוע במייל אחד, עם קישור אישי לכל אחד.
// שתי דרכי שליחה:
//   auto   – Cloudflare Email Service (binding EMAIL + MAIL_FROM מדומיין שלנו). השרת שולח לבד.
//   manual – אין דומיין עדיין: המנהל שולח מהמייל שלו בלחיצה (mailto) – אותו טקסט ואותו קישור אישי.
// בבדיקות: env.MAILER מדומה.

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export const mailMode = (env) => (env.MAILER || (env.EMAIL && env.MAIL_FROM) ? 'auto' : 'manual');

export function subjectOf(digest) {
  const n = digest.releases.length;
  return n === 1 ? `שיר חדש להאזנה: ${digest.releases[0].title} – ${digest.releases[0].artistName}` : `${n} שירים חדשים להאזנה השבוע`;
}

// קישור אישי (הסוד של איש המדיה) – פותח את "החדר שלי" עם כל השירים, נגן, הורדה ותגובה
export const personalLink = (appUrl, key) => `${appUrl.replace(/\/$/, '')}/#/m/${key}`;

export function textBody({ name, releases, link, unsubscribe }) {
  const lines = [
    `שלום ${name || ''},`.trim(),
    '',
    releases.length === 1 ? 'שיר חדש מחכה לך:' : 'השירים החדשים של השבוע:',
    ...releases.map((r) => `• ${r.title} – ${r.artistName}`),
    '',
    'להאזנה, הורדה באיכות שידור ותגובה לאמן (לחיצה אחת):',
    link,
    '',
    'ההחלטה מה לשדר – רק שלך. תודה שהקשבת!',
    '',
    `להפסיק לקבל: ${unsubscribe}`,
  ];
  return lines.join('\n');
}

export function htmlBody({ name, releases, link, unsubscribe, coverUrl, pixel }) {
  const items = releases
    .map(
      (r) => `<tr><td style="padding:10px 0"><a href="${esc(link)}" style="text-decoration:none;color:#111">
<img src="${esc(coverUrl(r.coverKey))}" width="72" height="72" alt="" style="border-radius:10px;vertical-align:middle;margin-left:12px">
<b>${esc(r.title)}</b><br><span style="color:#555">${esc(r.artistName)}</span></a></td></tr>`,
    )
    .join('');
  return `<!doctype html><html lang="he" dir="rtl"><body style="margin:0;background:#f4f1ea;font-family:Arial,sans-serif">
<div style="max-width:560px;margin:0 auto;padding:24px;background:#fff">
<p style="font-size:16px">שלום ${esc(name)},</p>
<p>${releases.length === 1 ? 'שיר חדש מחכה לך:' : 'השירים החדשים של השבוע:'}</p>
<table role="presentation" style="width:100%">${items}</table>
<p style="margin:24px 0"><a href="${esc(link)}" style="background:#d9480f;color:#fff;padding:12px 22px;border-radius:999px;text-decoration:none;font-weight:bold">להאזנה ותגובה</a></p>
<p style="color:#777;font-size:12px">ההחלטה מה לשדר – רק שלך. <a href="${esc(unsubscribe)}" style="color:#777">להפסיק לקבל</a></p>
${pixel ? `<img src="${esc(pixel)}" width="1" height="1" alt="">` : ''}
</div></body></html>`;
}

// mailto מוכן (שליחה ידנית מהמייל של המנהל)
export function mailto(to, subject, body) {
  return `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

// שליחה אמיתית אחת. מחזיר '' או הודעת שגיאה
export async function sendOne(env, { to, subject, text, html, unsubscribe }) {
  try {
    if (env.MAILER) {
      await env.MAILER.send({ to, subject, text, html });
      return '';
    }
    await env.EMAIL.send({
      to,
      from: { email: env.MAIL_FROM, name: 'על הגל' },
      subject,
      text,
      html,
      headers: { 'List-Unsubscribe': `<${unsubscribe}>` },
    });
    return '';
  } catch (e) {
    return String(e?.message || e).slice(0, 200);
  }
}
