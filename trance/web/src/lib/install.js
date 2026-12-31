// התקנה כאפליקציה: כרום נותן חלון התקנה אמיתי, באייפון חייבים הוראות
let saved = null;
const listeners = new Set();
const tell = () => listeners.forEach((f) => f());

export function watchInstall() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    saved = e;
    tell();
  });
  window.addEventListener('appinstalled', () => {
    saved = null;
    tell();
  });
}
export const subscribeInstall = (f) => { listeners.add(f); return () => listeners.delete(f); };
export const installPrompt = () => saved;
export async function askInstall() {
  if (!saved) return false;
  saved.prompt();
  const { outcome } = await saved.userChoice;
  saved = null; // אפשר להשתמש בו פעם אחת בלבד
  tell();
  return outcome === 'accepted';
}
export const isInstalled = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
export const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
// קישור התקנה: ‎/?install
export const wantsInstall = () => new URLSearchParams(window.location.search).has('install');
